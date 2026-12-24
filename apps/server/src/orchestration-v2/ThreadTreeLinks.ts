import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type {
  ThreadTreeLinkKind,
  GetThreadTreeLinksInput,
  ThreadTreeLinks,
  ThreadTreeLinkTarget,
} from "@t3tools/contracts/fork/threadTree";
import {
  OrchestrationV2GetThreadProjectionError,
  type OrchestrationV2ThreadProjection,
} from "@t3tools/contracts/orchestrationV2";
export { THREAD_TREE_LINKS_WS_METHOD } from "@t3tools/contracts/fork/threadTree";
import * as Effect from "effect/Effect";
import type * as SqlClient from "effect/sql/SqlClient";

import type { ProjectionRecordFilter, ProjectionRecords } from "./ProjectionStore.ts";
import { launchedTarget } from "./threadReferenceExtraction.ts";
import * as ThreadReferenceIndex from "./ThreadReferenceIndex.ts";


type Records = Pick<OrchestrationV2ThreadProjection, "thread" | "subagents" | "turnItems">;

/** The thread management service, or the projection store it reads in tests. */
interface ThreadRecordsReader<E> {
  readonly getThreadRecords: <K extends "subagents" | "turnItems" | "runs">(
    threadId: ThreadId,
    fields: ReadonlyArray<K>,
    filter?: ProjectionRecordFilter,
  ) => Effect.Effect<ProjectionRecords<K>, E>;
}

const KIND_RANK: Readonly<Record<ThreadTreeLinkKind, number>> = {
  delegated: 0,
  subagent: 1,
  fork: 2,
  "side-chat": 3,
  launched: 4,
};

function lineageKind(lineage: Records["thread"]["lineage"]): ThreadTreeLinkKind {
  if (lineage.sideChat === true) return "side-chat";
  return lineage.relationshipToParent === "subagent" ? "subagent" : "fork";
}

function parentOf(here: EnvironmentId, records: Records): ThreadTreeLinkTarget | null {
  const { thread } = records;
  if (thread.delegatedFrom != null) {
    return {
      environmentId: thread.delegatedFrom.environmentId,
      threadId: thread.delegatedFrom.threadId,
      kind: "delegated",
      title: thread.delegatedFrom.title,
    };
  }
  if (thread.lineage.parentThreadId !== null) {
    return {
      environmentId: here,
      threadId: thread.lineage.parentThreadId,
      kind: lineageKind(thread.lineage),
      title: null,
    };
  }
  // A launch names its launcher on the thread when it creates it; whoever sends the first message
  // may be someone else, so messages never decide the parent.
  return thread.launchedBy === undefined
    ? null
    : {
        environmentId: thread.launchedBy.environmentId,
        threadId: thread.launchedBy.threadId,
        kind: "launched",
        title: thread.launchedBy.title,
      };
}

function childrenOf(here: EnvironmentId, records: Records): ReadonlyArray<ThreadTreeLinkTarget> {
  const links = new Map<string, ThreadTreeLinkTarget>();
  const add = (link: ThreadTreeLinkTarget) => {
    if (link.environmentId === here && link.threadId === records.thread.id) return;
    const key = `${link.environmentId}\u001f${link.threadId}`;
    const previous = links.get(key);
    if (previous === undefined) {
      links.set(key, link);
      return;
    }
    // The more specific record wins; either source may be the one that kept a title.
    const better = KIND_RANK[link.kind] < KIND_RANK[previous.kind] ? link : previous;
    const title = better.title ?? (better === link ? previous.title : link.title);
    links.set(key, title === better.title ? better : { ...better, title });
  };

  for (const subagent of records.subagents) {
    if (subagent.remoteChild !== undefined) {
      add({
        environmentId: subagent.remoteChild.environmentId,
        threadId: subagent.remoteChild.threadId,
        kind: "delegated",
        title: subagent.remoteChild.title ?? subagent.title,
      });
    } else if (subagent.childThreadId !== null) {
      add({
        environmentId: here,
        threadId: subagent.childThreadId,
        kind: "subagent",
        title: subagent.title,
      });
    }
  }
  for (const item of records.turnItems) {
    if (item.type === "thread_created") {
      add({
        environmentId: here,
        threadId: item.targetThreadId,
        kind: "launched",
        title: item.title,
      });
    } else if (item.type === "dynamic_tool") {
      const target = launchedTarget(here, item);
      if (target !== null) add(target);
    }
  }
  return [...links.values()];
}

/** A thread's parent and the threads it started, from its own records. */
function deriveThreadTreeLinks(here: EnvironmentId, records: Records): ThreadTreeLinks {
  return { parent: parentOf(here, records), children: childrenOf(here, records) };
}

/**
 * Reads only the records that name related threads, across the thread's whole history. Items of a
 * rewound run are left out, as the thread's history hides them.
 */
export const read = Effect.fn("ThreadTreeLinks.read")(function* <E>(
  threads: ThreadRecordsReader<E>,
  environmentId: Effect.Effect<EnvironmentId>,
  threadId: ThreadId,
) {
  const here = yield* environmentId;
  const [records, rewound] = yield* Effect.all([
    threads.getThreadRecords(threadId, ["subagents", "turnItems"], {
      turnItemTypes: ["dynamic_tool", "thread_created"],
    }),
    // Asked separately: with runs in the same read, the item type filter would not apply.
    threads.getThreadRecords(threadId, ["runs"], { runStatuses: ["rolled_back"] }),
  ]).pipe(
    Effect.mapError(
      (cause) =>
        new OrchestrationV2GetThreadProjectionError({
          threadId,
          message: `Failed to read the related threads of ${threadId}`,
          cause,
        }),
    ),
  );
  const rewoundRunIds = new Set<string>(rewound.runs.map((run) => run.id));
  return deriveThreadTreeLinks(here, {
    ...records,
    turnItems: records.turnItems.filter(
      (item) => item.runId === null || !rewoundRunIds.has(item.runId),
    ),
  });
});

/**
 * The WebSocket handler, so the RPC table mounts it in one line. Asked about another environment's
 * thread, it reads no records and answers only the references this environment holds to it.
 */
export const rpc =
  <E>(
    threads: ThreadRecordsReader<E>,
    environment: { readonly getEnvironmentId: Effect.Effect<EnvironmentId> },
    sql: SqlClient.SqlClient,
  ) =>
  (input: GetThreadTreeLinksInput) =>
    Effect.gen(function* () {
      const here = yield* environment.getEnvironmentId;
      const target = { environmentId: input.environmentId ?? here, threadId: input.threadId };
      const links =
        target.environmentId === here
          ? yield* read(threads, Effect.succeed(here), input.threadId)
          : { parent: null, children: [] };
      if (input.references !== true) return links;
      const references = yield* ThreadReferenceIndex.query(sql, target).pipe(
        Effect.mapError(
          (cause) =>
            new OrchestrationV2GetThreadProjectionError({
              threadId: input.threadId,
              message: `Failed to read the references of ${input.threadId}`,
              cause,
            }),
        ),
      );
      return { ...links, references } satisfies ThreadTreeLinks;
    });

import {
  OrchestrationV2GetThreadProjectionError,
  type EnvironmentId,
  type OrchestrationV2ThreadProjection,
  type ThreadId,
  type ThreadTreeLinkKind,
  type ThreadTreeLinks,
  type ThreadTreeLinkTarget,
} from "@t3tools/contracts";
import { resolveT3McpToolId } from "@t3tools/shared/t3McpToolPresentation";
import { compactDynamicToolOutput } from "@t3tools/shared/toolOutput";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";

import type { ProjectionRecordFilter } from "./ProjectionStore.ts";

export { THREAD_TREE_LINKS_WS_METHOD } from "@t3tools/contracts";

type Records = Pick<
  OrchestrationV2ThreadProjection,
  "thread" | "messages" | "subagents" | "turnItems"
>;

/** The thread management service, or the projection store it reads in tests. */
interface ThreadRecordsReader<E> {
  readonly getThreadRecords: (
    threadId: ThreadId,
    fields: ReadonlyArray<"messages" | "subagents" | "turnItems">,
    filter?: ProjectionRecordFilter,
  ) => Effect.Effect<Records, E>;
}

const KIND_RANK: Readonly<Record<ThreadTreeLinkKind, number>> = {
  delegated: 0,
  subagent: 1,
  fork: 2,
  "side-chat": 3,
  launched: 4,
};

const asRecord = (value: unknown): Readonly<Record<string, unknown>> | undefined => {
  if (typeof value === "string") {
    try {
      return asRecord(JSON.parse(value));
    } catch {
      return undefined;
    }
  }
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Readonly<Record<string, unknown>>)
    : undefined;
};

const nonEmptyString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() !== "" ? value : undefined;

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
  if (thread.createdBy !== "agent" || thread.creationSource !== "mcp") return null;
  // Only the first message names the launcher; later senders merely messaged the thread.
  let first: Records["messages"][number] | undefined;
  for (const message of records.messages) {
    if (message.role !== "user") continue;
    if (first === undefined || DateTime.isLessThan(message.createdAt, first.createdAt)) {
      first = message;
    }
  }
  if (first === undefined || first.createdBy !== "agent") return null;
  if (first.linkedSender !== undefined) {
    return {
      environmentId: first.linkedSender.environmentId,
      threadId: first.linkedSender.threadId,
      kind: "launched",
      title: first.linkedSender.title,
    };
  }
  return first.senderThreadId === undefined || first.senderThreadId === thread.id
    ? null
    : { environmentId: here, threadId: first.senderThreadId, kind: "launched", title: null };
}

function launchedTarget(
  here: EnvironmentId,
  item: Extract<Records["turnItems"][number], { readonly type: "dynamic_tool" }>,
): ThreadTreeLinkTarget | null {
  if (item.status !== "completed") return null;
  if (resolveT3McpToolId(item.toolName) !== "t3_thread_launch") return null;
  const output = compactDynamicToolOutput(item.output, item.toolName);
  if (output === undefined || output.isError === true || output.status === "rolled_back") {
    return null;
  }
  const threadId = nonEmptyString(output.threadId);
  if (threadId === undefined) return null;
  const named = nonEmptyString(asRecord(item.input)?.environmentId);
  return {
    environmentId: (named as EnvironmentId | undefined) ?? here,
    threadId: threadId as ThreadId,
    kind: "launched",
    title: nonEmptyString(asRecord(item.input)?.title) ?? null,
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

/** Reads only the records that name related threads, across the thread's whole history. */
export const read = Effect.fn("ThreadTreeLinks.read")(function* <E>(
  threads: ThreadRecordsReader<E>,
  environmentId: Effect.Effect<EnvironmentId>,
  threadId: ThreadId,
) {
  const here = yield* environmentId;
  const records = yield* threads
    .getThreadRecords(threadId, ["messages", "subagents", "turnItems"], {
      messageRoles: ["user"],
      turnItemTypes: ["dynamic_tool", "thread_created"],
    })
    .pipe(
      Effect.mapError(
        (cause) =>
          new OrchestrationV2GetThreadProjectionError({
            threadId,
            message: `Failed to read the related threads of ${threadId}`,
            cause,
          }),
      ),
    );
  return deriveThreadTreeLinks(here, records);
});

/** The WebSocket handler, so the RPC table mounts it in one line. */
export const rpc =
  <E>(
    threads: ThreadRecordsReader<E>,
    environment: { readonly getEnvironmentId: Effect.Effect<EnvironmentId> },
  ) =>
  (input: { readonly threadId: ThreadId }) =>
    read(threads, environment.getEnvironmentId, input.threadId);

import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type {
  ThreadReference,
  ThreadReferenceKind,
  ThreadReferences,
  ThreadTreeLinkKind,
  ThreadTreeLinks,
  ThreadTreeLinkTarget,
} from "@t3tools/contracts/fork/threadTree";
import type { OrchestrationV2AppThread } from "@t3tools/contracts/orchestrationV2";

import { scopedThreadKey } from "../environment/scoped.ts";

/** The shell fields that record where a thread came from. */
export interface ThreadTreeShell {
  readonly environmentId: EnvironmentId;
  readonly id: ThreadId;
  readonly createdAt: string;
  readonly lineage: OrchestrationV2AppThread["lineage"];
  readonly delegatedFrom: OrchestrationV2AppThread["delegatedFrom"] | null;
}

const KIND_RANK: Readonly<Record<ThreadTreeLinkKind, number>> = {
  delegated: 0,
  subagent: 1,
  fork: 2,
  "side-chat": 3,
  launched: 4,
};

export const threadTreeTargetRef = (target: ThreadTreeLinkTarget): ScopedThreadRef => ({
  environmentId: target.environmentId,
  threadId: target.threadId,
});

function lineageKind(lineage: OrchestrationV2AppThread["lineage"]): ThreadTreeLinkKind {
  if (lineage.sideChat === true) return "side-chat";
  return lineage.relationshipToParent === "subagent" ? "subagent" : "fork";
}

/**
 * The parent the shell records. A thread an agent launched names its launcher only in its history,
 * which `links` (the server's read) carries; a recorded parent wins because shells stay current.
 */
export function threadTreeParent(
  shell: ThreadTreeShell | null,
  links: ThreadTreeLinks | null,
): ThreadTreeLinkTarget | null {
  if (shell?.delegatedFrom != null) {
    return {
      environmentId: shell.delegatedFrom.environmentId,
      threadId: shell.delegatedFrom.threadId,
      kind: "delegated",
      title: shell.delegatedFrom.title,
    };
  }
  if (shell != null && shell.lineage.parentThreadId !== null) {
    return {
      environmentId: shell.environmentId,
      threadId: shell.lineage.parentThreadId,
      kind: lineageKind(shell.lineage),
      title: null,
    };
  }
  return links?.parent ?? null;
}

/**
 * The threads that name `ref` as their parent in any environment's shells, merged with the
 * server's read of what `ref` started. Oldest first; threads without a shell go last.
 */
export function threadTreeChildren(input: {
  readonly ref: ScopedThreadRef;
  readonly shells: ReadonlyArray<ThreadTreeShell>;
  readonly links: ThreadTreeLinks | null;
}): ReadonlyArray<ThreadTreeLinkTarget> {
  const { ref } = input;
  const selfKey = scopedThreadKey(ref);
  const children = new Map<string, ThreadTreeLinkTarget>();
  const createdAt = new Map<string, string>();
  const add = (link: ThreadTreeLinkTarget) => {
    const key = scopedThreadKey(threadTreeTargetRef(link));
    if (key === selfKey) return;
    const previous = children.get(key);
    if (previous === undefined) {
      children.set(key, link);
      return;
    }
    // The more specific record wins; either source may be the one that kept a title.
    const better = KIND_RANK[link.kind] < KIND_RANK[previous.kind] ? link : previous;
    const title = better.title ?? (better === link ? previous.title : link.title);
    children.set(key, title === better.title ? better : { ...better, title });
  };

  for (const shell of input.shells) {
    const shellRef = { environmentId: shell.environmentId, threadId: shell.id };
    createdAt.set(scopedThreadKey(shellRef), shell.createdAt);
    if (
      shell.delegatedFrom != null &&
      shell.delegatedFrom.environmentId === ref.environmentId &&
      shell.delegatedFrom.threadId === ref.threadId
    ) {
      add({ ...shellRef, kind: "delegated", title: null });
    } else if (
      shell.environmentId === ref.environmentId &&
      shell.lineage.parentThreadId === ref.threadId
    ) {
      add({ ...shellRef, kind: lineageKind(shell.lineage), title: null });
    }
  }
  for (const link of input.links?.children ?? []) add(link);

  return [...children.values()].sort((left, right) => {
    const leftKey = scopedThreadKey(threadTreeTargetRef(left));
    const rightKey = scopedThreadKey(threadTreeTargetRef(right));
    const leftAt = createdAt.get(leftKey);
    const rightAt = createdAt.get(rightKey);
    if (leftAt !== rightAt) {
      if (leftAt === undefined) return 1;
      if (rightAt === undefined) return -1;
      return leftAt < rightAt ? -1 : 1;
    }
    return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
  });
}

/** One environment's answer about a thread's references. */
export type ThreadReferenceAnswer =
  | { readonly environmentId: EnvironmentId; readonly status: "pending" }
  | { readonly environmentId: EnvironmentId; readonly status: "failed" }
  /** `references` is undefined when the environment runs a build without them. */
  | {
      readonly environmentId: EnvironmentId;
      readonly status: "answered";
      readonly references: ThreadReferences | undefined;
    };

export interface MergedThreadReferences {
  readonly items: ReadonlyArray<ThreadReference>;
  readonly pending: ReadonlyArray<EnvironmentId>;
  readonly indexing: ReadonlyArray<EnvironmentId>;
  readonly failed: ReadonlyArray<EnvironmentId>;
  readonly outdated: ReadonlyArray<EnvironmentId>;
}

/**
 * Every environment's references to one thread, merged. Two environments can record the same
 * reference (a send is the sender's tool call and the recipient's message), so a kind's count is
 * the largest any one of them saw, never their sum. Newest first.
 */
export function mergeThreadReferences(
  answers: ReadonlyArray<ThreadReferenceAnswer>,
): MergedThreadReferences {
  const pending: Array<EnvironmentId> = [];
  const indexing: Array<EnvironmentId> = [];
  const failed: Array<EnvironmentId> = [];
  const outdated: Array<EnvironmentId> = [];
  const merged = new Map<
    string,
    { reference: ThreadReference; counts: Map<ThreadReferenceKind, number> }
  >();
  for (const answer of answers) {
    if (answer.status === "pending") {
      pending.push(answer.environmentId);
      continue;
    }
    if (answer.status === "failed") {
      failed.push(answer.environmentId);
      continue;
    }
    if (answer.references === undefined) {
      outdated.push(answer.environmentId);
      continue;
    }
    if (answer.references.indexing) indexing.push(answer.environmentId);
    for (const reference of answer.references.items) {
      const key = `${reference.direction}\u001f${scopedThreadKey(reference)}`;
      const entry = merged.get(key) ?? { reference, counts: new Map() };
      for (const { kind, count } of reference.kinds) {
        entry.counts.set(kind, Math.max(entry.counts.get(kind) ?? 0, count));
      }
      if (reference.lastAt > entry.reference.lastAt) entry.reference = reference;
      merged.set(key, entry);
    }
  }
  const items = [...merged.values()]
    .map(({ reference, counts }) => ({
      ...reference,
      kinds: REFERENCE_KIND_ORDER.flatMap((kind) => {
        const count = counts.get(kind);
        return count === undefined ? [] : [{ kind, count }];
      }),
    }))
    .sort((left, right) => (left.lastAt < right.lastAt ? 1 : left.lastAt > right.lastAt ? -1 : 0));
  return { items, pending, indexing, failed, outdated };
}

const REFERENCE_KIND_ORDER: ReadonlyArray<ThreadReferenceKind> = [
  "launched",
  "message",
  "link",
  "read",
];

/** The references worth showing: reads are mostly a coordinator polling, so they are opt-in. */
export function visibleThreadReferences(
  items: ReadonlyArray<ThreadReference>,
  includeReads: boolean,
): ReadonlyArray<ThreadReference> {
  if (includeReads) return items;
  return items.flatMap((item) => {
    const kinds = item.kinds.filter((entry) => entry.kind !== "read");
    return kinds.length === 0 ? [] : [{ ...item, kinds }];
  });
}

/**
 * The thread that launched this one, as some environment's references recorded it. The tree uses it
 * only when the thread records no parent itself; recorded lineage, delegation and launcher win.
 */
export function threadTreeParentFromReferences(
  items: ReadonlyArray<ThreadReference>,
): ThreadTreeLinkTarget | null {
  const launchers = items.filter(
    (item) =>
      item.direction === "incoming" && item.kinds.some((entry) => entry.kind === "launched"),
  );
  if (launchers.length !== 1) return null;
  const [launcher] = launchers;
  if (launcher === undefined) return null;
  return {
    environmentId: launcher.environmentId,
    threadId: launcher.threadId,
    kind: "launched",
    title: null,
  };
}

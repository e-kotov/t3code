import type {
  EnvironmentId,
  OrchestrationV2AppThread,
  ScopedThreadRef,
  ThreadId,
  ThreadTreeLinkKind,
  ThreadTreeLinks,
  ThreadTreeLinkTarget,
} from "@t3tools/contracts";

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

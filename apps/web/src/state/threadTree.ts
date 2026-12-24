import { useAtomValue } from "@effect/atom-react";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { THREAD_TREE_LINKS_WS_METHOD } from "@t3tools/contracts/fork/threadTree";
import { createEnvironmentRpcQueryAtomFamily } from "@t3tools/client-runtime/state/runtime";
import {
  mergeThreadReferences,
  type MergedThreadReferences,
  type ThreadReferenceAnswer,
} from "@t3tools/client-runtime/state/thread-tree";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";

import { connectionAtomRuntime } from "../connection/runtime";
import { environmentSummaries } from "./presentation";

/** Read while the thread tree is open; a launch or delegation adds children between opens. */
export const threadTreeLinks = createEnvironmentRpcQueryAtomFamily(connectionAtomRuntime, {
  label: "environment-data:orchestration:thread-tree-links",
  tag: THREAD_TREE_LINKS_WS_METHOD,
  staleTimeMs: 15_000,
  idleTtlMs: 30_000,
});

const NO_REFERENCES = Atom.make<MergedThreadReferences | null>(null).pipe(
  Atom.withLabel("web-thread-references:none"),
);

/**
 * Every connected environment's references to one thread, merged. Each holds only what its own
 * threads recorded, so all of them are asked; one that cannot answer shows as such, not as empty.
 */
const referencesAcrossEnvironments = Atom.family((key: string) => {
  const [environmentId = "", threadId = "", ...asked] = key.split("\n");
  return Atom.make((get): MergedThreadReferences | null => {
    const answers = asked.map((askedId): ThreadReferenceAnswer => {
      const environment = EnvironmentId.make(askedId);
      const result = get(
        threadTreeLinks({
          environmentId: environment,
          input: {
            threadId: ThreadId.make(threadId),
            environmentId: EnvironmentId.make(environmentId),
            references: true,
          },
        }),
      );
      if (AsyncResult.isSuccess(result)) {
        return {
          environmentId: environment,
          status: "answered",
          references: result.value.references,
        };
      }
      return result._tag === "Failure"
        ? { environmentId: environment, status: "failed" }
        : { environmentId: environment, status: "pending" };
    });
    return mergeThreadReferences(answers);
  }).pipe(Atom.withLabel(`web-thread-references:${key}`));
});

/** Null without a thread. Asking again happens as each environment's answer goes stale. */
export function useThreadReferences(ref: ScopedThreadRef | null): MergedThreadReferences | null {
  const connected = useAtomValue(environmentSummaries.connectedEnvironmentIdsAtom);
  const key = ref === null ? null : [ref.environmentId, ref.threadId, ...connected].join("\n");
  return useAtomValue(key === null ? NO_REFERENCES : referencesAcrossEnvironments(key));
}

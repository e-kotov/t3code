import * as Schema from "effect/Schema";
import * as Rpc from "effect/rpc/Rpc";

import { EnvironmentAuthorizationError } from "./auth.ts";
import { EnvironmentId, ThreadId } from "./baseSchemas.ts";
import { OrchestrationV2GetThreadProjectionError } from "./orchestrationV2.ts";

export const THREAD_TREE_LINKS_WS_METHOD = "orchestration.getThreadTreeLinks" as const;

/**
 * How a thread came from its parent. `launched` is a top-level thread an agent started with
 * `t3_thread_launch` or `create_threads`; the others are recorded lineage.
 */
export const ThreadTreeLinkKind = Schema.Literals([
  "subagent",
  "fork",
  "side-chat",
  "delegated",
  "launched",
]);
export type ThreadTreeLinkKind = typeof ThreadTreeLinkKind.Type;

export const ThreadTreeLinkTarget = Schema.Struct({
  environmentId: EnvironmentId,
  threadId: ThreadId,
  kind: ThreadTreeLinkKind,
  /** The title the record kept, for a thread the client cannot read. */
  title: Schema.NullOr(Schema.String),
});
export type ThreadTreeLinkTarget = typeof ThreadTreeLinkTarget.Type;

export const GetThreadTreeLinksInput = Schema.Struct({ threadId: ThreadId });
export type GetThreadTreeLinksInput = typeof GetThreadTreeLinksInput.Type;

/** A thread's parent and the threads it started, read from its whole history. */
export const ThreadTreeLinks = Schema.Struct({
  parent: Schema.NullOr(ThreadTreeLinkTarget),
  children: Schema.Array(ThreadTreeLinkTarget),
});
export type ThreadTreeLinks = typeof ThreadTreeLinks.Type;

export const WsGetThreadTreeLinksRpc = Rpc.make(THREAD_TREE_LINKS_WS_METHOD, {
  payload: GetThreadTreeLinksInput,
  success: ThreadTreeLinks,
  error: Schema.Union([OrchestrationV2GetThreadProjectionError, EnvironmentAuthorizationError]),
});

import * as Schema from "effect/Schema";
import * as Rpc from "effect/rpc/Rpc";

import { EnvironmentAuthorizationError } from "../auth.ts";
import { EnvironmentId, NonNegativeInt, ThreadId } from "../baseSchemas.ts";
import { OrchestrationV2GetThreadProjectionError } from "../orchestrationV2.ts";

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

/**
 * How one thread referred to another: launched it, sent it a message, linked it in a message or as
 * a chip, or read or waited on it. References form a network beside the tree, never its edges.
 */
export const ThreadReferenceKind = Schema.Literals(["launched", "message", "link", "read"]);
export type ThreadReferenceKind = typeof ThreadReferenceKind.Type;

/** Another thread's references to or from the asked thread, as one environment recorded them. */
export const ThreadReference = Schema.Struct({
  environmentId: EnvironmentId,
  threadId: ThreadId,
  /** `incoming`: the other thread referred to this one; `outgoing`: this one referred to it. */
  direction: Schema.Literals(["incoming", "outgoing"]),
  kinds: Schema.Array(Schema.Struct({ kind: ThreadReferenceKind, count: NonNegativeInt })),
  lastAt: Schema.String,
});
export type ThreadReference = typeof ThreadReference.Type;

export const ThreadReferences = Schema.Struct({
  items: Schema.Array(ThreadReference),
  /** The environment is still reading its history, so older references may be missing. */
  indexing: Schema.Boolean,
});
export type ThreadReferences = typeof ThreadReferences.Type;

export const GetThreadTreeLinksInput = Schema.Struct({
  threadId: ThreadId,
  /** The thread's own environment when it is not the one asked, which then answers references only. */
  environmentId: Schema.optional(EnvironmentId),
  references: Schema.optional(Schema.Boolean),
});
export type GetThreadTreeLinksInput = typeof GetThreadTreeLinksInput.Type;

/** A thread's parent and the threads it started, read from its whole history. */
export const ThreadTreeLinks = Schema.Struct({
  parent: Schema.NullOr(ThreadTreeLinkTarget),
  children: Schema.Array(ThreadTreeLinkTarget),
  /** Present when asked for; an environment on an older build leaves it out. */
  references: Schema.optional(ThreadReferences),
});
export type ThreadTreeLinks = typeof ThreadTreeLinks.Type;

export const WsGetThreadTreeLinksRpc = Rpc.make(THREAD_TREE_LINKS_WS_METHOD, {
  payload: GetThreadTreeLinksInput,
  success: ThreadTreeLinks,
  error: Schema.Union([OrchestrationV2GetThreadProjectionError, EnvironmentAuthorizationError]),
});

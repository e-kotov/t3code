import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ThreadTreeLinkTarget } from "@t3tools/contracts/fork/threadTree";
import { resolveT3McpToolId } from "@t3tools/shared/t3McpToolPresentation";
import {
  hasThreadLinks,
  replaceThreadLinks,
  threadLinkCandidates,
} from "@t3tools/shared/threadLinks";
import { compactDynamicToolOutput } from "@t3tools/shared/toolOutput";

/**
 * `sent` is a send as the sender's tool call recorded it; the recipient's message records the same
 * send as `message`, so readers take the larger count of the two instead of adding them.
 */
export type StoredReferenceKind = "launched" | "sent" | "message" | "link" | "read";

export interface ExtractedReference {
  readonly source: ScopedThreadRef;
  readonly target: ScopedThreadRef;
  readonly kind: StoredReferenceKind;
}

/** The fields a reference is read from, as an event carries them or a stored row holds them. */
interface ReferenceMessage {
  readonly threadId: string;
  readonly text?: unknown;
  readonly streaming?: unknown;
  readonly senderThreadId?: unknown;
  readonly linkedSender?: unknown;
  readonly context?: unknown;
}

interface ReferenceTurnItem {
  readonly threadId: string;
  readonly type?: unknown;
  readonly status?: unknown;
  readonly toolName?: unknown;
  readonly input?: unknown;
  readonly output?: unknown;
  readonly targetThreadId?: unknown;
}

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

const toolNameOf = (item: ReferenceTurnItem) =>
  typeof item.toolName === "string" ? item.toolName : null;

/** The thread a completed `t3_thread_launch` started, wherever it ran. */
export function launchedTarget(
  here: EnvironmentId,
  item: ReferenceTurnItem,
): ThreadTreeLinkTarget | null {
  if (item.status !== "completed") return null;
  const toolName = toolNameOf(item);
  if (resolveT3McpToolId(toolName) !== "t3_thread_launch") return null;
  const output = compactDynamicToolOutput(item.output, toolName);
  if (output === undefined || output.isError === true || output.status === "rolled_back") {
    return null;
  }
  const threadId = nonEmptyString(output.threadId);
  if (threadId === undefined) return null;
  const named = nonEmptyString(asRecord(item.input)?.environmentId);
  return {
    environmentId: named === undefined ? here : EnvironmentId.make(named),
    threadId: ThreadId.make(threadId),
    kind: "launched",
    title: nonEmptyString(asRecord(item.input)?.title) ?? null,
  };
}

const READ_TOOLS = new Set(["t3_thread_read", "t3_thread_wait"]);

const ref = (environmentId: string, threadId: string): ScopedThreadRef => ({
  environmentId: EnvironmentId.make(environmentId),
  threadId: ThreadId.make(threadId),
});

const sameRef = (left: ScopedThreadRef, right: ScopedThreadRef) =>
  left.environmentId === right.environmentId && left.threadId === right.threadId;

function unique(references: ReadonlyArray<ExtractedReference>): ReadonlyArray<ExtractedReference> {
  const seen = new Map<string, ExtractedReference>();
  for (const reference of references) {
    if (sameRef(reference.source, reference.target)) continue;
    const key = [
      reference.kind,
      reference.source.environmentId,
      reference.source.threadId,
      reference.target.environmentId,
      reference.target.threadId,
    ].join("\u001f");
    if (!seen.has(key)) seen.set(key, reference);
  }
  return [...seen.values()];
}

/** A finished message: who sent it into its thread, and the threads its text and chips name. */
export function messageReferences(
  here: EnvironmentId,
  message: ReferenceMessage,
): ReadonlyArray<ExtractedReference> {
  if (message.streaming === true) return [];
  const self = ref(here, message.threadId);
  const references: Array<ExtractedReference> = [];

  const senderThreadId = nonEmptyString(message.senderThreadId);
  const linkedSender = asRecord(message.linkedSender);
  const linkedEnvironmentId = nonEmptyString(linkedSender?.environmentId);
  const linkedThreadId = nonEmptyString(linkedSender?.threadId);
  if (linkedEnvironmentId !== undefined && linkedThreadId !== undefined) {
    references.push({
      source: ref(linkedEnvironmentId, linkedThreadId),
      target: self,
      kind: "message",
    });
  } else if (senderThreadId !== undefined) {
    references.push({ source: ref(here, senderThreadId), target: self, kind: "message" });
  }

  const text = typeof message.text === "string" ? message.text : "";
  if (hasThreadLinks(text)) {
    replaceThreadLinks(text, (link) => {
      const target = threadLinkCandidates(link, here)[0];
      if (target !== undefined) references.push({ source: self, target, kind: "link" });
      return undefined;
    });
  }

  const records = asRecord(message.context)?.records;
  if (Array.isArray(records)) {
    for (const record of records) {
      const chip = asRecord(record);
      if (chip?.kind !== "thread") continue;
      const environmentId = nonEmptyString(chip.environmentId);
      const threadId = nonEmptyString(chip.threadId);
      if (environmentId === undefined || threadId === undefined) continue;
      references.push({ source: self, target: ref(environmentId, threadId), kind: "link" });
    }
  }
  return unique(references);
}

/** A finished item: a thread it created, or a T3 thread tool call that named another thread. */
export function turnItemReferences(
  here: EnvironmentId,
  item: ReferenceTurnItem,
): ReadonlyArray<ExtractedReference> {
  const self = ref(here, item.threadId);
  if (item.type === "thread_created") {
    const targetThreadId = nonEmptyString(item.targetThreadId);
    return targetThreadId === undefined
      ? []
      : unique([{ source: self, target: ref(here, targetThreadId), kind: "launched" }]);
  }
  if (item.type !== "dynamic_tool" || item.status !== "completed") return [];
  const toolName = toolNameOf(item);
  const toolId = resolveT3McpToolId(toolName);
  if (toolId === "t3_thread_launch") {
    const launched = launchedTarget(here, item);
    return launched === null
      ? []
      : unique([
          {
            source: self,
            target: { environmentId: launched.environmentId, threadId: launched.threadId },
            kind: "launched",
          },
        ]);
  }
  if (toolId !== "t3_thread_send" && (toolId === null || !READ_TOOLS.has(toolId))) return [];
  const output = compactDynamicToolOutput(item.output, toolName);
  if (output?.isError === true) return [];
  const input = asRecord(item.input);
  const threadId = nonEmptyString(input?.threadId);
  if (threadId === undefined) return [];
  const environmentId = nonEmptyString(input?.environmentId) ?? here;
  return unique([
    {
      source: self,
      target: ref(environmentId, threadId),
      kind: toolId === "t3_thread_send" ? "sent" : "read",
    },
  ]);
}

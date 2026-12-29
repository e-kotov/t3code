import type { ProviderAdapterEvent } from "@t3tools/provider-core/server/ProviderAdapter";
import * as Predicate from "effect/Predicate";
import { routesToNativeOpenai } from "../../provider/CodexProvider.ts";

type Terminal = Extract<ProviderAdapterEvent, { readonly type: "turn.terminal" }>;

/**
 * Tracks whether each native thread spends the plan quota T3 reads for its login. A thread keeps
 * the model provider it was started with, so the config alone does not show where its turns go.
 */
export function makeForkCodexQuotaRoutes() {
  const loaded = new Map<string, unknown>();
  const configured = new Map<string, boolean>();
  return {
    noteLoad: (threadId: string, source: unknown) => {
      loaded.set(
        threadId,
        Predicate.hasProperty(source, "modelProvider") ? source.modelProvider : undefined,
      );
    },
    noteTurn: (threadId: string, config: unknown) => {
      configured.set(threadId, config !== undefined && routesToNativeOpenai(config));
    },
    /** Marks a usage limit that cannot be tied to the plan quota of the current login. */
    mark: <Event extends Terminal>(
      event: Event,
      threadId: string | null | undefined,
      current: boolean,
    ): Event =>
      event.status === "failed" &&
      event.failure.class === "usage_limit" &&
      !(
        current &&
        threadId != null &&
        loaded.get(threadId) === "openai" &&
        configured.get(threadId) === true
      )
        ? { ...event, planQuotaUnproven: true }
        : event,
  };
}

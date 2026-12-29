import type { ProviderAdapterEvent } from "@t3tools/provider-core/server/ProviderAdapter";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { forkQuotaAccountId } from "@t3tools/shared/forkAccountFingerprintEmail";
import * as Predicate from "effect/Predicate";
import { routesToNativeOpenai } from "../../provider/CodexProvider.ts";

const CODEX = ProviderDriverKind.make("codex");

/** Each can send a turn to another account or endpoint than the login T3 reads. */
const ROUTE_OVERRIDES = [
  "CODEX_ACCESS_TOKEN",
  "CODEX_API_KEY",
  "OPENAI_API_KEY",
  "OPENAI_BASE_URL",
] as const;

type Terminal = Extract<ProviderAdapterEvent, { readonly type: "turn.terminal" }>;

/**
 * Tracks whether each native thread spends the plan quota T3 reads for its login. A thread keeps
 * the model provider it was started with, so the config alone does not show where its turns go.
 */
export function makeForkCodexQuotaRoutes(environment: NodeJS.ProcessEnv | undefined) {
  const overridden = ROUTE_OVERRIDES.some((name) => environment?.[name]?.trim());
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
    /** Names the account of a usage limit that the login's own plan quota caused. */
    mark: <Event extends Terminal>(
      event: Event,
      threadId: string | null | undefined,
      login: string | undefined,
    ): Event => {
      const [email, workspaceId] = login?.split("\0") ?? [];
      return event.status === "failed" &&
        event.failure.class === "usage_limit" &&
        !overridden &&
        email &&
        workspaceId &&
        threadId != null &&
        loaded.get(threadId) === "openai" &&
        configured.get(threadId) === true
        ? { ...event, planQuotaAccount: forkQuotaAccountId({ driver: CODEX, email, workspaceId }) }
        : event;
    },
  };
}

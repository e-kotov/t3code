import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import type { OrchestrationV2ProviderTurnTokenUsage } from "@t3tools/contracts/orchestrationV2";

import { piRecordNumber } from "./rpc.ts";

const FIVE_MINUTES_MS = 5 * 60_000;
const ONE_HOUR_MS = 60 * 60_000;

type TokenUsage = Partial<OrchestrationV2ProviderTurnTokenUsage>;

/**
 * Adds what the cache HUD needs to a Pi message report. `cacheWrite1h` is the one-hour share of a
 * write; the rest lasts five minutes on Anthropic. Bedrock and custom Anthropic-format providers
 * set it too, so the HUD checks which model served the turn before it uses the lifetime.
 */
export function withPiCacheUsage<Usage extends TokenUsage>(
  report: Usage,
  usage: unknown,
  turn: {
    readonly turnInput: { readonly modelSelection: ModelSelection };
    readonly lastMessageUsage: TokenUsage | undefined;
  },
) {
  const { instanceId, model } = turn.turnInput.modelSelection;
  const written = piRecordNumber(usage, "cacheWrite");
  const writtenForOneHour = piRecordNumber(usage, "cacheWrite1h");
  // A request that only reads refreshes the lifetime an earlier request of the turn wrote.
  const promptCacheTtlMs =
    written !== undefined && written > 0 && writtenForOneHour !== undefined
      ? writtenForOneHour >= written
        ? ONE_HOUR_MS
        : FIVE_MINUTES_MS
      : turn.lastMessageUsage?.promptCacheTtlMs;
  return {
    ...report,
    cacheScopeKey: `${instanceId}:${model}`,
    ...(written === undefined ? {} : { cacheCreationTokens: Math.max(0, Math.trunc(written)) }),
    ...(promptCacheTtlMs === undefined ? {} : { promptCacheTtlMs }),
  };
}

import type { OrchestrationV2ProviderFailure } from "@t3tools/contracts/orchestrationV2";
import type { ProviderAdapterTurnInput } from "@t3tools/provider-core/server/ProviderAdapter";
import type { CodexAppServerClient } from "effect-codex-app-server/client";
import type { V2Config } from "effect-codex-app-server/schema";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Ref from "effect/Ref";
import type * as Scope from "effect/Scope";
import { routesToNativeOpenai } from "../../provider/CodexProvider.ts";
import type { CodexRateLimitSnapshot } from "../../provider/codexUsageLimits.ts";
import type { makeForkCodexOrdinaryQuotaObserver } from "./forkCodexOrdinaryQuotaObservation.ts";

export function forkCodexNativeOrdinaryRoute(
  config: V2Config | undefined,
  environment: NodeJS.ProcessEnv,
): boolean {
  return (
    config !== undefined &&
    (config.model_provider == null || config.model_provider === "openai") &&
    routesToNativeOpenai(config) &&
    !["OPENAI_API_KEY", "OPENAI_BASE_URL", "CODEX_API_KEY"].some((key) => key in environment)
  );
}

export const registerForkCodexQuotaAccountNotifications = Effect.fnUntraced(function* (
  client: CodexAppServerClient["Service"],
  invalidate: () => void,
) {
  yield* client.handleServerNotification("account/updated", () => Effect.sync(invalidate));
  yield* client.handleServerNotification("account/login/completed", () => Effect.sync(invalidate));
});

type Observer = ReturnType<typeof makeForkCodexOrdinaryQuotaObserver>;
const readAccount = (client: CodexAppServerClient["Service"]) =>
  client.request("account/read", { refreshToken: false }).pipe(
    Effect.timeout("2 seconds"),
    Effect.orElseSucceed(() => undefined),
  );

/** The existing reset-time read and terminal are never delayed by this separate observation. */
export const captureForkCodexQuotaAfterTerminal = Effect.fnUntraced(function* (input: {
  readonly observer: Observer;
  readonly turn: ProviderAdapterTurnInput;
  readonly failure: OrchestrationV2ProviderFailure;
  readonly client: CodexAppServerClient["Service"];
  readonly rateLimitSnapshot: Ref.Ref<CodexRateLimitSnapshot | undefined>;
  readonly scope: Scope.Scope;
}) {
  const { observer, turn, failure, client, rateLimitSnapshot, scope } = input;
  const resetMs = Date.parse(failure.resetAt ?? "");
  if (!Number.isFinite(resetMs) || resetMs <= DateTime.toEpochMillis(yield* DateTime.now)) return;
  const claim = observer.claimRead(turn, failure.code);
  if (!claim) return;
  yield* Effect.gen(function* () {
    const before = yield* readAccount(client);
    if (!observer.accountMatches(turn, claim, before)) return;
    const snapshot = yield* Ref.get(rateLimitSnapshot);
    const raw = yield* client
      .request("account/rateLimits/read", null)
      .pipe(Effect.timeout("10 seconds"));
    if (
      snapshot !== (yield* Ref.get(rateLimitSnapshot)) ||
      !observer.accountMatches(turn, claim, before)
    )
      return;
    const after = yield* readAccount(client);
    const verified = observer.verifyRead(
      turn,
      claim,
      before,
      after,
      raw,
      DateTime.toEpochMillis(yield* DateTime.now),
    );
    if (verified) observer.observeBlocked(turn, failure, verified);
  }).pipe(Effect.ignore, Effect.forkIn(scope, { startImmediately: true }));
});

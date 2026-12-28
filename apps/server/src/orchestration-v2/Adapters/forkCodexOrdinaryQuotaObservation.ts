import type { ServerProviderAuth } from "@t3tools/contracts/server";
import type { ForkCodexOrdinaryQuotaObservation } from "@t3tools/contracts/fork/codexOrdinaryQuotaObservation";
import type { ProviderAdapterTurnInput } from "@t3tools/provider-core/server/ProviderAdapter";
import type {
  V2GetAccountRateLimitsResponse,
  V2GetAccountResponse,
  V2RateLimitSnapshot,
} from "effect-codex-app-server/schema";

export type ForkCodexQuotaIdentity = { readonly workspaceId: string; readonly account: string };
export type ForkCodexOrdinaryQuotaRead = Pick<
  V2GetAccountRateLimitsResponse,
  "accountId" | "ordinaryUsageAllowed" | "rateLimits" | "rateLimitsByLimitId"
>;
export interface ForkCodexOrdinaryQuotaProbe {
  readonly read: ForkCodexOrdinaryQuotaRead;
  readonly accountKey: string;
  readonly startedAtMs: number;
  readonly completedAtMs: number;
}
type Turn = Pick<
  ProviderAdapterTurnInput,
  "threadId" | "runId" | "attemptId" | "providerTurnOrdinal" | "modelSelection"
>;
type Claim = { readonly token: symbol; readonly quotaRevision: number };
type VerifiedRead = {
  readonly claim: Claim;
  readonly read: ForkCodexOrdinaryQuotaRead;
  readonly observedAtMs: number;
};
type Identity = Pick<ForkCodexOrdinaryQuotaObservation, "providerInstanceId" | "providerSessionId">;
type Window = {
  readonly position: "primary" | "secondary";
  readonly duration: number;
  readonly resetMs: number;
  readonly used: number;
};

// A full ordinary-allowance read must explicitly rule out paid credits, spend controls and model pools.
function ordinaryWindows(read: ForkCodexOrdinaryQuotaRead, allowed: boolean) {
  if (
    read.ordinaryUsageAllowed !== allowed ||
    !read.accountId ||
    read.accountId !== read.accountId.trim()
  )
    return undefined;
  const pools = read.rateLimitsByLimitId;
  if (pools && (Object.keys(pools).length !== 1 || !pools.codex)) return undefined;
  const windows = parseOrdinarySnapshot(read.rateLimits, allowed);
  if (!windows || !pools?.codex) return windows;
  const pooled = parseOrdinarySnapshot(pools.codex, allowed);
  return pooled && JSON.stringify(windows) === JSON.stringify(pooled) ? windows : undefined;
}

function parseOrdinarySnapshot(
  snapshot: V2RateLimitSnapshot,
  allowed: boolean,
): readonly Window[] | undefined {
  if (
    snapshot.limitId !== "codex" ||
    snapshot.credits?.hasCredits !== false ||
    snapshot.credits.unlimited !== false ||
    snapshot.spendControlReached !== false ||
    snapshot.individualLimit != null ||
    (allowed
      ? snapshot.rateLimitReachedType != null
      : snapshot.rateLimitReachedType !== "rate_limit_reached")
  )
    return undefined;
  const windows: Window[] = [];
  for (const position of ["primary", "secondary"] as const) {
    const window = snapshot[position];
    if (
      !window ||
      typeof window.resetsAt !== "number" ||
      !Number.isSafeInteger(window.resetsAt * 1000) ||
      window.resetsAt <= 0 ||
      typeof window.windowDurationMins !== "number" ||
      !Number.isSafeInteger(window.windowDurationMins) ||
      window.windowDurationMins <= 0 ||
      !Number.isFinite(window.usedPercent) ||
      window.usedPercent < 0 ||
      window.usedPercent > 100
    )
      return undefined;
    windows.push({
      position,
      duration: window.windowDurationMins,
      resetMs: window.resetsAt * 1000,
      used: window.usedPercent,
    });
  }
  return windows;
}

/** Evidence belongs to one live session. It deliberately never infers an account from a later display probe. */
export function makeForkCodexOrdinaryQuotaObserver(
  input: Identity & {
    readonly login: ForkCodexQuotaIdentity | undefined;
    readonly currentLogin: () => ForkCodexQuotaIdentity | undefined;
  },
) {
  const workspaceId = input.login?.workspaceId;
  const generation = input.login;
  let retired = false;
  let quotaRevision = 0;
  let lastQuotaMutationMs = -Infinity;
  const turns = new Map<
    Turn["threadId"],
    {
      readonly turn: Turn;
      readonly nativeThreadId: string;
      readonly token: symbol;
      readAttempted: boolean;
    }
  >();
  const nativeRoutes = new Map<string, string>();
  const blockers = new Map<
    Turn["threadId"],
    { readonly evidence: ForkCodexOrdinaryQuotaObservation; readonly windows: readonly Window[] }
  >();
  const current = () =>
    !retired &&
    !!workspaceId &&
    generation === input.currentLogin() &&
    generation?.workspaceId === workspaceId;
  const invalidate = () => {
    retired = true;
    turns.clear();
    nativeRoutes.clear();
    blockers.clear();
  };
  const noteQuotaMutation = (nowMs: number) => {
    quotaRevision++;
    lastQuotaMutationMs = Math.max(lastQuotaMutationMs, nowMs);
  };
  const noteNativeClosed = (nativeThreadId: string) => {
    nativeRoutes.delete(nativeThreadId);
    for (const [threadId, route] of turns)
      if (route.nativeThreadId === nativeThreadId) {
        turns.delete(threadId);
        blockers.delete(threadId);
      }
  };
  const noteNativeLoad = (nativeThreadId: string, response: unknown) => {
    noteNativeClosed(nativeThreadId);
    if (
      !retired &&
      response &&
      typeof response === "object" &&
      "modelProvider" in response &&
      response.modelProvider === "openai" &&
      "model" in response &&
      typeof response.model === "string" &&
      response.model &&
      "thread" in response &&
      response.thread &&
      typeof response.thread === "object" &&
      "id" in response.thread &&
      response.thread.id === nativeThreadId
    ) {
      nativeRoutes.set(nativeThreadId, response.model);
      if (nativeRoutes.size > 64) noteNativeClosed(nativeRoutes.keys().next().value!);
    }
  };
  const noteNativeSettings = (nativeThreadId: string, modelProvider: string, model: string) => {
    if (modelProvider !== "openai" || nativeRoutes.get(nativeThreadId) !== model)
      noteNativeClosed(nativeThreadId);
  };
  const noteStart = (turn: Turn, native: boolean, nativeThreadId: string, sentModel?: string) => {
    const previous = turns.get(turn.threadId);
    blockers.delete(turn.threadId);
    turns.delete(turn.threadId);
    if (
      !current() ||
      !native ||
      nativeRoutes.get(nativeThreadId) !== turn.modelSelection.model ||
      sentModel !== turn.modelSelection.model
    )
      return;
    turns.set(turn.threadId, {
      turn,
      token: Symbol(),
      readAttempted: previous?.turn.runId === turn.runId && previous.readAttempted,
      nativeThreadId,
    });
    if (turns.size > 64) {
      const oldest = turns.keys().next().value!;
      turns.delete(oldest);
      blockers.delete(oldest);
    }
  };
  const owns = (turn: Turn, claim: Claim) => {
    const route = turns.get(turn.threadId);
    return (
      current() &&
      route?.turn === turn &&
      route.token === claim.token &&
      claim.quotaRevision === quotaRevision
    );
  };
  const claimRead = (turn: Turn, code: string | null): Claim | undefined => {
    const route = turns.get(turn.threadId);
    if (
      !current() ||
      route?.turn !== turn ||
      route.readAttempted ||
      code !== "usageLimitExceeded" ||
      turn.modelSelection.instanceId !== input.providerInstanceId
    )
      return undefined;
    route.readAttempted = true;
    return { token: route.token, quotaRevision };
  };
  const accountMatches = (turn: Turn, claim: Claim, account: V2GetAccountResponse | undefined) =>
    owns(turn, claim) &&
    account?.requiresOpenaiAuth === true &&
    account.account?.type === "chatgpt" &&
    !!account.account.email &&
    `${account.account.email}\0${workspaceId}` === generation?.account;
  const verifyRead = (
    turn: Turn,
    claim: Claim,
    before: V2GetAccountResponse | undefined,
    after: V2GetAccountResponse | undefined,
    read: ForkCodexOrdinaryQuotaRead,
    observedAtMs: number,
  ): VerifiedRead | undefined =>
    accountMatches(turn, claim, before) &&
    accountMatches(turn, claim, after) &&
    read.accountId === workspaceId
      ? { claim, read, observedAtMs }
      : undefined;
  const observeBlocked = (
    turn: Turn,
    failure: { readonly code: string | null; readonly resetAt?: string | null | undefined },
    verified: VerifiedRead,
  ) => {
    const { claim, read, observedAtMs: nowMs } = verified;
    if (
      !owns(turn, claim) ||
      failure.code !== "usageLimitExceeded" ||
      blockers.get(turn.threadId)?.evidence.runId === turn.runId ||
      read.accountId !== workspaceId ||
      !failure.resetAt ||
      !Number.isFinite(nowMs)
    )
      return;
    const windows = ordinaryWindows(read, false);
    if (!windows || windows.some((window) => window.resetMs <= nowMs)) return;
    const exhausted = windows.filter(({ used }) => used === 100);
    const resetMs = Math.max(...exhausted.map((window) => window.resetMs));
    if (!exhausted.length || resetMs !== Date.parse(failure.resetAt)) return;
    const evidence = {
      threadId: turn.threadId,
      runId: turn.runId,
      attemptId: turn.attemptId,
      providerTurnOrdinal: turn.providerTurnOrdinal,
      providerInstanceId: input.providerInstanceId,
      providerSessionId: input.providerSessionId,
      modelSelection: turn.modelSelection,
      resetAt: failure.resetAt,
      observedAtMs: nowMs,
    } satisfies ForkCodexOrdinaryQuotaObservation;
    blockers.set(turn.threadId, { evidence, windows });
    if (blockers.size > 64) blockers.delete(blockers.keys().next().value!);
  };
  const get = (threadId: Turn["threadId"], runId: Turn["runId"]) => {
    if (!current() || turns.get(threadId)?.turn.runId !== runId) return undefined;
    const entry = blockers.get(threadId);
    return entry?.evidence.runId === runId ? entry.evidence : undefined;
  };
  // A separate display probe can only be a hint, never permission to start a turn.
  const matchesRecovery = (
    threadId: Turn["threadId"],
    runId: Turn["runId"],
    probe: ForkCodexOrdinaryQuotaProbe,
    nowMs: number,
  ) => {
    const { read, startedAtMs, completedAtMs } = probe;
    const evidence = get(threadId, runId);
    const entry = blockers.get(threadId);
    if (
      !evidence ||
      !entry ||
      probe.accountKey !== generation?.account ||
      read.accountId !== workspaceId ||
      !Number.isFinite(startedAtMs) ||
      !Number.isFinite(nowMs) ||
      !Number.isFinite(completedAtMs) ||
      startedAtMs <= evidence.observedAtMs ||
      startedAtMs <= lastQuotaMutationMs ||
      completedAtMs < startedAtMs ||
      nowMs < completedAtMs ||
      nowMs - completedAtMs > 30_000 ||
      nowMs >= Date.parse(evidence.resetAt)
    )
      return false;
    const windows = ordinaryWindows(read, true);
    return (
      windows !== undefined &&
      windows.every(
        (window, index) =>
          window.used < 100 &&
          window.resetMs > nowMs &&
          window.duration === entry.windows[index]?.duration &&
          window.position === entry.windows[index]?.position,
      )
    );
  };
  const runtimeHooks = () => ({
    forkObservedOrdinaryQuotaBlock: get,
    // No positive display-only recovery hint: the actual live session must be proved again.
    forkOrdinaryQuotaRecoveryHint: () => undefined,
  });
  return {
    noteStart,
    noteNativeLoad,
    noteNativeClosed,
    noteNativeSettings,
    noteQuotaMutation,
    claimRead,
    accountMatches,
    verifyRead,
    observeBlocked,
    get,
    matchesRecovery,
    invalidate,
    runtimeHooks,
  };
}

/** Driver-local status identity generation; no display quota data is retained. */
export function makeForkCodexQuotaProbeTracker() {
  let identity: ForkCodexQuotaIdentity | undefined;
  const invalidate = () => {
    identity = undefined;
  };
  const updateAuth = (auth: ServerProviderAuth) => {
    if (
      auth.status !== "authenticated" ||
      auth.type !== "chatgpt" ||
      !auth.email ||
      !auth.workspaceId
    )
      return invalidate();
    const account = `${auth.email}\0${auth.workspaceId}`;
    if (identity?.account === account && identity.workspaceId === auth.workspaceId) return;
    invalidate();
    identity = { account, workspaceId: auth.workspaceId };
  };
  return { updateAuth, invalidate, identity: () => identity };
}

import { assert, describe, it } from "@effect/vitest";
import type { HostPowerSnapshot } from "@t3tools/contracts/background";
import { MessageId, RunId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProviderUsageWindow } from "@t3tools/contracts/providerUsageLimits";
import type { ServerProvider } from "@t3tools/contracts/server";
import {
  applyUsageLimitsUpdate,
  makeUnavailableUsageLimits,
  makeUsageLimits,
} from "@t3tools/provider-core/server/usageLimits";
import { resolveBackgroundActivitySettings } from "@t3tools/shared/backgroundActivitySettings";
import * as DateTime from "effect/DateTime";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as EarlyQuota from "./forkEarlyQuotaResume.ts";

const MINUTE = 60_000;
const stoppedMs = Date.parse("2026-12-01T09:00:00.000Z");
const nowMs = stoppedMs + 20 * MINUTE;
const iso = (ms: number) => DateTime.formatIso(DateTime.makeUnsafe(ms));
const resetMs = stoppedMs + 3 * 60 * MINUTE;
const resetAt = iso(resetMs);
const runId = RunId.make("run:stopped");

const limited = (overrides: Partial<EarlyQuota.LimitedThread> = {}): EarlyQuota.LimitedThread => ({
  id: ThreadId.make("thread:limited"),
  providerInstanceId: ProviderInstanceId.make("main"),
  status: "failed",
  lastErrorClass: "usage_limit",
  usageLimitResetAt: resetAt,
  latestRunId: runId,
  latestRunModel: "model",
  latestRunCompletedAt: DateTime.makeUnsafe(stoppedMs),
  updatedAt: DateTime.makeUnsafe(stoppedMs),
  archivedAt: null,
  settledOverride: null,
  pendingRuntimeRequest: null,
  limitRecovery: { runId, resetAt, autoResume: true, snooze: true },
  snoozedUntil: DateTime.makeUnsafe(resetMs),
  ...overrides,
});

const waitingOn = (model: string) =>
  EarlyQuota.waitingThread(limited({ latestRunModel: model }), nowMs)!;

const window = (
  id: string,
  usedPercent: number,
  resetsAt: string | null = resetAt,
): ServerProviderUsageWindow => ({
  id,
  kind: "other",
  label: id,
  usedPercent,
  ...(resetsAt === null ? {} : { resetsAt }),
});

const providerWith = (
  driver: string,
  windows: ReadonlyArray<ServerProviderUsageWindow>,
  overrides: Partial<ServerProvider> = {},
): ServerProvider => ({
  instanceId: ProviderInstanceId.make("main"),
  driver: ProviderDriverKind.make(driver),
  enabled: true,
  installed: true,
  status: "ready",
  version: null,
  auth: { status: "authenticated", email: "person@example.com" },
  checkedAt: iso(nowMs),
  models: [],
  slashCommands: [],
  skills: [],
  usageLimits: makeUsageLimits({ checkedAt: iso(nowMs), windows }),
  ...overrides,
});

const accountOf = (driver: string) => EarlyQuota.quotaAccount(providerWith(driver, []))!;

const stoppedBy = (provider: ServerProvider, model: string) => {
  const account = accountOf(provider.driver);
  const reading = EarlyQuota.latestQuotaReading(provider, [provider], account);
  return EarlyQuota.findStopEvidence(waitingOn(model), provider, account, reading, nowMs);
};

const returned = (evidence: EarlyQuota.StopEvidence, provider: ServerProvider, model: string) =>
  EarlyQuota.quotaReturned(
    waitingOn(model),
    provider,
    evidence,
    EarlyQuota.latestQuotaReading(provider, [provider], accountOf(provider.driver))!,
    nowMs,
  );

const nextWeek = iso(stoppedMs + 7 * 24 * 60 * MINUTE);

describe("findStopEvidence", () => {
  it.each([
    ["codex", "gpt", "the weekly window", [window("primary", 100)], ["primary"]],
    ["codex", "gpt", "a stop just below 100%", [window("primary", 99.6)], ["primary"]],
    ["codex", "gpt", "a limit with another reset time", [window("primary", 100, nextWeek)], null],
    ["codex", "gpt", "no spent window", [window("primary", 40)], null],
    [
      "claudeAgent",
      "claude-sonnet",
      "another model's weekly limit",
      [window("five_hour", 10, nextWeek), window("seven_day_opus", 100)],
      null,
    ],
    [
      "antigravity",
      "claude-opus",
      "only its own pool",
      [window("gemini-weekly", 100), window("3p-weekly", 97)],
      ["3p-weekly"],
    ],
    [
      "copilot",
      "gpt",
      "no window that allows paid use",
      [{ ...window("premium", 100), overageAllowed: true }],
      null,
    ],
  ] as const)("%s on %s finds %s", (driver, model, _case, windows, expected) => {
    const stopping = stoppedBy(providerWith(driver, windows), model);
    assert.deepEqual(stopping && [...stopping.spent], expected && [...expected]);
  });

  it("ignores another account that is spent until the same reset", () => {
    const provider = providerWith("codex", [window("primary", 100)], {
      auth: { status: "authenticated", email: "other@example.com" },
    });
    assert.isNull(stoppedBy(provider, "gpt"));
  });
});

describe("quotaReturned", () => {
  const codex = stoppedBy(providerWith("codex", [window("primary", 100)]), "gpt")!;
  const claude = stoppedBy(
    providerWith("claudeAgent", [window("five_hour", 10, nextWeek), window("seven_day_opus", 100)]),
    "claude-opus",
  )!;
  // Claude's session limit stopped it while the weekly one still had a little left.
  const session = stoppedBy(
    providerWith("claudeAgent", [
      window("five_hour", 100),
      window("seven_day", 90, nextWeek),
      window("seven_day_opus", 90, nextWeek),
    ]),
    "claude-sonnet",
  )!;
  const antigravity = stoppedBy(
    providerWith("antigravity", [window("gemini-weekly", 0, null), window("3p-weekly", 97)]),
    "claude-opus",
  )!;

  it.each([
    ["refilled", codex, "codex", "gpt", [window("primary", 0, nextWeek)], true],
    ["refilled and used a little", codex, "codex", "gpt", [window("primary", 1, nextWeek)], true],
    ["refilled without a reset time", codex, "codex", "gpt", [window("primary", 0, null)], true],
    ["refilled with the same reset time", codex, "codex", "gpt", [window("primary", 0)], true],
    ["half used", codex, "codex", "gpt", [window("primary", 50, nextWeek)], true],
    ["mostly used", codex, "codex", "gpt", [window("primary", 51, nextWeek)], false],
    ["down from 96% to 95%", codex, "codex", "gpt", [window("primary", 95)], false],
    ["still full", codex, "codex", "gpt", [window("primary", 100)], false],
    ["still just below 100%", codex, "codex", "gpt", [window("primary", 99.6)], false],
    [
      "refilled while another window is full",
      codex,
      "codex",
      "gpt",
      [window("primary", 0, nextWeek), window("secondary", 100, nextWeek)],
      false,
    ],
    ["no longer reported", codex, "codex", "gpt", [window("secondary", 0, nextWeek)], false],
    [
      "only allowing paid use",
      codex,
      "codex",
      "gpt",
      [{ ...window("primary", 0, nextWeek), overageAllowed: true }],
      false,
    ],
    ...(
      [
        ["still has free allowance", [window("seven_day", 90, nextWeek)], true],
        ["is spent", [window("seven_day", 100, nextWeek)], false],
        ["is spent past its reset time", [window("seven_day", 100, iso(nowMs - 1))], false],
        ["is nearly spent", [window("seven_day", 97, nextWeek)], false],
        [
          "only allows paid use",
          [{ ...window("seven_day", 100, nextWeek), overageAllowed: true }],
          false,
        ],
        ["is missing", [], false],
      ] as const
    ).map(
      ([state, weekly, expected]) =>
        [
          `session refilled, extra usage enabled and the weekly limit ${state}`,
          session,
          "claudeAgent",
          "claude-sonnet",
          [window("five_hour", 0, nextWeek), ...weekly, window("monthly_spend", 5, null)],
          expected,
        ] as const,
    ),
    [
      "model limit refilled",
      claude,
      "claudeAgent",
      "claude-opus",
      [window("five_hour", 10, nextWeek), window("seven_day_opus", 0, nextWeek)],
      true,
    ],
    [
      "model limit missing",
      claude,
      "claudeAgent",
      "claude-opus",
      [window("five_hour", 0, nextWeek)],
      false,
    ],
    [
      "other pool untouched, own pool refilled",
      antigravity,
      "antigravity",
      "claude-opus",
      [window("gemini-weekly", 100), window("3p-weekly", 0, null)],
      true,
    ],
    [
      "own pool missing",
      antigravity,
      "antigravity",
      "claude-opus",
      [window("gemini-weekly", 0, nextWeek)],
      false,
    ],
  ] as const)("%s", (_case, stopping, driver, model, windows, expected) => {
    assert.equal(returned(stopping, providerWith(driver, windows), model), expected);
  });

  it("does not trust a refill that a newer partial update contradicts", () => {
    const provider = providerWith("codex", [window("primary", 0, nextWeek)]);
    const usageLimits = applyUsageLimitsUpdate({
      previous: provider.usageLimits,
      update: { windows: [window("primary", 100, nextWeek)] },
      checkedAt: iso(nowMs + MINUTE),
    })!;
    assert.isFalse(returned(codex, { ...provider, usageLimits }, "gpt"));
  });
});

describe("resumesFree", () => {
  const spent = providerWith("codex", [window("primary", 100)]);
  const evidence = stoppedBy(spent, "gpt")!;
  const free = providerWith("codex", [window("primary", 0, nextWeek)]);
  const at = (provider: ServerProvider, ms: number): ServerProvider => ({
    ...provider,
    usageLimits: { ...provider.usageLimits!, checkedAt: iso(ms) },
  });
  const sibling = { instanceId: ProviderInstanceId.make("second") };
  const other = { auth: { status: "authenticated" as const, email: "other@example.com" } };

  it.each([
    ["a current refill", [free], true],
    ["a refill that was spent again", [spent], false],
    ["another sign-in", [{ ...free, ...other }], false],
    ["a reading older than a minute", [at(free, nowMs - MINUTE - 1)], false],
    ["only another instance's refill", [spent, { ...at(free, nowMs + 1), ...sibling }], false],
    ["another instance's newer limit", [free, { ...at(spent, nowMs + 1), ...sibling }], false],
    ["a removed provider", [], false],
  ] as ReadonlyArray<readonly [string, ReadonlyArray<ServerProvider>, boolean]>)(
    "with %s",
    (_case, providers, expected) => {
      const account = accountOf("codex");
      const resumes = EarlyQuota.resumesFree(waitingOn("gpt"), providers, account, evidence, nowMs);
      assert.equal(resumes, expected);
    },
  );

  it("does not trust a reading from just after the stop", () => {
    const early = stoppedMs + MINUTE;
    const providers = [at(free, early)];
    assert.isFalse(
      EarlyQuota.resumesFree(waitingOn("gpt"), providers, accountOf("codex"), evidence, early),
    );
  });
});

describe("latestQuotaReading", () => {
  const usageLimits = makeUsageLimits({
    checkedAt: iso(nowMs + MINUTE),
    windows: [window("primary", 0, nextWeek)],
  });
  const main = providerWith("codex", [window("primary", 100)]);
  const instanceId = ProviderInstanceId.make("second");

  const account = accountOf("codex");

  it("shares a newer reading between instances on one account only", () => {
    const same = { ...main, instanceId, usageLimits };
    const other = {
      ...same,
      auth: { status: "authenticated" as const, email: "other@example.com" },
    };
    assert.equal(EarlyQuota.latestQuotaReading(main, [main, same], account)?.atMs, nowMs + MINUTE);
    assert.equal(EarlyQuota.latestQuotaReading(main, [main, other], account)?.atMs, nowMs);
    assert.isNull(EarlyQuota.latestQuotaReading(other, [other], account));
  });

  it("ignores failed and partial readings", () => {
    const failed = {
      ...main,
      usageLimits: makeUnavailableUsageLimits({ checkedAt: iso(nowMs), reason: "probeFailed" }),
    };
    assert.isNull(EarlyQuota.latestQuotaReading(failed, [failed], account));
    const partial = {
      ...main,
      usageLimits: applyUsageLimitsUpdate({
        previous: undefined,
        update: { windows: [window("primary", 0, nextWeek)] },
        checkedAt: iso(nowMs),
      })!,
    };
    assert.isNull(EarlyQuota.latestQuotaReading(partial, [partial], account));
  });
});

it("does not read plan limits for an instance that a hub or custom endpoint serves", () => {
  const provider = providerWith("codex", []);
  assert.isTrue(EarlyQuota.readsOwnQuota(provider));
  for (const auth of [{ endpoint: "https://hub.example.com" }, { endpointUnknown: true }]) {
    assert.isFalse(
      EarlyQuota.readsOwnQuota({ ...provider, auth: { status: "authenticated", ...auth } }),
    );
  }
});

describe("waitingThread", () => {
  it.each([
    ["T3 snoozed it until the reset", {}, true],
    ["it is not snoozed", { snoozedUntil: null }, true],
    [
      "the user snoozed it for longer",
      { snoozedUntil: DateTime.makeUnsafe(resetMs + MINUTE) },
      false,
    ],
    [
      "the user chose the same time",
      { limitRecovery: { runId, resetAt, autoResume: true, snooze: false } },
      false,
    ],
    [
      "auto-resume is off",
      { limitRecovery: { runId, resetAt, autoResume: false, snooze: true } },
      false,
    ],
    ["it retries a refused continuation", { refusedContinuationOfRunId: runId }, false],
  ] as ReadonlyArray<readonly [string, Partial<EarlyQuota.LimitedThread>, boolean]>)(
    "when %s",
    (_case, overrides, waits) => {
      assert.equal(EarlyQuota.waitingThread(limited(overrides), nowMs) !== null, waits);
    },
  );

  it("leaves a passed reset to the scheduled resume", () => {
    assert.isNull(EarlyQuota.waitingThread(limited(), resetMs));
  });
});

describe("nextQuotaPoll", () => {
  const due = (input: Partial<Parameters<typeof EarlyQuota.nextQuotaPoll>[0]> = {}) =>
    EarlyQuota.nextQuotaPoll({
      driver: "codex",
      waiting: [waitingOn("gpt")],
      readingAtMs: null,
      needsEarlyRead: false,
      needsCurrentRead: false,
      poll: undefined,
      nowMs,
      ...input,
    });
  const minutes = (next: ReturnType<typeof due>) => next && (next.dueMs - stoppedMs) / MINUTE;

  it("reads Claude every 30 minutes and other providers every 15", () => {
    assert.equal(minutes(due()), 15);
    assert.equal(minutes(due({ driver: "antigravity" })), 15);
    assert.equal(minutes(due({ driver: "claudeAgent" })), 30);
    assert.equal(minutes(due({ readingAtMs: nowMs })), 35);
  });

  it("backs off after failed reads and recovers after a good one", () => {
    const poll = { atMs: nowMs, failures: 0 };
    assert.deepEqual(due({ poll }), { dueMs: nowMs + 30 * MINUTE, failures: 1 });
    assert.deepEqual(due({ poll: { ...poll, failures: 7 } }), {
      dueMs: nowMs + 60 * MINUTE,
      failures: 8,
    });
    assert.deepEqual(due({ poll: { ...poll, failures: 7 }, readingAtMs: nowMs }), {
      dueMs: nowMs + 15 * MINUTE,
      failures: 0,
    });
  });

  it("reads once soon after a stop when it still needs evidence", () => {
    assert.equal(minutes(due({ needsEarlyRead: true, readingAtMs: stoppedMs + MINUTE })), 2);
    const poll = { atMs: stoppedMs + 2 * MINUTE, failures: 0 };
    assert.equal(minutes(due({ needsEarlyRead: true, readingAtMs: poll.atMs, poll })), 17);
  });

  it("reads at once to confirm a sign-in, then waits and backs off", () => {
    const input = { needsCurrentRead: true, readingAtMs: nowMs - 2 * MINUTE };
    assert.isAtMost(due(input)!.dueMs, nowMs);
    const poll = { atMs: input.readingAtMs, failures: 0 };
    assert.deepEqual(due({ ...input, poll }), { dueMs: nowMs + 3 * MINUTE, failures: 0 });
    assert.deepEqual(due({ ...input, poll: { atMs: nowMs, failures: 0 } }), {
      dueMs: nowMs + 30 * MINUTE,
      failures: 1,
    });
  });

  it("stops when the scheduled reset is near", () => {
    assert.isNull(due({ nowMs: resetMs - 10 * MINUTE }));
  });
});

describe("hostAllowsQuotaPolls", () => {
  const settings = resolveBackgroundActivitySettings({
    schemaVersion: 1,
    profile: "balanced",
    overrides: {},
  });
  const host: HostPowerSnapshot = {
    source: "unknown",
    idle: "true",
    idleSeconds: null,
    locked: "true",
    suspended: false,
    onBattery: "false",
    lowPowerMode: "false",
    thermalState: "nominal",
    stale: false,
    updatedAt: DateTime.makeUnsafe(nowMs),
  };

  it("keeps reading while the screen is locked", () => {
    assert.isTrue(
      EarlyQuota.hostAllowsQuotaPolls(host, { ...settings, pauseWhenHostLocked: true }),
    );
  });

  it("pauses for sleep, heat, low power and a disabled refresh interval", () => {
    const paused = { ...settings, pauseWhenHostLowPower: true, pauseWhenOnBattery: true };
    for (const state of [
      { suspended: true },
      { thermalState: "serious" },
      { thermalState: "critical" },
      { lowPowerMode: "true" },
      { onBattery: "true" },
    ] as const) {
      assert.isFalse(EarlyQuota.hostAllowsQuotaPolls({ ...host, ...state }, paused));
    }
    assert.isFalse(
      EarlyQuota.hostAllowsQuotaPolls(host, {
        ...settings,
        providerHealthRefreshInterval: Duration.zero,
      }),
    );
  });
});

describe("early attempts", () => {
  const command = EarlyQuota.earlyResumeCommand(waitingOn("gpt"));

  it("shows in the run it started, whatever reset the provider names next", () => {
    assert.isTrue(EarlyQuota.isEarlyAttempt({ userMessageId: command.messageId }));
    assert.isFalse(EarlyQuota.isEarlyAttempt({ userMessageId: MessageId.make("limit-resume:x") }));
  });

  const modelSelection = { instanceId: ProviderInstanceId.make("main"), model: "gpt" };
  const recovery = { runId, resetAt, autoResume: true, snooze: true };
  const thread = {
    modelSelection,
    limitRecovery: recovery,
    snoozedUntil: DateTime.makeUnsafe(resetMs),
  };

  it.effect.each([
    ["T3 snoozed the thread until the reset", {}, true],
    ["the thread is awake", { snoozedUntil: null }, true],
    ["a snooze has ended", { snoozedUntil: DateTime.makeUnsafe(nowMs) }, true],
    ["the user snoozed for longer", { snoozedUntil: DateTime.makeUnsafe(resetMs + 1) }, false],
    ["the user chose the snooze", { limitRecovery: { ...recovery, snooze: false } }, false],
    ["the model changed", { modelSelection: { ...modelSelection, model: "mini" } }, false],
    [
      "the effort changed",
      { modelSelection: { ...modelSelection, options: [{ id: "effort", value: "high" }] } },
      false,
    ],
  ] as const)("the command lock decides when %s", ([_case, changes, allowed]) =>
    Effect.gen(function* () {
      const check = EarlyQuota.allowsEarlyResume(
        command,
        { ...thread, ...changes },
        { modelSelection },
        DateTime.makeUnsafe(nowMs),
      );
      assert.isFalse(yield* check, "a client's command never counts as the server's");
      const checkWith = (stillFree: boolean) =>
        check.pipe(
          Effect.provideService(EarlyQuota.AllowedEarlyResume, {
            commandId: command.commandId,
            stillFree: Effect.succeed(stillFree),
          }),
        );
      assert.equal(yield* checkWith(true), allowed);
      assert.isFalse(yield* checkWith(false), "a changed sign-in or quota always stops it");
    }),
  );
});

describe("recordQuotaStop", () => {
  const provider = providerWith("codex", []);
  const account = accountOf("codex");
  const failure = { class: "usage_limit" as const, message: "", code: null, retryable: null };
  type Services = Parameters<typeof EarlyQuota.recordQuotaStop>[0];

  it.effect.each([
    ["the account the session proved", {}, account, account],
    ["nothing when the session proved none", {}, undefined, undefined],
    [
      "nothing when another account is published",
      { auth: { status: "authenticated", email: "other@example.com" } },
      account,
      undefined,
    ],
    [
      "nothing behind another endpoint",
      { auth: { ...provider.auth, endpoint: "https://hub.example.com" } },
      account,
      undefined,
    ],
  ] as ReadonlyArray<
    readonly [string, Partial<ServerProvider>, string | undefined, string | undefined]
  >)("stores %s", ([_case, changes, proven, expected]) =>
    Effect.gen(function* () {
      const services = {
        projections: { getThread: () => Effect.fail("no thread") },
        instances: {
          getInstance: () =>
            Effect.succeed({
              snapshot: { getSnapshot: Effect.succeed({ ...provider, ...changes }) },
            }),
        },
      } as unknown as Services;
      const stored = yield* EarlyQuota.recordQuotaStop(
        services,
        {
          threadId: ThreadId.make("thread:limited"),
          runId,
          providerInstanceId: provider.instanceId,
          account: proven,
        },
        failure,
      );
      assert.equal(stored.quotaAccount, expected);
    }),
  );
});

it("hands the schedule over only from the run that a refused attempt continued", () => {
  const recovery = { runId, resetAt, autoResume: true };
  const attempt = {
    continuation_of_run_id: runId as string | null,
    completed_at: iso(nowMs) as string | null,
    requested_at: iso(stoppedMs),
  };
  const kept = (changes: Partial<typeof attempt> = {}) =>
    EarlyQuota.keptQuotaSchedule(recovery, { ...attempt, ...changes });
  assert.deepEqual(kept(), { refusedContinuationOfRunId: runId });
  assert.deepEqual(kept({ completed_at: null }), { refusedContinuationOfRunId: runId });
  assert.deepEqual(kept({ continuation_of_run_id: "run:other" }), {});
  assert.deepEqual(kept({ continuation_of_run_id: null }), {});
  assert.deepEqual(kept({ completed_at: iso(resetMs + MINUTE) }), {}, "a scheduled resume");
});

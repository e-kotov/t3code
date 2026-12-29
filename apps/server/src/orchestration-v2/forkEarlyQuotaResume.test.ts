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

const stoppedBy = (provider: ServerProvider, model: string) =>
  EarlyQuota.findStoppingQuota(
    waitingOn(model),
    provider,
    EarlyQuota.latestQuotaReading(provider, [provider]),
    nowMs,
  );

const returned = (stopping: EarlyQuota.StoppingQuota, provider: ServerProvider, model: string) =>
  EarlyQuota.quotaReturned(
    waitingOn(model),
    provider,
    stopping,
    EarlyQuota.latestQuotaReading(provider, [provider])!,
    nowMs,
  );

const nextWeek = iso(stoppedMs + 7 * 24 * 60 * MINUTE);

describe("findStoppingQuota", () => {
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
    assert.deepEqual(stopping && [...stopping.windowIds], expected && [...expected]);
  });
});

describe("quotaReturned", () => {
  const codex = stoppedBy(providerWith("codex", [window("primary", 100)]), "gpt")!;
  const claude = stoppedBy(
    providerWith("claudeAgent", [window("five_hour", 10, nextWeek), window("seven_day_opus", 100)]),
    "claude-opus",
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

  it("does not count another account's quota", () => {
    const refilled = [window("primary", 0, nextWeek)];
    for (const auth of [{ email: "other@example.com" }, {}]) {
      const provider = providerWith("codex", refilled, {
        auth: { status: "authenticated", ...auth },
      });
      assert.isFalse(returned(codex, provider, "gpt"));
    }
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

describe("latestQuotaReading", () => {
  const usageLimits = makeUsageLimits({
    checkedAt: iso(nowMs + MINUTE),
    windows: [window("primary", 0, nextWeek)],
  });
  const main = providerWith("codex", [window("primary", 100)]);
  const instanceId = ProviderInstanceId.make("second");

  it("shares a newer reading between instances on one account only", () => {
    const same = { ...main, instanceId, usageLimits };
    const other = {
      ...same,
      auth: { status: "authenticated" as const, email: "other@example.com" },
    };
    assert.equal(EarlyQuota.latestQuotaReading(main, [main, same])?.atMs, nowMs + MINUTE);
    assert.equal(EarlyQuota.latestQuotaReading(main, [main, other])?.atMs, nowMs);
  });

  it("ignores failed and partial readings", () => {
    const failed = {
      ...main,
      usageLimits: makeUnavailableUsageLimits({ checkedAt: iso(nowMs), reason: "probeFailed" }),
    };
    assert.isNull(EarlyQuota.latestQuotaReading(failed, [failed]));
    const partial = {
      ...main,
      usageLimits: applyUsageLimitsUpdate({
        previous: undefined,
        update: { windows: [window("primary", 0, nextWeek)] },
        checkedAt: iso(nowMs),
      })!,
    };
    assert.isNull(EarlyQuota.latestQuotaReading(partial, [partial]));
  });
});

it("treats accounts as the same only when an identifier proves it", () => {
  const account = { driver: "codex", email: "person@example.com", workspaceId: "one" };
  assert.isTrue(EarlyQuota.isSameAccount(account, { driver: "codex", workspaceId: "one" }));
  assert.isFalse(EarlyQuota.isSameAccount(account, { driver: "codex" }));
  assert.isFalse(EarlyQuota.isSameAccount(account, { ...account, email: "other@example.com" }));
  assert.isFalse(EarlyQuota.isSameAccount(account, { ...account, workspaceId: "two" }));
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

  it("counts as refused while it waits for the reset it tried to beat", () => {
    const run = (userMessageId: MessageId) => ({
      userMessageId,
      usageLimitContinuationOfRunId: runId,
    });
    assert.isTrue(EarlyQuota.isRefusedEarlyAttempt(run(command.messageId), resetAt));
    assert.isTrue(EarlyQuota.isRefusedEarlyAttempt(run(command.messageId), iso(resetMs + MINUTE)));
    assert.isFalse(EarlyQuota.isRefusedEarlyAttempt(run(command.messageId), nextWeek));
    assert.isFalse(
      EarlyQuota.isRefusedEarlyAttempt(run(MessageId.make("limit-resume:x")), resetAt),
    );
  });

  it("clears only a snooze that T3 set", () => {
    assert.isNotNull(EarlyQuota.earlyWakeCommand(waitingOn("gpt")));
    const awake = EarlyQuota.waitingThread(limited({ snoozedUntil: null }), nowMs)!;
    assert.isNull(EarlyQuota.earlyWakeCommand(awake));
  });
});

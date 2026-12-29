import { assert, it } from "@effect/vitest";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { ClaudeSettings } from "@t3tools/contracts/settings";
import * as IdAllocator from "@t3tools/provider-core/server/IdAllocator";
import type { ProviderAdapter } from "@t3tools/provider-core/server/ProviderAdapter";
import * as AdapterHarness from "@t3tools/provider-testing/adapterHarness";
import { forkQuotaAccountId } from "@t3tools/shared/forkAccountFingerprintEmail";
import * as SecureRandom from "effect/crypto/SecureRandom";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";

import * as ClaudeAdapter from "./Adapters/ClaudeAdapter.ts";
import { ClaudeSdkFrames, makeFakeClaudeQueryRunner } from "./Adapters/ClaudeQueryFake.ts";
import { withClaudeQuotaAccount, withSignedInQuotaAccount } from "./forkSessionQuotaAccount.ts";

const email = "person@example.com";
const claude = ProviderDriverKind.make("claudeAgent");
const antigravity = ProviderDriverKind.make("antigravity");
const settings = Schema.decodeSync(ClaudeSettings)({});

/** Answers with each value in turn, then keeps the last one. */
const inTurn = <A>(values: ReadonlyArray<A>) => {
  let next = 0;
  return Effect.sync(() => values[Math.min(next++, values.length - 1)]);
};

it.effect.each([
  { name: "the account it started with", organizations: ["one"], workspaceId: "one" },
  { name: "its address without usage access", organizations: [undefined], workspaceId: undefined },
  { name: "nothing after the organization changed", organizations: ["one", "two"] },
  { name: "nothing for an API key", account: { email, apiKeySource: "ANTHROPIC_API_KEY" } },
  { name: "nothing for another API", account: { email, apiProvider: "bedrock" } },
  { name: "nothing without an address", account: {} },
  { name: "nothing when Claude never answered", account: null },
] as ReadonlyArray<{
  readonly name: string;
  readonly organizations?: ReadonlyArray<string | undefined>;
  readonly workspaceId?: string | undefined;
  readonly account?: object | null;
}>)("a Claude session names $name", (row) =>
  Effect.gen(function* () {
    const fake = yield* makeFakeClaudeQueryRunner({
      manual: true,
      onOffer: (_message, controller) =>
        controller.emitAll([
          ClaudeSdkFrames.assistantError("rate_limit", {
            apiErrorParams: {
              rate_limit_info: {
                status: "rejected",
                rateLimitType: "five_hour",
                resetsAt: 1790298600,
              },
            },
          }),
          ClaudeSdkFrames.result({
            result: "API Error",
            isError: true,
            terminalReason: "api_error",
          }),
        ]),
    });
    const initialization =
      row.account === null
        ? Effect.die("Claude exited")
        : Effect.succeed({ account: row.account ?? { email, apiProvider: "firstParty" } });
    const fileSystem = yield* FileSystem.FileSystem;
    const adapter = yield* Effect.gen(function* () {
      return yield* ClaudeAdapter.makeClaudeAdapter({
        instanceId: ClaudeAdapter.CLAUDE_DEFAULT_INSTANCE_ID,
        settings,
        environment: {},
        attachmentsDir: yield* fileSystem.makeTempDirectoryScoped({ prefix: "t3-quota-account-" }),
        fileSystem,
        path: yield* Path.Path,
        random: yield* SecureRandom.SecureRandom,
        idAllocator: yield* IdAllocator.IdAllocatorV2,
        queryRunner: yield* ClaudeAdapter.ClaudeAgentSdkQueryRunner,
        resolveSettings: async () => ({ effective: {}, provenance: {}, sources: [] }),
      });
    }).pipe(
      withClaudeQuotaAccount(inTurn(row.organizations ?? ["one"])),
      Effect.provideService(ClaudeAdapter.ClaudeAgentSdkQueryRunner, {
        ...fake.runner,
        open: (input) =>
          Effect.map(fake.runner.open(input), (session) => ({ ...session, initialization })),
      }),
    );
    const harness = yield* AdapterHarness.open(adapter, { model: "claude-sonnet-4-6" });
    const thread = yield* harness.ensureThread();
    const turn = yield* thread.startTurn("Continue.");
    const terminal = yield* turn.awaitTerminal();
    assert(terminal.status === "failed" && terminal.failure.class === "usage_limit");
    assert.equal(
      terminal.planQuotaAccount,
      "workspaceId" in row
        ? forkQuotaAccountId({ driver: claude, email, workspaceId: row.workspaceId })
        : undefined,
    );
  }).pipe(Effect.scoped, Effect.provide(AdapterHarness.testLayer())),
);

it.effect.each([
  { name: "an unchanged sign-in", emails: [email], named: true },
  { name: "a sign-in that changed", emails: [email, "other@example.com"], named: false },
  { name: "a sign-in that ended", emails: [email, undefined], named: false },
  { name: "a session that opened signed out", emails: [undefined, email], named: false },
  { name: "no usage access", emails: [email], allowed: false, named: false },
] as ReadonlyArray<{
  readonly name: string;
  readonly emails: ReadonlyArray<string | undefined>;
  readonly allowed?: boolean;
  readonly named: boolean;
}>)("names the signed-in account of a limit after $name: $named", (row) =>
  Effect.gen(function* () {
    const limit = { type: "turn.terminal", status: "failed", failure: { class: "usage_limit" } };
    const other = { ...limit, failure: { class: "provider_error" } };
    const adapter = yield* Effect.succeed({
      openSession: () => Effect.succeed({ events: Stream.make(other, limit) }),
    } as unknown as ProviderAdapter["Service"]).pipe(
      withSignedInQuotaAccount(
        antigravity,
        Effect.succeed(row.allowed ?? true),
        inTurn(row.emails),
      ),
    );
    const session = yield* adapter.openSession(
      {} as Parameters<ProviderAdapter["Service"]["openSession"]>[0],
    );
    const events: ReadonlyArray<unknown> = Array.from(yield* Stream.runCollect(session.events));
    assert.deepEqual(events, [
      other,
      row.named
        ? { ...limit, planQuotaAccount: forkQuotaAccountId({ driver: antigravity, email }) }
        : limit,
    ]);
  }).pipe(Effect.scoped),
);

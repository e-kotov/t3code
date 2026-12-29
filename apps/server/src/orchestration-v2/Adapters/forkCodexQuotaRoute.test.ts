import { assert, it } from "@effect/vitest";
import { CodexSettings } from "@t3tools/contracts/settings";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import * as AdapterHarness from "@t3tools/provider-testing/adapterHarness";
import { forkQuotaAccountId } from "@t3tools/shared/forkAccountFingerprintEmail";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Schema from "effect/Schema";

import * as ServerConfig from "../../config.ts";
import * as PortScanner from "../../preview/PortScanner.ts";
import * as ServerSettings from "../../serverSettings.ts";
import * as CodexAdapter from "./CodexAdapter.ts";
import { CODEX_DEFAULT_INSTANCE_ID } from "./CodexAdapterSupport.ts";
import { makeFakeCodexClient } from "./CodexFakeClient.ts";

const layerTest = Layer.mergeAll(
  PortScanner.layerTest,
  ServerConfig.layerTest(process.cwd(), { prefix: "t3-codex-quota-route-" }),
).pipe(Layer.provideMerge(AdapterHarness.testLayer()));

const settings = Schema.decodeSync(CodexSettings)({});
const account = { email: "person@example.com", workspaceId: "one" };
const login = `${account.email}\0${account.workspaceId}`;
const quotaAccount = forkQuotaAccountId({ driver: ProviderDriverKind.make("codex"), ...account });
const custom = {
  model_provider: "proxy",
  model_providers: { proxy: { base_url: "http://x.test" } },
};

it.effect.each([
  { name: "a native thread", proven: true },
  { name: "a thread started with another model provider", modelProvider: "proxy" },
  { name: "a config that routes to another endpoint", config: custom },
  { name: "a rerouted model", rerouted: true },
  {
    name: "a sign-in that changed during the session",
    accounts: [login, "person@example.com\0two"],
  },
  { name: "a sign-in that was never confirmed", accounts: ["", ""] },
  ...["CODEX_ACCESS_TOKEN", "CODEX_API_KEY", "OPENAI_API_KEY", "OPENAI_BASE_URL"].map(
    (variable) => ({ name: `a ${variable} override`, variable }),
  ),
] as ReadonlyArray<{
  readonly name: string;
  readonly proven?: boolean;
  readonly modelProvider?: string;
  readonly config?: object;
  readonly rerouted?: boolean;
  readonly accounts?: ReadonlyArray<string>;
  readonly variable?: string;
}>)("ties a Codex usage limit to the plan quota only for $name (proven: $proven)", (row) =>
  Effect.gen(function* () {
    let current = { account: row.accounts?.[0] ?? login };
    const fake = yield* makeFakeCodexClient({
      onRequest: (method, _params, _controller, fallback) => {
        if (method === "config/read") {
          return Effect.succeed({ config: row.config ?? {}, origins: {} });
        }
        if (method === "thread/start") {
          return Effect.map(fallback(), (response) => ({
            ...(response as object),
            modelProvider: row.modelProvider ?? "openai",
          }));
        }
        return fallback();
      },
      onTurnStart: ({ threadId, turnId, controller }) =>
        Effect.gen(function* () {
          if (row.rerouted) {
            yield* controller.emitNotification("model/rerouted", {
              threadId,
              turnId,
              fromModel: "gpt-5.4",
              toModel: "gpt-other",
              reason: "highRiskCyberActivity",
            });
          }
          if (row.accounts) current = { account: row.accounts[1]! };
          yield* controller.completeTurn({
            threadId,
            turnId,
            status: "failed",
            error: { message: "Usage limit reached", codexErrorInfo: "usageLimitExceeded" },
          });
        }),
    });
    const adapter = yield* CodexAdapter.createCodexAdapter(
      {
        instanceId: CODEX_DEFAULT_INSTANCE_ID,
        displayName: undefined,
        environment:
          row.variable === undefined
            ? []
            : [{ name: row.variable, value: "https://x.test", sensitive: false }],
        enabled: true,
        config: settings,
      },
      { usageLogin: () => current },
    ).pipe(Effect.provide(Layer.merge(fake.factoryLayer, ServerSettings.layerTest())));
    const modelSelection = { instanceId: CODEX_DEFAULT_INSTANCE_ID, model: "gpt-5.4" };
    const harness = yield* AdapterHarness.open(adapter, { modelSelection });
    const thread = yield* harness.ensureThread({ modelSelection });
    const turn = yield* thread.startTurn("Continue.");
    const terminal = yield* turn.awaitTerminal();
    assert(terminal.status === "failed" && terminal.failure.class === "usage_limit");
    assert.equal(terminal.planQuotaAccount, row.proven ? quotaAccount : undefined);
  }).pipe(Effect.scoped, Effect.provide(layerTest)),
);

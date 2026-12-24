import type { ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ForkThreadQuota as Reading } from "@t3tools/contracts/fork/forkThreadQuota";
import { CodexSettings, resolveProviderInstanceEnabled } from "@t3tools/contracts/settings";
import * as Clock from "effect/Clock";
import * as DateTime from "effect/DateTime";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientRequest from "effect/http/HttpClientRequest";
import * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";
import * as ProviderInstanceRegistry from "./ProviderInstanceRegistry.ts";
import * as ServerSettings from "../serverSettings.ts";
import { resolveCodexHomeLayout } from "./Drivers/CodexHomeLayout.ts";
import { readCodexTaskInventory } from "./forkCodexTaskInventory.ts";
import { mergeProviderInstanceEnvironment } from "@t3tools/provider-core/server/instanceEnvironment";
import { expandHomePath } from "@t3tools/provider-core/server/pathExpansion";
import * as HostProcess from "@t3tools/shared/HostProcess";

const Percent = Schema.NullOr(Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0)));
const Amounts = {
  five_hour_limit_percent: Schema.optionalKey(Percent),
  weekly_limit_percent: Schema.optionalKey(Percent),
  balance_usage_credits: Schema.optionalKey(
    Schema.NullOr(
      Schema.String.check(Schema.isPattern(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/)),
    ),
  ),
};
const Response = Schema.Struct({
  data_as_of: Schema.optionalKey(Schema.NullOr(Schema.String)),
  threads: Schema.Array(
    Schema.Struct({
      thread_id: Schema.String,
      data_status: Schema.Literals(["available", "partial", "unavailable"]),
      ...Amounts,
      groups: Schema.Array(Schema.Struct(Amounts)),
    }),
  ),
});
const Credentials = Schema.Struct({
  tokens: Schema.Struct({ access_token: Schema.NonEmptyString, account_id: Schema.NonEmptyString }),
});
const decodeConfig = Schema.decodeUnknownEffect(CodexSettings);
const decodeCredentials = Schema.decodeUnknownEffect(Schema.fromJsonString(Credentials));
const decodeResponse = Schema.decodeUnknownEffect(Response);
const encodeCacheKey = Schema.encodeSync(
  Schema.fromJsonString(
    Schema.Tuple([
      Schema.String,
      Schema.String,
      Schema.String,
      Schema.String,
      Schema.Array(Schema.String),
      Schema.Number,
    ]),
  ),
);

export class ForkThreadQuota extends Context.Service<
  ForkThreadQuota,
  {
    readonly read: (threadId: ThreadId) => Effect.Effect<Reading>;
  }
>()("t3/provider/ForkThreadQuota") {}

class ForkThreadQuotaInventoryError extends Schema.TaggedError<ForkThreadQuotaInventoryError>()(
  "ForkThreadQuotaInventoryError",
  { cause: Schema.Defect() },
) {
  override get message(): string {
    return "Could not read the Codex task inventory.";
  }
}

const make = Effect.gen(function* () {
  const projection = yield* ProjectionStore.ProjectionStoreV2;
  const providers = yield* ProviderInstanceRegistry.ProviderInstanceRegistry;
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const http = yield* HttpClient.HttpClient;
  const settings = yield* ServerSettings.ServerSettingsService;
  // A settings replacement (including revoke and re-grant) cannot reuse earlier work.
  const bySettings = new WeakMap<
    object,
    {
      cache: Map<string, Reading>;
      pending: Map<string, Effect.Effect<Reading>>;
    }
  >();
  const read = Effect.fn("ForkThreadQuota.read")(function* (threadId: ThreadId) {
    const now = yield* Clock.currentTimeMillis;
    const empty = (status: Reading["status"]): Reading => ({
      status,
      checkedAt: DateTime.formatIso(DateTime.makeUnsafe(now)),
      dataAsOf: null,
      fiveHourPercent: null,
      weeklyPercent: null,
      balanceCredits: null,
    });
    return yield* Effect.gen(function* () {
      const records = yield* projection.getThreadRecords(threadId, ["providerThreads"]);
      const native = records.providerThreads.find(
        (row) => row.id === records.thread.activeProviderThreadId,
      );
      const nativeTaskId = native?.nativeThreadRef?.nativeId;
      if (native?.driver !== "codex" || !nativeTaskId) return empty("unsupported");
      const instance = yield* providers.getInstance(native.providerInstanceId);
      if (!instance?.enabled || instance.driverKind !== "codex") return empty("unsupported");
      const readConfiguration = settings.getSettings.pipe(
        Effect.map((settings) => settings.providerInstances[native.providerInstanceId]),
      );
      const configured = yield* readConfiguration;
      if (
        configured?.driver !== "codex" ||
        configured.usageAccess !== "allowed" ||
        !resolveProviderInstanceEnabled(configured)
      )
        return empty("unsupported");
      const stillAllowed = readConfiguration.pipe(
        Effect.map((current) => current === configured && current.usageAccess === "allowed"),
      );
      const snapshot = yield* instance.snapshot.getSnapshot;
      if (snapshot.auth.type !== "chatgpt") return empty("unsupported");
      const config = yield* decodeConfig(configured?.config ?? {});
      if (config.setupMode === "managed") return empty("unsupported");
      const layout = yield* resolveCodexHomeLayout(config).pipe(
        Effect.provideService(Path.Path, path),
      );
      if (
        configured?.environment?.some(
          (variable) => variable.name === "CODEX_HOME" && typeof variable.value !== "string",
        )
      )
        return empty("unsupported");
      const baseEnvironment = yield* HostProcess.Environment;
      const environment = yield* mergeProviderInstanceEnvironment(
        configured?.environment,
        baseEnvironment,
      );
      const inheritedHome = environment.CODEX_HOME?.trim();
      const home =
        layout.effectiveHomePath ??
        (inheritedHome
          ? path.resolve(expandHomePath(inheritedHome, yield* HostProcess.HomeDirectory))
          : layout.sharedHomePath);
      const authPath = path.join(home, "auth.json");
      const readCredentials = fs.readFileString(authPath).pipe(Effect.flatMap(decodeCredentials));
      const local = yield* settings.withSettingsSnapshot((current) =>
        Effect.gen(function* () {
          if (current.providerInstances[native.providerInstanceId] !== configured) return null;
          const credentials = yield* readCredentials;
          if (
            snapshot.auth.workspaceId &&
            snapshot.auth.workspaceId !== credentials.tokens.account_id
          )
            return null;
          const task = yield* Effect.try({
            try: () =>
              readCodexTaskInventory(
                path.join(home, "state_5.sqlite"),
                nativeTaskId,
                credentials.tokens.account_id,
              ),
            catch: (cause) => new ForkThreadQuotaInventoryError({ cause }),
          });
          return task ? { credentials, task } : null;
        }),
      );
      if (local === null) return empty("unsupported");
      const { credentials, task } = local;
      const validate = Effect.gen(function* () {
        const current = yield* projection.getThreadRecords(threadId, ["providerThreads"]);
        const currentNative = current.providerThreads.find((row) => row.id === native.id);
        if (
          current.thread.activeProviderThreadId !== native.id ||
          currentNative?.nativeThreadRef?.nativeId !== task.thread_id ||
          currentNative.providerInstanceId !== native.providerInstanceId ||
          (yield* providers.getInstance(native.providerInstanceId)) !== instance
        )
          return "error" as const;
        return (yield* stillAllowed) ? null : ("unsupported" as const);
      });
      const validated = (value: Reading) =>
        Effect.map(validate, (status) => (status === null ? value : empty(status)));
      const key = encodeCacheKey([
        native.providerInstanceId,
        home,
        credentials.tokens.account_id,
        task.thread_id,
        task.descendant_thread_ids,
        task.updatedAt,
      ]);
      let bucket = bySettings.get(configured);
      if (!bucket) {
        bucket = { cache: new Map(), pending: new Map() };
        bySettings.set(configured, bucket);
      }
      const { cache, pending } = bucket;
      const cached = cache.get(key);
      if (cached && now - Date.parse(cached.checkedAt) < 60_000) return yield* validated(cached);
      const existing = pending.get(key);
      if (existing) {
        const value = yield* existing;
        return yield* validated(value);
      }
      const request = Effect.gen(function* () {
        const beforeRequest = yield* validate;
        if (beforeRequest !== null) return empty(beforeRequest);
        const response = yield* http.execute(
          HttpClientRequest.post(
            "https://chatgpt.com/backend-api/wham/usage/thread_usage/query_v2",
          ).pipe(
            HttpClientRequest.setHeaders({
              authorization: `Bearer ${credentials.tokens.access_token}`,
              "chatgpt-account-id": credentials.tokens.account_id,
            }),
            HttpClientRequest.bodyJsonUnsafe({
              threads: [
                {
                  thread_id: task.thread_id,
                  created_at: task.created_at,
                  descendant_thread_ids: task.descendant_thread_ids,
                },
              ],
            }),
          ),
        );
        if (response.status !== 200) return empty("error");
        const payload = yield* response.json.pipe(Effect.flatMap(decodeResponse));
        const after = yield* settings.withSettingsSnapshot((current) =>
          current.providerInstances[native.providerInstanceId] === configured
            ? readCredentials
            : Effect.succeed(null),
        );
        if (after === null) return empty("unsupported");
        if (after.tokens.account_id !== credentials.tokens.account_id) return empty("error");
        const afterRequest = yield* validate;
        if (afterRequest !== null) return empty(afterRequest);
        if (payload.threads.length !== 1 || payload.threads[0]?.thread_id !== task.thread_id)
          return empty("error");
        const row = payload.threads[0];
        if (row.data_status === "unavailable") return empty("unavailable");
        return {
          status: row.data_status,
          checkedAt: DateTime.formatIso(DateTime.makeUnsafe(now)),
          dataAsOf: payload.data_as_of ?? null,
          fiveHourPercent: row.five_hour_limit_percent ?? null,
          weeklyPercent: row.weekly_limit_percent ?? null,
          balanceCredits: row.balance_usage_credits ?? null,
        } satisfies Reading;
      }).pipe(
        Effect.timeout("10 seconds"),
        Effect.orElseSucceed(() => empty("error")),
        Effect.tap((value) =>
          Effect.sync(() => {
            if (cache.size >= 256) cache.clear();
            cache.set(key, value);
          }),
        ),
        Effect.ensuring(Effect.sync(() => pending.delete(key))),
      );
      const shared = yield* Effect.cached(request);
      pending.set(key, shared);
      const value = yield* shared;
      return yield* validated(value);
    }).pipe(Effect.orElseSucceed(() => empty("error")));
  });
  return ForkThreadQuota.of({ read });
});

export const layer = Layer.effect(ForkThreadQuota, make);

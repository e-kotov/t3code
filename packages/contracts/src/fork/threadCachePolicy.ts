import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { ForwardCompatibleOptional, ThreadId, TrimmedNonEmptyString } from "../baseSchemas.ts";

const ThreadCachePolicy = Schema.Literals(["default", "warm", "compact", "off"]);

/** Idle minutes before a Keep-warm Codex thread is warmed; Codex reports no cache lifetime. */
const DEFAULT_CODEX_CACHE_WARM_AFTER_MINUTES = 115;
const CodexCacheWarmAfterMinutes = Schema.Int.check(Schema.isBetween({ minimum: 5, maximum: 720 }));

const NeonCacheWarmAfterMinutes = Schema.Int.check(Schema.isBetween({ minimum: 5, maximum: 55 }));

const IdleThreadMode = Schema.Literals(["off", "warm", "compact"]);
const idleProviderFields = {
  idleMinutes: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: 720 })),
  minContextTokens: Schema.Int.check(Schema.isBetween({ minimum: 1_000, maximum: 10_000_000 })),
};
const IdleProviderSettings = Schema.Struct(idleProviderFields);
const IdleProviderPatch = Schema.Struct({
  idleMinutes: Schema.optionalKey(idleProviderFields.idleMinutes),
  minContextTokens: Schema.optionalKey(idleProviderFields.minContextTokens),
});
const idleProviders = {
  claudeAgent: IdleProviderSettings,
  codex: IdleProviderSettings,
  antigravity: IdleProviderSettings,
  antigravityOrchestrator: Schema.optionalKey(
    Schema.Union([IdleProviderSettings, Schema.Literal("off")]),
  ),
};
const MachineIdlePolicy = Schema.Struct({ mode: IdleThreadMode, ...idleProviders });
const MachineIdlePolicyPatch = Schema.Struct({
  mode: Schema.optionalKey(IdleThreadMode),
  claudeAgent: Schema.optionalKey(IdleProviderPatch),
  codex: Schema.optionalKey(IdleProviderPatch),
  antigravity: Schema.optionalKey(IdleProviderPatch),
  antigravityOrchestrator: Schema.optionalKey(
    Schema.Union([IdleProviderPatch, Schema.Literal("off"), Schema.Null]),
  ),
});

export const idlePolicyCapabilityFields = {
  machineIdlePolicy: Schema.optionalKey(Schema.Boolean),
  machineIdlePolicyRemoval: Schema.optionalKey(Schema.Boolean),
  modelAwareIdlePolicy: Schema.optionalKey(Schema.Boolean),
};

export const idlePolicyCapabilities = {
  machineIdlePolicy: true,
  machineIdlePolicyRemoval: true,
  modelAwareIdlePolicy: true,
};

export const threadCachePolicySettings = {
  machineIdlePolicy: ForwardCompatibleOptional(MachineIdlePolicy),
  /** The numbers of a removed `machineIdlePolicy`, which the next one starts with. */
  machineIdleCutoffs: ForwardCompatibleOptional(Schema.Struct(idleProviders)),
  threadCachePolicies: Schema.Record(ThreadId, ThreadCachePolicy).pipe(
    Schema.withDecodingDefault(Effect.succeed({})),
  ),
  neonCacheWarmAfterMinutes: NeonCacheWarmAfterMinutes.pipe(
    Schema.withDecodingDefault(Effect.succeed(50)),
  ),
  codexCacheWarmAfterMinutes: CodexCacheWarmAfterMinutes.pipe(
    Schema.withDecodingDefault(Effect.succeed(DEFAULT_CODEX_CACHE_WARM_AFTER_MINUTES)),
  ),
  /** Legacy master switch read only while migrating previous warming preferences. */
  cacheWarmingEnabled: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))),
  /** One-time conversion of the former environment master switch to per-thread choices. */
  cacheWarmingInitialized: Schema.Boolean.pipe(Schema.withDecodingDefault(Effect.succeed(false))),
  /** Per-thread cache warmer opt-ins. */
  cacheWarmingSessions: Schema.Record(ThreadId, Schema.Boolean).pipe(
    Schema.withDecodingDefault(Effect.succeed({})),
  ),
  /** Last cache window warmed per thread, retained so restarts cannot repeat it. */
  cacheWarmingLastWindows: Schema.Record(ThreadId, TrimmedNonEmptyString).pipe(
    Schema.withDecodingDefault(Effect.succeed({})),
  ),
};

export const threadCachePolicyPatch = {
  /** `null` removes the policy, so the machine follows `idleCompaction` again. */
  machineIdlePolicy: Schema.optionalKey(Schema.NullOr(MachineIdlePolicyPatch)),
  threadCachePolicies: Schema.optionalKey(
    Schema.Record(ThreadId, Schema.NullOr(ThreadCachePolicy)),
  ),
  codexCacheWarmAfterMinutes: Schema.optionalKey(CodexCacheWarmAfterMinutes),
  neonCacheWarmAfterMinutes: Schema.optionalKey(NeonCacheWarmAfterMinutes),
  cacheWarmingEnabled: Schema.optionalKey(Schema.Boolean),
  cacheWarmingInitialized: Schema.optionalKey(Schema.Boolean),
  /** Per-entry updates; `null` removes one thread's saved choice. */
  cacheWarmingSessions: Schema.optionalKey(Schema.Record(ThreadId, Schema.NullOr(Schema.Boolean))),
  /** Internal per-entry updates used to persist warm-window idempotency. */
  cacheWarmingLastWindows: Schema.optionalKey(
    Schema.Record(ThreadId, Schema.NullOr(TrimmedNonEmptyString)),
  ),
};

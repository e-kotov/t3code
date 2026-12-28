import type { MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  type ProviderInstanceConfig,
  ProviderInstanceId,
} from "@t3tools/contracts/providerInstance";
import {
  DEFAULT_SERVER_SETTINGS,
  globalIdleCompaction,
  idleCompactionPatch,
  readsIdleCompactionModes,
  resolveIdleCompaction,
  withIdleCompaction,
  type IdleCompactionMode,
  type ServerSettings,
  type ServerSettingsPatch,
} from "@t3tools/contracts/settings";
import { COMPACTION_SUGGESTION_MIN_TOKENS } from "./claudeCompaction.ts";

export type ThreadCachePolicy = ServerSettings["threadCachePolicies"][ThreadId];
type PolicySettings = Pick<ServerSettings, "threadCachePolicies" | "cacheWarmingSessions">;
export type MachineIdlePolicy = NonNullable<ServerSettings["machineIdlePolicy"]>;
export type IdleThreadProvider = Exclude<
  keyof MachineIdlePolicy,
  "mode" | "antigravityOrchestrator"
>;
const IDLE_THREAD_PROVIDERS = [
  { driver: "claudeAgent", label: "Claude" },
  { driver: "codex", label: "Codex" },
  { driver: "antigravity", label: "Antigravity" },
] as const satisfies ReadonlyArray<{ driver: IdleThreadProvider; label: string }>;

export const MACHINE_IDLE_COMPACTION_MESSAGE_PREFIX = "idle-compact:machine:";

export function isIdleMaintenanceMessageId(messageId: MessageId): boolean {
  return messageId.startsWith("idle-compact:") || messageId.startsWith("message:cache-warm:");
}

export function showIdleCompactionPlaceholder(messageId: MessageId, active: boolean): boolean {
  return active || !messageId.startsWith(MACHINE_IDLE_COMPACTION_MESSAGE_PREFIX);
}

export function isIdleThreadProvider(driver: string): driver is IdleThreadProvider {
  return IDLE_THREAD_PROVIDERS.some((entry) => entry.driver === driver);
}

export function machineIdlePolicy(settings: ServerSettings): MachineIdlePolicy {
  return (
    settings.machineIdlePolicy ?? {
      mode: globalIdleCompaction(settings) === "beforeCacheExpires" ? "compact" : "off",
      ...(settings.machineIdleCutoffs ?? {
        claudeAgent: { idleMinutes: 55, minContextTokens: COMPACTION_SUGGESTION_MIN_TOKENS },
        codex: {
          idleMinutes: settings.codexCacheWarmAfterMinutes,
          minContextTokens: COMPACTION_SUGGESTION_MIN_TOKENS,
        },
        antigravity: {
          idleMinutes:
            settings.neonCacheWarmAfterMinutes === 50 ? 55 : settings.neonCacheWarmAfterMinutes,
          minContextTokens: COMPACTION_SUGGESTION_MIN_TOKENS,
        },
      }),
    }
  );
}

/** The timers and context cutoffs a machine starts with. */
export const IDLE_THREAD_DEFAULTS = machineIdlePolicy(DEFAULT_SERVER_SETTINGS);

/** Claude's cache lasts an hour, and servers that do not cap the wait never compact after it. */
export const MAX_IDLE_MINUTES: Record<IdleThreadProvider, number> = {
  claudeAgent: 58,
  codex: 720,
  antigravity: 720,
};

export interface IdleThreadMachine {
  readonly settings: ServerSettings;
  readonly capabilities:
    | {
        readonly machineIdlePolicy?: boolean | undefined;
        readonly machineIdlePolicyRemoval?: boolean | undefined;
        readonly modelAwareIdlePolicy?: boolean | undefined;
      }
    | undefined;
}

/**
 * What a machine does with idle threads. "legacy" is a server without a machine policy where other
 * settings make some threads differ from the mode, or cover Claude alone; "warm" is a mode the
 * settings no longer offer.
 */
export type IdleThreadState = IdleCompactionMode | "legacy" | "warm";

/**
 * Clears threads that still warm or compact by their own choice, on fork servers of any age, or
 * null when there are none. Upstream servers have no such choices.
 */
function clearThreadIdleActionsPatch(settings: ServerSettings): ServerSettingsPatch | null {
  const acts = (id: string) =>
    ["warm", "compact"].includes(threadCachePolicy(settings, id as ThreadId));
  const policies = Object.keys(settings.threadCachePolicies).filter(acts);
  const warming = Object.keys(settings.cacheWarmingSessions).filter(
    (id) => acts(id) && !policies.includes(id),
  );
  if (policies.length === 0 && warming.length === 0) return null;
  return {
    ...(policies.length > 0
      ? { threadCachePolicies: Object.fromEntries(policies.map((id) => [id, null])) }
      : {}),
    // The oldest fork servers have only this switch.
    ...(warming.length > 0
      ? { cacheWarmingSessions: Object.fromEntries(warming.map((id) => [id, false])) }
      : {}),
  };
}

/** Whether a Claude account's own setting would still act with the global mode off. */
function hasClaudeAccountWithIdleAction(settings: ServerSettings): boolean {
  const off = withIdleCompaction(settings, "off");
  return Object.entries(settings.providerInstances).some(
    ([id, { driver }]) =>
      driver === "claudeAgent" && resolveIdleCompaction(off, ProviderInstanceId.make(id)) !== "off",
  );
}

/** Only a machine policy overrides Claude accounts, so other servers cannot offer "Never" then. */
export function claudeAccountPreventsNever({ settings, capabilities }: IdleThreadMachine): boolean {
  return (
    capabilities?.machineIdlePolicy !== true &&
    readsIdleCompactionModes(settings) &&
    hasClaudeAccountWithIdleAction(settings)
  );
}

export function idleThreadState({ settings, capabilities }: IdleThreadMachine): IdleThreadState {
  const policy = settings.machineIdlePolicy;
  if (policy !== undefined) return policy.mode === "compact" ? "beforeCacheExpires" : policy.mode;
  const mode = globalIdleCompaction(settings);
  if (clearThreadIdleActionsPatch(settings) !== null) return "legacy";
  // "When you return" is upstream's mode, where a Claude account may have its own setting.
  if (mode === "off" && hasClaudeAccountWithIdleAction(settings)) return "legacy";
  return mode === "beforeCacheExpires" && capabilities?.machineIdlePolicy === true
    ? "legacy"
    : mode;
}

/** The patch that gives a machine this mode, or null when its server cannot apply it. */
export function idleThreadModePatch(
  { settings, capabilities }: IdleThreadMachine,
  mode: IdleCompactionMode,
): ServerSettingsPatch | null {
  if (capabilities?.machineIdlePolicy !== true)
    // A server from before modes reads "off" as "onReturn".
    return mode === "off" &&
      (!readsIdleCompactionModes(settings) ||
        claudeAccountPreventsNever({ settings, capabilities }))
      ? null
      : { ...idleCompactionPatch(settings, mode), ...clearThreadIdleActionsPatch(settings) };
  if (mode !== "onReturn")
    return { machineIdlePolicy: { mode: mode === "off" ? "off" : "compact" } };
  // The server clears by value, so it also finds choices the policy hides from this client.
  if (capabilities.machineIdlePolicyRemoval === true)
    return { ...idleCompactionPatch(settings, mode), machineIdlePolicy: null };
  return settings.machineIdlePolicy === undefined
    ? { ...idleCompactionPatch(settings, mode), ...clearThreadIdleActionsPatch(settings) }
    : null;
}

/** The patch that makes `target` treat idle threads like `source`, or null when it cannot. */
export function copyIdleThreadSettingsPatch(
  source: IdleThreadMachine,
  target: IdleThreadMachine,
): ServerSettingsPatch | null {
  const state = idleThreadState(source);
  if (state === "legacy" || state === "warm" || cannotCopyOrchestratorIdleSetting(source, target)) {
    return null;
  }
  const policy = source.settings.machineIdlePolicy;
  if (
    state !== "beforeCacheExpires" ||
    policy === undefined ||
    target.capabilities?.machineIdlePolicy !== true
  )
    return idleThreadModePatch(target, state);
  const { antigravityOrchestrator, ...base } = policy;
  return {
    machineIdlePolicy:
      target.capabilities.modelAwareIdlePolicy === true &&
      (source.capabilities?.modelAwareIdlePolicy === true || antigravityOrchestrator !== undefined)
        ? { ...base, antigravityOrchestrator: antigravityOrchestrator ?? null }
        : base,
  };
}

export const ANTIGRAVITY_ORCHESTRATOR_LABEL = "Antigravity Orchestrator";

export function cannotCopyOrchestratorIdleSetting(
  source: IdleThreadMachine,
  target: IdleThreadMachine,
): boolean {
  const policy = source.settings.machineIdlePolicy;
  return (
    policy?.mode === "compact" &&
    policy.antigravityOrchestrator !== undefined &&
    (target.capabilities?.machineIdlePolicy !== true ||
      target.capabilities.modelAwareIdlePolicy !== true)
  );
}

export function sameIdleThreadSettings(left: IdleThreadMachine, right: IdleThreadMachine): boolean {
  return (
    !cannotCopyOrchestratorIdleSetting(left, right) &&
    !cannotCopyOrchestratorIdleSetting(right, left) &&
    sameSupportedIdleThreadSettings(left, right)
  );
}

export function shouldCopyIdleThreadSettings(source: IdleThreadMachine, target: IdleThreadMachine) {
  return (
    !cannotCopyOrchestratorIdleSetting(source, target) &&
    !sameSupportedIdleThreadSettings(source, target)
  );
}

/** Compare only what both machines support. */
function sameSupportedIdleThreadSettings(
  left: IdleThreadMachine,
  right: IdleThreadMachine,
): boolean {
  const state = idleThreadState(left);
  if (state !== idleThreadState(right)) return false;
  const [a, b] = [left.settings.machineIdlePolicy, right.settings.machineIdlePolicy];
  // Only "before the cache expires" reads the numbers, and a server without them has none to match.
  if (state !== "beforeCacheExpires" || a === undefined || b === undefined) return true;
  const sameLimits = (x: MachineIdlePolicy["antigravity"], y: typeof x) =>
    x.idleMinutes === y.idleMinutes && x.minContextTokens === y.minContextTokens;
  const x = a.antigravityOrchestrator;
  const y = b.antigravityOrchestrator;
  return (
    IDLE_THREAD_PROVIDERS.every(({ driver }) => sameLimits(a[driver], b[driver])) &&
    // An override equal to the base still matters: subsequent base edits will not affect it.
    ((x === undefined && left.capabilities?.modelAwareIdlePolicy !== true) ||
      (y === undefined && right.capabilities?.modelAwareIdlePolicy !== true) ||
      x === y ||
      (typeof x === "object" && typeof y === "object" && sameLimits(x, y)))
  );
}

export function effectiveLegacyIdleSettings(settings: ServerSettings): ServerSettings {
  if (settings.machineIdlePolicy === undefined) return settings;
  const providerInstances = { ...settings.providerInstances };
  for (const [key, instance] of Object.entries(providerInstances)) {
    if (
      instance.driver !== "claudeAgent" ||
      typeof instance.config !== "object" ||
      instance.config === null ||
      Array.isArray(instance.config)
    )
      continue;
    const config = instance.config as Record<string, unknown>;
    if (config.idleCompaction === undefined || config.idleCompaction === "off") continue;
    providerInstances[ProviderInstanceId.make(key)] = {
      ...instance,
      config: { ...config, idleCompaction: "off" },
    };
  }
  return {
    ...withIdleCompaction(settings, "off"),
    providerInstances,
    threadCachePolicies: Object.fromEntries(
      Object.entries(settings.threadCachePolicies).filter(([, policy]) => policy === "off"),
    ),
    cacheWarmingSessions: {},
  };
}

/** Older clients echo the inactive mode when saving an unrelated Claude instance edit. */
export function preserveEchoedIdleCompaction(
  stored: ProviderInstanceConfig | undefined,
  instance: ProviderInstanceConfig,
): ProviderInstanceConfig {
  if (
    instance.driver !== "claudeAgent" ||
    (stored !== undefined && stored.driver !== instance.driver) ||
    typeof instance.config !== "object" ||
    instance.config === null ||
    !("idleCompaction" in instance.config) ||
    instance.config.idleCompaction !== "off"
  )
    return instance;
  const { idleCompaction: _echoed, ...config } = instance.config;
  const previous = stored?.config;
  return {
    ...instance,
    config:
      typeof previous === "object" && previous !== null && "idleCompaction" in previous
        ? { ...config, idleCompaction: previous.idleCompaction }
        : config,
  };
}

export function preserveIdleCompactionInProviderMap(
  current: ServerSettings,
  providerInstances: ServerSettings["providerInstances"],
): ServerSettings["providerInstances"] {
  if (current.machineIdlePolicy === undefined) return providerInstances;
  return Object.fromEntries(
    Object.entries(providerInstances).map(([id, instance]) => {
      const previous = current.providerInstances[ProviderInstanceId.make(id)];
      return [
        id,
        previous === undefined ? instance : preserveEchoedIdleCompaction(previous, instance),
      ];
    }),
  );
}

export function cacheWarmingEnabled(settings: ServerSettings, threadId: ThreadId): boolean {
  const threadPolicy = threadCachePolicy(settings, threadId);
  return settings.machineIdlePolicy === undefined
    ? threadPolicy === "warm"
    : threadPolicy !== "off" && settings.machineIdlePolicy.mode === "warm";
}

const THREAD_CACHE_POLICIES = [
  {
    value: "default",
    label: "Default",
    description: "Use this machine’s provider settings; no warming.",
  },
  {
    value: "warm",
    label: "Keep warm",
    description: "Send visible, billable warm turns; skip automatic idle compaction.",
  },
  {
    value: "compact",
    label: "Compact before expiry",
    description:
      "Claude only, when idle with at least 200k context tokens and a known cache expiry.",
  },
  {
    value: "off",
    label: "Off",
    description: "No warm turns, idle compaction or return prompts. Manual compaction still works.",
  },
] as const;

export function threadCachePolicy(settings: PolicySettings, threadId: ThreadId): ThreadCachePolicy {
  return (
    settings.threadCachePolicies?.[threadId] ??
    (settings.cacheWarmingSessions?.[threadId] === true ? "warm" : "default")
  );
}

export function resolveThreadIdleCompaction(
  settings: ServerSettings,
  threadId: ThreadId,
  instanceId: ProviderInstanceId,
): IdleCompactionMode {
  const threadPolicy = threadCachePolicy(settings, threadId);
  // Off is a veto. Older per-thread warm/compact choices cannot replace an explicit machine mode.
  if (threadPolicy === "off") return "off";
  if (settings.machineIdlePolicy !== undefined) {
    return settings.machineIdlePolicy.mode === "compact" ? "beforeCacheExpires" : "off";
  }
  switch (threadPolicy) {
    case "warm":
      return "off";
    case "compact":
      return "beforeCacheExpires";
    default:
      return resolveIdleCompaction(settings, instanceId);
  }
}

/**
 * Removing a machine policy returns the machine to upstream's mode, so the "Keep warm" and "Compact
 * before expiry" choices it kept quiet must not resume. A thread set to "Off" stays off, and a
 * Claude account keeps its own setting, which upstream has too.
 */
function withoutThreadIdleActions({ threadCachePolicies, cacheWarmingSessions }: PolicySettings) {
  return {
    threadCachePolicies: Object.fromEntries(
      Object.entries(threadCachePolicies).filter(([, policy]) => policy === "off"),
    ),
    cacheWarmingSessions: Object.fromEntries(
      Object.entries(cacheWarmingSessions).filter(([, enabled]) => !enabled),
    ),
  };
}

/** Check against the current policy before applying a write. Retained cutoffs aren't active. */
export function isStaleIdleCutoffEdit(
  current: ServerSettings,
  patch: ServerSettingsPatch,
): boolean {
  const edit = patch.machineIdlePolicy;
  if (edit == null) return false;
  const orchestrator = edit.antigravityOrchestrator;
  const numbers = orchestrator !== "off" ? orchestrator : undefined;
  const hasIdle = numbers?.idleMinutes !== undefined;
  const hasContext = numbers?.minContextTokens !== undefined;
  // Existing clients send {} for an explicit Custom selection, and a mode with both numbers
  // for a deliberate bulk copy. Numeric editors send only numbers, never a mode.
  const copiesOrchestrator = edit.mode === "compact" && hasIdle && hasContext;
  const policy = current.machineIdlePolicy;
  if (
    (hasIdle || hasContext) &&
    !copiesOrchestrator &&
    (policy?.mode !== "compact" || typeof policy.antigravityOrchestrator !== "object")
  )
    return true;
  return (
    edit.mode === undefined &&
    policy?.mode !== "compact" &&
    (edit.claudeAgent !== undefined || edit.codex !== undefined || edit.antigravity !== undefined)
  );
}

/** Old clients and bulk switches still write booleans. Keep both representations coherent. */
export function threadCachePolicySettingsPatch(
  current: ServerSettings,
  patch: ServerSettingsPatch,
) {
  const idlePatch = patch.machineIdlePolicy;
  const { mode, ...cutoffs } = machineIdlePolicy(current);
  const antigravity = { ...cutoffs.antigravity, ...idlePatch?.antigravity };
  const orchestratorPatch = idlePatch?.antigravityOrchestrator;
  const previousOrchestrator = cutoffs.antigravityOrchestrator;
  const antigravityOrchestrator =
    orchestratorPatch === undefined || orchestratorPatch === "off"
      ? (orchestratorPatch ?? previousOrchestrator)
      : orchestratorPatch === null
        ? undefined
        : {
            ...(typeof previousOrchestrator === "object" ? previousOrchestrator : antigravity),
            ...orchestratorPatch,
          };
  const machinePatch =
    idlePatch === undefined
      ? {}
      : idlePatch === null
        ? {
            machineIdlePolicy: undefined,
            machineIdleCutoffs:
              current.machineIdlePolicy === undefined ? current.machineIdleCutoffs : cutoffs,
          }
        : {
            machineIdlePolicy: {
              mode: idlePatch.mode ?? mode,
              claudeAgent: { ...cutoffs.claudeAgent, ...idlePatch.claudeAgent },
              codex: { ...cutoffs.codex, ...idlePatch.codex },
              antigravity,
              ...(antigravityOrchestrator === undefined ? {} : { antigravityOrchestrator }),
            },
            machineIdleCutoffs: undefined,
          };
  const { threadCachePolicies, cacheWarmingSessions } =
    idlePatch === null ? withoutThreadIdleActions(current) : current;
  if (patch.cacheWarmingSessions === undefined && patch.threadCachePolicies === undefined)
    return { ...machinePatch, threadCachePolicies, cacheWarmingSessions };
  const policies: Record<string, ThreadCachePolicy> = { ...threadCachePolicies };
  const warming: Record<string, boolean> = { ...cacheWarmingSessions };
  for (const [id, enabled] of Object.entries(patch.cacheWarmingSessions ?? {})) {
    if (enabled === null) delete warming[id];
    else warming[id] = enabled;
    delete policies[id];
  }
  for (const [id, policy] of Object.entries(patch.threadCachePolicies ?? {})) {
    if (policy === null || policy === "default") delete policies[id];
    else policies[id] = policy;
    warming[id] = policy === "warm";
  }
  return { ...machinePatch, threadCachePolicies: policies, cacheWarmingSessions: warming };
}

export function isNeonCacheModel(model: string | undefined): boolean {
  return model !== undefined && /^gemini-4-neon(?:-(?:low|medium|high|xhigh))?$/.test(model);
}

export function supportsThreadCachePolicy(
  driver: string | null | undefined,
  model?: string,
  neonCacheWarming?: boolean,
  machine = false,
): boolean {
  if (machine) return typeof driver === "string" && isIdleThreadProvider(driver);
  return (
    driver === "codex" ||
    driver === "claudeAgent" ||
    (driver === "antigravity" && neonCacheWarming === true && isNeonCacheModel(model))
  );
}

export function threadCacheMenuMode(
  settings: Pick<ServerSettings, "machineIdlePolicy"> | null | undefined,
  capabilities: IdleThreadMachine["capabilities"],
) {
  if (settings?.machineIdlePolicy === undefined) return "legacy";
  return capabilities?.modelAwareIdlePolicy === true ? "machine" : "hidden";
}

export function cachePolicyChoices(driver: string | null | undefined, machine = false) {
  if (machine)
    return [
      { ...THREAD_CACHE_POLICIES[0], description: "Follow the machine’s idle setting." },
      THREAD_CACHE_POLICIES[3],
    ];
  return THREAD_CACHE_POLICIES.filter(
    (choice) => choice.value !== "compact" || driver === "claudeAgent",
  );
}

export function visibleThreadCachePolicy(policy: ThreadCachePolicy, machine: boolean) {
  return machine && policy !== "off" ? "default" : policy;
}

export function idleThreadProviderRows(capabilities: IdleThreadMachine["capabilities"]) {
  return capabilities?.modelAwareIdlePolicy === true
    ? [
        ...IDLE_THREAD_PROVIDERS,
        { driver: "antigravityOrchestrator", label: ANTIGRAVITY_ORCHESTRATOR_LABEL } as const,
      ]
    : IDLE_THREAD_PROVIDERS;
}

export const ORCHESTRATOR_IDLE_MODES = ["default", "custom", "off"] as const;
export type OrchestratorIdleMode = (typeof ORCHESTRATOR_IDLE_MODES)[number];

export function orchestratorIdleMode(policy: MachineIdlePolicy): OrchestratorIdleMode {
  const entry = policy.antigravityOrchestrator;
  return entry === undefined ? "default" : entry === "off" ? "off" : "custom";
}

export function orchestratorIdleModePatch(mode: OrchestratorIdleMode): ServerSettingsPatch {
  return {
    machineIdlePolicy: {
      antigravityOrchestrator: mode === "default" ? null : mode === "off" ? "off" : {},
    },
  };
}

export const CACHE_CHIP_PATH =
  "M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM9 9h6v6H9ZM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3M19 9h3m-3 6h3";
export const CACHE_CHIP_MODIFIERS: Record<ThreadCachePolicy, string> = {
  default: "",
  warm: "M18 12c1 3-2 3-2 6a3 3 0 0 0 6 0c0-2-2-3-2-4 0 2-2 2-2 3",
  compact: "m13 13 3 3m-3 0h3v-3m6 9-3-3m0 3v-3h3",
  off: "M3 3 21 21",
};

export function cachePolicyDriver(
  settings: Pick<ServerSettings, "providerInstances">,
  instanceId: ProviderInstanceId | undefined,
  fallback?: string | null,
) {
  return (
    (instanceId === undefined
      ? undefined
      : (settings.providerInstances[instanceId]?.driver ??
        (instanceId === "codex" || instanceId === "claudeAgent" || instanceId === "antigravity"
          ? instanceId
          : fallback))) ?? fallback
  );
}

export function legacyCacheWarmingMigration(
  settings: Pick<
    ServerSettings,
    | "cacheWarmingInitialized"
    | "cacheWarmingEnabled"
    | "cacheWarmingSessions"
    | "threadCachePolicies"
  >,
): ServerSettingsPatch | null {
  if (settings.cacheWarmingInitialized) return null;
  return {
    cacheWarmingInitialized: true,
    ...(!settings.cacheWarmingEnabled
      ? {
          cacheWarmingSessions: Object.fromEntries(
            Object.keys(settings.cacheWarmingSessions)
              .filter((id) => settings.threadCachePolicies[id as ThreadId] === undefined)
              .map((id) => [id, false]),
          ),
        }
      : {}),
  };
}

const CACHE_CHIP_FRAME = "M0 0H24V24H0Z";
const CACHE_CHIP_BADGE = "M12 18a6 6 0 1 0 12 0a6 6 0 1 0-12 0Z";
export const CACHE_CHIP_CLIPS: Record<ThreadCachePolicy, string> = {
  default: CACHE_CHIP_FRAME,
  warm: CACHE_CHIP_FRAME + CACHE_CHIP_BADGE,
  compact: CACHE_CHIP_FRAME + CACHE_CHIP_BADGE,
  off: CACHE_CHIP_FRAME + "M1.4 4.6 4.6 1.4 22.6 19.4 19.4 22.6Z",
};

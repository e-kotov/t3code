import {
  AuthDiagnosticsReadScope,
  AuthOrchestrationReadScope,
  AuthProvidersManageScope,
  sessionGrantsScope,
} from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { RelayClientEnvironmentRecord } from "@t3tools/contracts/relay";
import { resolveEnvironmentMachineKind } from "@t3tools/contracts/server";
import { UsageDay, type UsageSummary } from "@t3tools/contracts/usage";
import { WRAPPED_UNTIL } from "@t3tools/shared/wrappedEveryone";
import {
  type WrappedMachineSource,
  wrappedMachines,
  wrappedSpendSince,
} from "@t3tools/shared/wrappedMachines";
import {
  buildWrappedReport,
  WRAPPED_MIN_PROMPTS,
  type WrappedReport,
} from "@t3tools/shared/wrappedReport";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Atom from "effect/reactivity/Atom";
import type * as AtomRegistry from "effect/reactivity/AtomRegistry";

import type { EnvironmentPresentation } from "../connection/presentation.ts";
import { type createServerEnvironmentAtoms, isUnknownRequestTag } from "./server.ts";
import type { createEnvironmentSessionAtoms } from "./session.ts";
import type { EnvironmentShellState } from "./shell.ts";
import { type UsageAccessPrompt, unansweredUsageAccessRequests } from "./usageAccess.ts";

export interface WrappedAtomOptions {
  readonly presentationsAtom: Atom.Atom<ReadonlyMap<EnvironmentId, EnvironmentPresentation>>;
  readonly sessionStateAtom: ReturnType<typeof createEnvironmentSessionAtoms>["sessionStateAtom"];
  readonly historyRevisionAtom: (environmentId: EnvironmentId) => Atom.Atom<string>;
  readonly server: Pick<
    ReturnType<typeof createServerEnvironmentAtoms>,
    "configValueAtom" | "wrappedUsageSummary" | "wrappedHistory"
  >;
}

/** Refresh when an existing shell observes a removal or authoritative replacement, not every turn. */
export function createWrappedHistoryRevisionAtom(
  shellState: (environmentId: EnvironmentId) => Atom.Atom<EnvironmentShellState>,
) {
  return Atom.family((environmentId: EnvironmentId) =>
    Atom.make((get) => {
      const { generation, removedAt } = get(shellState(environmentId));
      let latest = 0;
      for (const sequence of removedAt.values()) latest = Math.max(latest, sequence);
      return `${generation}:${removedAt.size}:${latest}`;
    }),
  );
}

type SessionState = Atom.Type<ReturnType<WrappedAtomOptions["sessionStateAtom"]>>;

const canReadWrapped = (session: Extract<SessionState, { readonly _tag: "Success" }>) =>
  sessionGrantsScope(session.value, AuthDiagnosticsReadScope) &&
  sessionGrantsScope(session.value, AuthOrchestrationReadScope);

/**
 * What a machine can add to Wrapped. `outdated` runs a T3 Code from before Wrapped, and `denied`
 * is connected without permission to read its history.
 */
export type WrappedMachineStatus =
  | "ready"
  | "loading"
  | "offline"
  | "outdated"
  | "denied"
  | "failed";

export interface EnvironmentWrappedStatus {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly status: WrappedMachineStatus;
}

/** The phones' start page. It is a slide, so it has one look in light and dark mode. */
export const WRAPPED_START = {
  bg: "#D5C4FF",
  water: "#C6B1FA",
  ink: "#1C1036",
  dim: "rgba(28,16,54,0.68)",
  accent: "#3B1A9E",
} as const;

export const T3_WORDMARK_PATH =
  "M33.4509 93V47.56H15.5309V37H64.3309V47.56H46.4109V93H33.4509ZM86.7253 93.96C82.832 93.96 78.9653 93.4533 75.1253 92.44C71.2853 91.3733 68.032 89.88 65.3653 87.96L70.4053 78.04C72.5386 79.5867 75.0186 80.8133 77.8453 81.72C80.672 82.6267 83.5253 83.08 86.4053 83.08C89.6586 83.08 92.2186 82.44 94.0853 81.16C95.952 79.88 96.8853 78.12 96.8853 75.88C96.8853 73.7467 96.0586 72.0667 94.4053 70.84C92.752 69.6133 90.0853 69 86.4053 69H80.4853V60.44L96.0853 42.76L97.5253 47.4H68.1653V37H107.365V45.4L91.8453 63.08L85.2853 59.32H89.0453C95.9253 59.32 101.125 60.8667 104.645 63.96C108.165 67.0533 109.925 71.0267 109.925 75.88C109.925 79.0267 109.099 81.9867 107.445 84.76C105.792 87.48 103.259 89.6933 99.8453 91.4C96.432 93.1067 92.0586 93.96 86.7253 93.96Z";

const STATUS_ORDER = ["ready", "loading", "outdated", "denied", "failed", "offline"] as const;

const byShortLabel = (a: { readonly label: string }, b: { readonly label: string }) =>
  a.label.trim().length - b.label.trim().length || a.label.localeCompare(b.label);

/** One row per machine name. A machine saved twice shows its better connection. */
export function deduplicateWrappedEnvironments<
  T extends Pick<EnvironmentWrappedStatus, "label" | "status">,
>(environments: readonly T[]): readonly T[] {
  const byLabel = new Map<string, T>();
  for (const env of environments) {
    const key = env.label.trim().toLowerCase();
    const existing = byLabel.get(key);
    if (!existing || STATUS_ORDER.indexOf(env.status) < STATUS_ORDER.indexOf(existing.status)) {
      byLabel.set(key, env);
    }
  }
  return Array.from(byLabel.values()).sort(byShortLabel);
}

/** The account's T3 Connect machines this device can still add: one per name, none already reachable. */
export function connectableWrappedEnvironments(
  saved: readonly EnvironmentWrappedStatus[],
  discovered: Iterable<{ readonly environment: RelayClientEnvironmentRecord }>,
): readonly RelayClientEnvironmentRecord[] {
  const savedIds = new Set(saved.map((env) => env.environmentId));
  const labels = new Set(
    saved.flatMap((env) => (env.status === "offline" ? [] : [env.label.trim().toLowerCase()])),
  );
  const connectable: RelayClientEnvironmentRecord[] = [];
  for (const { environment } of discovered) {
    const label = environment.label.trim().toLowerCase();
    if (savedIds.has(environment.environmentId) || labels.has(label)) continue;
    labels.add(label);
    connectable.push(environment);
  }
  return connectable.sort(byShortLabel);
}

/** Model names come from other machines, so no JSON may close its script or open another. */
const inlineJson = (json: string) => json.replaceAll("<", "\\u003c");

const inlineScript = (js: string) => js.replace(/<(\/script|!--)/gi, "<\\$1");

/** The generated Wrapped page as one HTML document, for a mobile app's web view. */
export function wrappedWebDocument(input: {
  readonly bundle: {
    readonly js: string;
    readonly css: string;
    readonly translations: Readonly<Record<string, string>>;
  };
  readonly report: WrappedReport;
  readonly appearance: "light" | "dark";
  readonly locale: string;
  readonly background: string;
  readonly insets?: { readonly top: number; readonly bottom: number };
  /** The app can put the card in the photo library, where its web view cannot copy an image. */
  readonly savesImages?: boolean;
}): string {
  const globals = {
    __WRAPPED_REPORT__: {
      ...input.report,
      ...(input.report.machines === undefined
        ? {}
        : {
            machines: {
              ...input.report.machines,
              list: input.report.machines.list.map((machine) =>
                machine.kind === "phone" ? { ...machine, kind: "server" } : machine,
              ),
            },
          }),
    },
    __WRAPPED_INSETS__: input.insets ?? { top: 0, bottom: 0 },
    __WRAPPED_APPEARANCE__: input.appearance,
    __WRAPPED_LOCALE__: input.locale,
    __WRAPPED_SAVES__: input.savesImages === true,
  };
  const translations = input.bundle.translations[input.locale] ?? "{}";
  // oxlint-disable-next-line t3code/no-untranslated-copy -- page markup, not copy
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover" />
  <style>
    html,body,#root{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:${input.background};-webkit-user-select:none;user-select:none}
  </style>
  <style>${input.bundle.css}</style>
</head>
<body>
  <div id="root"></div>
  <script>
    Object.assign(window,${inlineJson(JSON.stringify(globals))},{__WRAPPED_TRANSLATIONS__:${inlineJson(translations)}});
  </script>
  <script>${inlineScript(input.bundle.js)}</script>
</body>
</html>`;
}

export interface WrappedView {
  readonly environments: readonly EnvironmentWrappedStatus[];
  readonly isPending: boolean;
  readonly isLoading: boolean;
  /** Everything the ready machines know, as one year. Null while `isPending`. */
  readonly report: WrappedReport | null;
  /** Agents that wait for permission before their spend outside T3 Code can count. */
  readonly accessPrompts: ReadonlyArray<UsageAccessPrompt>;
  readonly storyKey: string;
}

export function wrappedPlaybackReport(
  playbackKey: string | null,
  live: Pick<WrappedView, "isPending" | "storyKey" | "report">,
): WrappedReport | null {
  return !live.isPending && playbackKey === live.storyKey ? live.report : null;
}

/** How long the start page waits for every machine before it offers to start without the rest. */
const PATIENCE = "5 seconds";

/** A first scan of every agent's history can take minutes. The story starts without it after this. */
const USAGE_PATIENCE = "8 seconds";

const LAST_AT = Date.parse(WRAPPED_UNTIL) - 1;
const utcDay = (at: number) => UsageDay.make(DateTime.formatIsoDateUtc(DateTime.makeUnsafe(at)));

export function createWrappedViewAtom(options: WrappedAtomOptions) {
  return Atom.family((timeZone: string) => {
    const readUnder = new WeakMap<
      AtomRegistry.AtomRegistry,
      Map<EnvironmentId, { revision: string; staleTimestamp?: number }>
    >();
    const patienceAtom = Atom.make(Effect.sleep(PATIENCE));
    // An answer starts a new scan, so each number of open questions has its own wait.
    const usagePatienceAtom = Atom.family((_openQuestions: number) =>
      Atom.make(Effect.sleep(USAGE_PATIENCE)),
    );
    return Atom.make((get): WrappedView => {
      const sources: WrappedMachineSource[] = [];
      const sourceKeys: unknown[] = [];
      const read = (
        environmentId: EnvironmentId,
        { connection, entry, serverConfig }: EnvironmentPresentation,
      ): WrappedMachineStatus => {
        const { label } = entry.target;
        if (connection.phase !== "connected") {
          return connection.phase === "connecting" && serverConfig?.environment.alwaysOn !== false
            ? "loading"
            : "offline";
        }
        const session = get(options.sessionStateAtom(environmentId));
        if (session._tag === "Initial" || session.waiting) return "loading";
        if (session._tag !== "Success") return "failed";
        if (!canReadWrapped(session)) return "denied";
        if (serverConfig === null) return "loading";
        if (serverConfig.environment.capabilities?.wrappedHistory !== true) return "outdated";
        const query = options.server.wrappedHistory({ environmentId, input: {} });
        const revision = get(options.historyRevisionAtom(environmentId));
        const result = get(query);
        let revisions = readUnder.get(get.registry);
        if (!revisions) {
          revisions = new Map();
          readUnder.set(get.registry, revisions);
        }
        const previous = revisions.get(environmentId);
        if (previous === undefined) revisions.set(environmentId, { revision });
        if (previous !== undefined && previous.revision !== revision) {
          revisions.set(environmentId, {
            revision,
            ...(result._tag === "Success" ? { staleTimestamp: result.timestamp } : {}),
          });
          get.refresh(query);
          return "loading";
        }
        if (result._tag === "Initial" || result.waiting) return "loading";
        if (result._tag === "Success") {
          if (previous?.staleTimestamp === result.timestamp) return "loading";
          revisions.set(environmentId, { revision });
          sources.push({
            environmentId,
            label,
            kind: resolveEnvironmentMachineKind(serverConfig),
            history: result.value,
            usage: null,
            hasUnreadAgents: false,
          });
          sourceKeys.push([
            environmentId,
            revision,
            session.value.sessionId,
            session.timestamp,
            result.timestamp,
          ]);
          return "ready";
        }
        return isUnknownRequestTag(result.cause) ? "outdated" : "failed";
      };
      const environments = Array.from(
        get(options.presentationsAtom),
        ([environmentId, presentation]): EnvironmentWrappedStatus => ({
          environmentId,
          label: presentation.entry.target.label,
          status: read(environmentId, presentation),
        }),
      );
      const isReading =
        environments.some(({ status }) => status === "loading") &&
        (sources.length === 0 || get(patienceAtom)._tag !== "Success");
      const report =
        isReading || sources.length === 0
          ? null
          : buildWrappedReport(
              sources.map(({ history }) => history),
              timeZone,
            );
      // Without a story, or a Spend slide to compare with, there is nothing to ask permission for.
      const since =
        report?.spend && report.prompts >= WRAPPED_MIN_PROMPTS
          ? wrappedSpendSince(sources.map(({ history }) => history))
          : null;
      const accessPrompts: UsageAccessPrompt[] = [];
      const counting = new Set<EnvironmentId>();
      const readUsage = (source: WrappedMachineSource, sinceAt: number): UsageSummary | null => {
        const { environmentId, label } = source;
        const session = get(options.sessionStateAtom(environmentId));
        if (session._tag !== "Success" || session.waiting || !canReadWrapped(session)) return null;
        const result = get(
          options.server.wrappedUsageSummary({
            environmentId,
            // T3 Code's own spend starts and ends on UTC days, so the rest has to as well.
            input: { sinceDay: utcDay(sinceAt), untilDay: utcDay(LAST_AT), timeZone: "UTC" },
          }),
        );
        if (result._tag === "Initial" || result.waiting) {
          counting.add(environmentId);
          return null;
        }
        if (result._tag !== "Success") return null;
        const isScanning = result.value.sources.some(({ refreshing }) => refreshing);
        if (isScanning) counting.add(environmentId);
        for (const { instanceId, driver } of unansweredUsageAccessRequests({
          canAnswer: sessionGrantsScope(session.value, AuthProvidersManageScope),
          summary: result.value,
          config: get(options.server.configValueAtom(environmentId)),
        })) {
          accessPrompts.push({ environmentId, environmentLabel: label, instanceId, driver });
        }
        // Half a scan would make T3 Code's share look too large.
        return isScanning || result.value.accessRequests === undefined ? null : result.value;
      };
      const counted =
        since === null
          ? sources
          : sources.map((source) => {
              const { environmentId } = source;
              const config = get(options.server.configValueAtom(environmentId));
              const usage = readUsage(source, since);
              return {
                ...source,
                usage,
                hasUnreadAgents:
                  accessPrompts.some((prompt) => prompt.environmentId === environmentId) ||
                  config?.providers.some(
                    ({ instanceId, enabled }) =>
                      enabled &&
                      config.settings.providerInstances[instanceId]?.usageAccess === "denied",
                  ) === true,
              };
            });
      const isPending =
        isReading ||
        (counting.size > 0 && get(usagePatienceAtom(accessPrompts.length))._tag !== "Success");
      const machines = wrappedMachines(counted);
      const shown = environments.map((env): EnvironmentWrappedStatus =>
        counting.has(env.environmentId) ? { ...env, status: "loading" } : env,
      );
      return {
        environments: shown,
        isPending,
        isLoading: shown.some(({ status }) => status === "loading"),
        accessPrompts,
        storyKey: JSON.stringify([
          sourceKeys,
          counted.map(({ environmentId, usage, hasUnreadAgents }) => [
            environmentId,
            usage?.readAt,
            usage?.revision,
            hasUnreadAgents,
          ]),
        ]),
        report:
          isPending || report === null ? null : { ...report, ...(machines ? { machines } : {}) },
      };
    }).pipe(Atom.setIdleTTL(0), Atom.withLabel(`wrapped:${timeZone}`));
  });
}

// The embedded node forwards connections without occupying Android's VPN slot.
import type { BuiltInTailnet } from "@t3tools/client-runtime/connection";
import * as Effect from "effect/Effect";
import { msg } from "gt-i18n";

import { m } from "../../i18n/messages.ts";

export type BuiltInTailnetPosition = BuiltInTailnet.BuiltInTailnetPosition;

export interface BuiltInTailnetStatus {
  readonly state: "stopped" | "starting" | "needs-login" | "needs-approval" | "running";
  readonly authUrl?: string;
  readonly name?: string;
  readonly addresses?: ReadonlyArray<string>;
  readonly error?: string;
  readonly forwards: ReadonlyArray<{ target: string; port: number; active: number }>;
}

type Reply<T> =
  | { readonly ok: true; readonly result: T }
  | { readonly ok: false; readonly error: string };

/** The tailnet part of `T3Device`; tests pass a fake. */
export interface TailnetNative {
  tailnetAvailable(): boolean;
  tailnetConfig(): {
    readonly enabled: boolean;
    readonly position: string;
    readonly signedIn: boolean;
    readonly idleTimeoutSeconds: number;
  };
  setTailnetConfig(enabled: boolean, position: string): void;
  tailnetStart(idleTimeoutSeconds: number): Promise<string>;
  tailnetStop(): Promise<string>;
  tailnetLogout(): Promise<string>;
  tailnetStatus(): Promise<string>;
  tailnetWaitReady(timeoutMs: number): Promise<string>;
  tailnetForward(target: string): Promise<string>;
  tailnetLogs(): Promise<string>;
  phoneShareState(): { readonly enabled: boolean; readonly status: string };
  setPhoneShareEnabled(enabled: boolean): void;
}

export interface BuiltInTailnetSnapshot {
  readonly enabled: boolean;
  readonly position: BuiltInTailnetPosition;
  readonly signedIn: boolean;
  readonly status: BuiltInTailnetStatus | null;
  readonly error: string | null;
  readonly phoneShare: { readonly enabled: boolean; readonly status: string };
}

export const BUILT_IN_TAILNET_POSITIONS: ReadonlyArray<BuiltInTailnetPosition> = [
  "first",
  "before-tailscale",
  "after-tailscale",
  "last",
];

// Well inside the 15 s per route the connection supervisor allows an attempt.
const READY_TIMEOUT_MS = 10_000;

function parse<T>(json: string): Reply<T> {
  try {
    return JSON.parse(json) as Reply<T>;
  } catch {
    return { ok: false, error: m(msg("Unreadable reply from built-in Tailscale.")) };
  }
}

/**
 * apps/mobile's built-in Tailscale store over an injected native module. `appActive` and
 * `directNotificationsEnabled` decide whether a connection attempt may start the node: in the
 * background it runs only for direct notifications.
 */
export function makeBuiltInTailnetController(
  native: TailnetNative | null,
  host: {
    readonly appActive: () => boolean;
    readonly directNotificationsEnabled: () => boolean;
  },
) {
  // Asking loads the Go engine, so a node that was never enabled does not load it at launch.
  let availability: boolean | undefined;
  const isAvailable = () => (availability ??= native?.tailnetAvailable() === true);

  function readConfig(): Pick<BuiltInTailnetSnapshot, "enabled" | "position" | "signedIn"> {
    const config = native?.tailnetConfig() ?? null;
    return {
      enabled: config?.enabled === true && isAvailable(),
      position:
        BUILT_IN_TAILNET_POSITIONS.find((position) => position === config?.position) ?? "first",
      signedIn: config?.signedIn === true,
    };
  }

  let snapshot: BuiltInTailnetSnapshot = {
    ...readConfig(),
    status: null,
    error: null,
    phoneShare: { enabled: false, status: "Off" },
  };
  const listeners = new Set<() => void>();

  function publish(patch: Partial<BuiltInTailnetSnapshot>) {
    snapshot = { ...snapshot, ...patch };
    for (const listener of listeners) listener();
  }

  function publishReply(
    reply: Reply<BuiltInTailnetStatus>,
    patch: Partial<BuiltInTailnetSnapshot> = {},
  ) {
    // Native code records the sign-in state from every reply.
    publish(
      reply.ok
        ? { status: reply.result, error: null, signedIn: readConfig().signedIn, ...patch }
        : { error: reply.error, ...patch },
    );
    return reply.ok ? reply.result : null;
  }

  function phoneShare() {
    const state = native!.phoneShareState();
    return { enabled: state.enabled, status: state.status };
  }

  // While the user signs in from Settings, a connection attempt must not stop
  // the node that is waiting for that login.
  let signingIn = false;

  /** Starts the node and waits until it runs or needs the user. */
  async function startAndWait(): Promise<BuiltInTailnetStatus | null> {
    const started = publishReply(
      parse<BuiltInTailnetStatus>(
        await native!.tailnetStart(native!.tailnetConfig().idleTimeoutSeconds),
      ),
    );
    if (started === null || started.state === "running") return started;
    return publishReply(
      parse<BuiltInTailnetStatus>(await native!.tailnetWaitReady(READY_TIMEOUT_MS)),
    );
  }

  async function stop(): Promise<void> {
    if (!isAvailable()) return;
    publishReply(parse<BuiltInTailnetStatus>(await native!.tailnetStop()));
  }

  async function forwardTargets(targets: ReadonlyArray<string>): Promise<Map<string, number>> {
    const ports = new Map<string, number>();
    const config = readConfig();
    // Only a signed-in node takes part; signing in happens in Settings.
    if (!config.enabled || !config.signedIn) return ports;
    if (!host.appActive() && !host.directNotificationsEnabled()) return ports;
    const status = await startAndWait();
    if (status?.state !== "running") {
      // Signing in happens in Settings; do not keep a signed-out node polling.
      if (!signingIn && (status?.state === "needs-login" || status?.state === "needs-approval")) {
        await native!.tailnetStop();
      }
      return ports;
    }
    for (const target of targets) {
      const reply = parse<{ port: number }>(await native!.tailnetForward(target));
      if (reply.ok) ports.set(target, reply.result.port);
      else publish({ error: reply.error });
    }
    return ports;
  }

  /** What the connection driver sees; undefined where the module is missing. */
  const driver: BuiltInTailnet.BuiltInTailnet | undefined =
    native === null
      ? undefined
      : {
          mode: () => {
            const config = readConfig();
            return config.enabled && config.signedIn ? config.position : "off";
          },
          forward: (targets) =>
            Effect.promise(() =>
              forwardTargets(targets).catch((error: unknown) => {
                publish({ error: error instanceof Error ? error.message : String(error) });
                return new Map<string, number>();
              }),
            ),
        };

  return {
    isAvailable,
    driver,
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    setConfig(enabled: boolean, position: BuiltInTailnetPosition) {
      if (!isAvailable()) return;
      native!.setTailnetConfig(enabled, position);
      publish(readConfig());
      if (!enabled) void stop();
    },
    async refreshStatus(): Promise<void> {
      if (!isAvailable()) return;
      const reply = parse<BuiltInTailnetStatus>(await native!.tailnetStatus());
      publishReply(reply, { phoneShare: phoneShare() });
    },
    setPhoneSharing(enabled: boolean): void {
      if (!isAvailable()) throw new Error("Built-in Tailscale is unavailable.");
      native!.setPhoneShareEnabled(enabled);
      publish({ phoneShare: phoneShare() });
    },
    stop,
    async signOut(): Promise<void> {
      if (!isAvailable()) return;
      publishReply(parse<BuiltInTailnetStatus>(await native!.tailnetLogout()));
    },
    async logs(): Promise<ReadonlyArray<string>> {
      if (!isAvailable()) return [];
      const reply = parse<{ lines: ReadonlyArray<string> }>(await native!.tailnetLogs());
      return reply.ok ? reply.result.lines : [];
    },
    /** Starts the node for sign-in; returns the login page to open, or null once it runs. */
    async beginSignIn(): Promise<string | null> {
      if (!isAvailable()) return null;
      signingIn = true;
      const status = await startAndWait();
      if (status?.state === "needs-login" && status.authUrl) return status.authUrl;
      signingIn = false;
      return null;
    },
    endSignIn() {
      signingIn = false;
    },
  };
}

export type BuiltInTailnetController = ReturnType<typeof makeBuiltInTailnetController>;

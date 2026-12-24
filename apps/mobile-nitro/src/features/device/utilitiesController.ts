import {
  UtilitySnapshot,
  utilityAggregate,
  utilityStatuses,
  type UtilitySnapshot as Snapshot,
} from "@t3tools/contracts/fork/deviceUtilities";
import * as Schema from "effect/Schema";

/** The utilities part of `T3Device`; tests pass a fake. */
export interface UtilitiesNative {
  utilitiesSnapshot(): string;
  importUtilities(): void;
  checkUtility(serviceId: string, revision: number): void;
  runUtilityAction(serviceId: string, actionId: string, revision: number): void;
}

const decode = Schema.decodeUnknownSync(UtilitySnapshot);

/**
 * apps/mobile's utilities store over an injected native module: it starts a bounded Termux check
 * for each service that is due, and polls while the app is active and the dashboard is shown.
 */
export function makeUtilitiesController(
  native: UtilitiesNative | null,
  host: {
    readonly appActive: () => boolean;
    readonly onAppActive: (listener: () => void) => () => void;
    readonly now: () => number;
  },
) {
  let state: { snapshot: Snapshot | null; error: string | null; now: number } = {
    snapshot: null,
    error: null,
    now: host.now(),
  };
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;
  let stopAppListener: (() => void) | undefined;
  let lastRead = 0;

  function publish(snapshot: Snapshot | null, error: string | null) {
    state = { snapshot, error, now: host.now() };
    for (const listener of listeners) listener();
  }

  function refresh(manual = false) {
    if (!native) return;
    try {
      let snapshot = decode(JSON.parse(native.utilitiesSnapshot()));
      const now = host.now();
      if (!snapshot.error && snapshot.config) {
        for (const service of snapshot.config.services) {
          if (
            !service.enabled ||
            snapshot.actions.some((r) => r.serviceId === service.id && r.finishedAt === null)
          )
            continue;
          const last = snapshot.checks.find((r) => r.serviceId === service.id);
          const due =
            !last ||
            (last.finishedAt !== null &&
              (manual ||
                (service.intervalSeconds > 0 &&
                  now - last.startedAt >= service.intervalSeconds * 1000)));
          if (due) native.checkUtility(service.id, snapshot.revision);
        }
        snapshot = decode(JSON.parse(native.utilitiesSnapshot()));
      }
      lastRead = now;
      publish(snapshot, null);
    } catch (cause) {
      publish(state.snapshot, String(cause));
    }
  }

  function tick() {
    if (!host.appActive()) return;
    const running =
      state.snapshot?.checks.some((r) => r.finishedAt === null) ||
      state.snapshot?.actions.some((r) => r.finishedAt === null) ||
      state.snapshot?.error?.includes("Importing");
    if (running || host.now() - lastRead >= 10_000) refresh();
  }

  return {
    available: native !== null,
    refresh,
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1 && native) {
        stopAppListener = host.onAppActive(() => refresh(true));
        timer = setInterval(tick, 2000);
        if (host.appActive()) refresh(true);
      }
      return () => {
        listeners.delete(listener);
        if (!listeners.size) {
          if (timer) clearInterval(timer);
          stopAppListener?.();
        }
      };
    },
    importConfig() {
      try {
        native?.importUtilities();
        refresh();
      } catch (cause) {
        publish(state.snapshot, String(cause));
      }
    },
    runAction(serviceId: string, actionId: string, revision: number) {
      try {
        native?.runUtilityAction(serviceId, actionId, revision);
        refresh();
      } catch (cause) {
        publish(state.snapshot, String(cause));
      }
    },
  };
}

export function utilitiesView(state: {
  readonly snapshot: Snapshot | null;
  readonly error: string | null;
  readonly now: number;
}) {
  const statuses = state.snapshot ? utilityStatuses(state.snapshot, state.now) : [];
  return {
    ...state,
    statuses,
    aggregate: state.error ? ("unknown" as const) : utilityAggregate(statuses),
  };
}

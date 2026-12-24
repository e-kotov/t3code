// oxlint-disable effecttsgo/node-builtin-import, effecttsgo/global-timers-in-effect -- The bridge owns native process/socket callbacks.
import * as NodeCrypto from "node:crypto";
import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { OrchestratorMcpFailure } from "@t3tools/contracts/orchestratorMcp";
import * as HostProcess from "@t3tools/shared/HostProcess";
import * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as Queue from "effect/Queue";
import type * as Scope from "effect/Scope";
import * as Schema from "effect/Schema";

import * as PreviewManager from "./Manager.ts";
import type {
  ServerBrowser,
  ServerBrowserViewer,
  ServerBrowserViewerOutput,
} from "./ServerBrowser.ts";
import {
  betterWrightCommand,
  BetterWrightBridge,
  BetterWrightCleanupError,
  startBetterWrightViewer,
} from "./BetterWrightBridge.ts";
import { probeBetterWright } from "./BetterWrightProbe.ts";

export const BrowserHandoffInput = Schema.Struct({
  session: Schema.String.check(
    Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/),
    Schema.isMaxLength(128),
  ),
  pageId: Schema.String.check(
    Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/),
    Schema.isMaxLength(128),
  ),
  profile: Schema.optional(
    Schema.String.check(Schema.isPattern(/^[A-Za-z0-9][A-Za-z0-9._:-]*$/), Schema.isMaxLength(64)),
  ),
  prompt: Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(1000)),
  timeoutMs: Schema.optional(
    Schema.Int.check(Schema.isBetween({ minimum: 10_000, maximum: 600_000 })),
  ),
});
export type BrowserHandoffInput = typeof BrowserHandoffInput.Type;
export const BrowserHandoffResult = Schema.Struct({
  outcome: Schema.Literals(["completed", "cancelled", "timed-out"]),
  message: Schema.String,
});

type AttachInput = Parameters<ServerBrowser["Service"]["attachViewer"]>[0];

type BetterWrightViewerLeaseResult =
  | { readonly _tag: "NotFound" }
  | { readonly _tag: "Busy" }
  | {
      readonly _tag: "Leased";
      readonly pageId: string;
      readonly port: number;
      readonly token: string;
      /** False unless this lease still holds control of the active handoff. */
      readonly complete: Effect.Effect<boolean>;
      readonly finished: Effect.Effect<void>;
    };

export class BetterWrightHandoff extends Context.Service<
  BetterWrightHandoff,
  {
    readonly request: (
      threadId: ThreadId,
      input: BrowserHandoffInput,
    ) => Effect.Effect<typeof BrowserHandoffResult.Type, OrchestratorMcpFailure>;
    readonly manages: (threadId: string, tabId: string) => boolean;
    readonly closed: (threadId: string, tabId: string) => void;
    readonly attachViewer: (
      input: AttachInput,
    ) => Effect.Effect<ServerBrowserViewer | undefined, never, Scope.Scope>;
    /** Lends the standalone viewer to one SSH fallback; control returns when the scope closes. */
    readonly leaseViewer: (input: {
      readonly threadId: string;
      readonly tabId: string;
    }) => Effect.Effect<BetterWrightViewerLeaseResult, never, Scope.Scope>;
  }
>()("t3/preview/BetterWrightHandoff") {}

export const make = Effect.fn("BetterWrightHandoff.make")(function* (
  startViewer: typeof startBetterWrightViewer = startBetterWrightViewer,
) {
  const manager = yield* PreviewManager.PreviewManager;
  const runPromise = Effect.runPromiseWith(yield* Effect.context<never>());
  let busy = false;
  let cleanupFailed = false;
  let settling: Promise<void> = Promise.resolve();
  let cancelActive: () => void = () => undefined;
  let active:
    | {
        threadId: string;
        tabId: string;
        pageId: string;
        bridge: BetterWrightBridge;
        viewerUrl: string;
      }
    | undefined;
  const manages = (threadId: string, tabId: string) =>
    active?.threadId === threadId && active.tabId === tabId;

  const request = Effect.fn("BetterWrightHandoff.request")(function* (
    threadId: ThreadId,
    input: BrowserHandoffInput,
  ) {
    const env = yield* HostProcess.Environment;
    let cleaned: Promise<void> = Promise.resolve();
    return yield* Effect.tryPromise({
      try: async (parentSignal) => {
        if (cleanupFailed)
          throw new Error(
            "A previous browser viewer did not stop cleanly. Inspect it and restart this T3 server before another handoff.",
          );
        if (busy)
          throw new Error(
            "A BetterWright handoff is already active on this environment; finish it first.",
          );
        const command = betterWrightCommand(env.T3CODE_BETTERWRIGHT_VIEW_COMMAND);
        const runCommand = betterWrightCommand(
          env.T3CODE_BETTERWRIGHT_RUN_COMMAND,
          "T3CODE_BETTERWRIGHT_RUN_COMMAND",
        );
        busy = true;
        const cleanup = Promise.withResolvers<void>();
        cleaned = settling = cleanup.promise;
        const cancellation = new AbortController();
        const signal = AbortSignal.any([parentSignal, cancellation.signal]);
        cancelActive = () => cancellation.abort();
        let bridge: BetterWrightBridge | undefined;
        let viewer: Awaited<ReturnType<typeof startBetterWrightViewer>> | undefined;
        let tabId: string | undefined;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let attachTimer: ReturnType<typeof setTimeout> | undefined;
        let lastNavigation = { url: "about:blank", title: input.prompt };
        const probeAbort = new AbortController();
        const probes = new Set<Promise<boolean>>();
        const abort = () => bridge?.finish("cancelled");
        signal.addEventListener("abort", abort, { once: true });
        try {
          const started = await startViewer(command, input, signal);
          viewer = started;
          bridge = new BetterWrightBridge(
            started.url,
            input,
            (url, title) => {
              lastNavigation = { url, title };
              if (!tabId) return;
              void runPromise(
                manager
                  .reportStatus({
                    threadId,
                    tabId,
                    navStatus: { _tag: "Success", url, title },
                    canGoBack: false,
                    canGoForward: false,
                    serverControlled: true,
                  })
                  .pipe(Effect.ignore),
              );
            },
            undefined,
            (x, y) => {
              const pending = probeBetterWright(runCommand, input, x, y, probeAbort.signal);
              probes.add(pending);
              void pending.finally(() => probes.delete(pending));
              return pending;
            },
          );
          void started.closed.then(() => bridge?.finish("cancelled"));
          timer = setTimeout(() => bridge?.finish("timed-out"), input.timeoutMs ?? 300_000);
          attachTimer = setTimeout(() => bridge?.finish("cancelled"), 25_000);
          signal.throwIfAborted();
          const ready = await Promise.race([
            bridge.waitUntilReady().then(() => "ready" as const),
            bridge.waitUntilFinished(),
          ]);
          clearTimeout(attachTimer);
          if (ready !== "ready")
            return {
              outcome: ready,
              message:
                "The requested browser page could not be attached. Do not continue as if the human completed it.",
            };
          const current = bridge;
          const viewerUrl = started.url;
          const snapshot = await runPromise(
            manager.open({
              threadId,
              runtime: "server",
              reveal: true,
              beforePublish: (snapshot) => {
                active = {
                  threadId,
                  tabId: snapshot.tabId,
                  pageId: input.pageId,
                  bridge: current,
                  viewerUrl,
                };
              },
            }),
          );
          tabId = snapshot.tabId;
          await runPromise(manager.markHeadless({ threadId, tabId }));
          await runPromise(
            manager.reportStatus({
              threadId,
              tabId,
              navStatus: { _tag: "Success", ...lastNavigation },
              canGoBack: false,
              canGoForward: false,
              serverControlled: true,
            }),
          );
          const outcome = await bridge.waitUntilFinished();
          return {
            outcome,
            message:
              outcome === "completed"
                ? "The human released browser control. Reinspect the original BetterWright page in the same session before continuing; this does not establish CAPTCHA or login success."
                : "Browser handoff ended without completion. Do not assume the CAPTCHA or login succeeded.",
          };
        } catch (cause) {
          if (cause instanceof BetterWrightCleanupError) cleanupFailed = true;
          throw cause;
        } finally {
          clearTimeout(timer);
          clearTimeout(attachTimer);
          signal.removeEventListener("abort", abort);
          probeAbort.abort();
          await Promise.all(probes);
          bridge?.finish("cancelled");
          let stopped = false;
          try {
            if (tabId) await runPromise(manager.close({ threadId, tabId }).pipe(Effect.ignore));
            await viewer?.stop();
            stopped = !cleanupFailed;
          } finally {
            active = undefined;
            busy = !stopped;
            cleanupFailed = !stopped;
            cancelActive = () => undefined;
            cleanup.resolve();
          }
        }
      },
      catch: (cause) =>
        new OrchestratorMcpFailure({
          code: "invalid_request",
          message: cause instanceof Error ? cause.message : "Browser handoff failed.",
        }),
    }).pipe(Effect.ensuring(Effect.promise(() => cleaned)));
  });

  const attachViewer = Effect.fn("BetterWrightHandoff.attachViewer")(function* (
    input: AttachInput,
  ) {
    if (!manages(input.threadId, input.tabId)) return undefined;
    const bridge = active!.bridge;
    const output = yield* Queue.make<ServerBrowserViewerOutput>({
      capacity: 64,
      strategy: "dropping",
    });
    const runFork = Effect.runForkWith(yield* Effect.context<never>());
    const id = NodeCrypto.randomUUID();
    let paused = input.paused === true;
    let latestFrame: Extract<ServerBrowserViewerOutput, { _tag: "frame" }> | undefined;
    const push = (value: ServerBrowserViewerOutput) => {
      runFork(Queue.offer(output, value));
    };
    const detach = bridge.attach(id, {
      canOperate: input.canOperate,
      push: (value) => {
        if (value._tag === "frame") {
          latestFrame = { ...value, ack: Effect.void };
          if (!paused) push(latestFrame);
        } else {
          push(value);
        }
      },
    });
    yield* Effect.addFinalizer(() => Effect.sync(detach));
    return {
      output,
      input: (message: unknown) => Effect.sync(() => bridge.input(id, message)),
      // BetterWright sends one shared capture stream. A per-viewer cap must
      // not resize it for every viewer or change the page's input viewport.
      setFrameCap: () => Effect.void,
      setPaused: (next: boolean) =>
        Effect.sync(() => {
          if (paused === next) return;
          paused = next;
          // Only pause this viewer's frames. The shared bridge and its input stay active.
          if (!paused && latestFrame !== undefined) push(latestFrame);
        }),
    };
  });

  const leaseViewer = Effect.fn("BetterWrightHandoff.leaseViewer")(function* (input: {
    readonly threadId: string;
    readonly tabId: string;
  }): Effect.fn.Return<BetterWrightViewerLeaseResult, never, Scope.Scope> {
    if (!active || !manages(input.threadId, input.tabId)) return { _tag: "NotFound" };
    const { bridge, viewerUrl, pageId } = active;
    const id = `ssh-fallback:${NodeCrypto.randomUUID()}`;
    if (!bridge.claimExternal(id)) return { _tag: "Busy" };
    yield* Effect.addFinalizer(() => Effect.sync(() => bridge.releaseExternal(id)));
    const viewer = new URL(viewerUrl);
    return {
      _tag: "Leased",
      pageId,
      port: Number(viewer.port),
      token: viewer.searchParams.get("t") ?? "",
      complete: Effect.sync(() => bridge.completeExternal(id)),
      finished: Effect.promise(() => bridge.waitUntilFinished()).pipe(Effect.asVoid),
    };
  });

  yield* Effect.addFinalizer(() =>
    Effect.promise(async () => {
      cancelActive();
      active?.bridge.finish("cancelled");
      await settling;
    }),
  );
  return BetterWrightHandoff.of({
    request,
    manages,
    attachViewer,
    leaseViewer,
    closed: (threadId, tabId) => {
      if (manages(threadId, tabId)) active?.bridge.finish("cancelled");
    },
  });
});

export const layer = Layer.effect(BetterWrightHandoff, make());

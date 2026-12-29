import { mSource } from "gt-react";
import type { AnyRouter } from "@tanstack/react-router";
import { EnvironmentId, ProjectId } from "@t3tools/contracts/baseSchemas";
import type { PullRequestRef } from "@t3tools/contracts/pullRequest";
import type { PullRequestReviewGuideResult } from "@t3tools/contracts/pullRequestReviewGuide";
import * as Effect from "effect/Effect";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it, vi } from "vite-plus/test";

import * as settings from "~/hooks/useSettings";
import { guideRunKey, useGuideRunStore } from "./guideRunStore";
import { startGuideRunNotifications } from "./PullRequestGuideRunCoordinator";

const guides = vi.hoisted(() => ({
  family: null as unknown as (key: string) => unknown,
}));
vi.mock(import("~/state/pullRequests"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    pullRequestEnvironment: {
      ...actual.pullRequestEnvironment,
      reviewGuide: ((target: { environmentId: string; input: PullRequestRef }) =>
        guides.family(`${target.environmentId}:${target.input.number}`)) as never,
    },
  };
});

const guideAtom = Atom.family((_key: string) =>
  Atom.make<AsyncResult.AsyncResult<PullRequestReviewGuideResult, never>>(AsyncResult.initial()),
);
guides.family = guideAtom;

const environmentId = EnvironmentId.make("env-1");
function reference(number: number): PullRequestRef {
  return { projectId: ProjectId.make("project-1"), repository: "acme/app", number };
}
const running = {
  guide: null,
  run: { _tag: "Running" },
} as unknown as PullRequestReviewGuideResult;
const idle = { guide: null, run: null } as unknown as PullRequestReviewGuideResult;

function setup() {
  useGuideRunStore.setState({ watches: {} });
  const registry = AtomRegistry.make();
  const refresh = vi.spyOn(registry, "refresh");
  const refreshed = () =>
    refresh.mock.calls.flatMap(([atom]) =>
      [1, 2].filter((number) => atom === guideAtom(`${environmentId}:${number}`)).map(String),
    );
  const navigate = vi.fn();
  const stop = startGuideRunNotifications(registry, { navigate } as unknown as AnyRouter, mSource);
  const watch = (number: number, since = 0) =>
    useGuideRunStore.getState().watch({
      environmentId,
      reference: reference(number),
      title: null,
      previousGuideAt: null,
      previousFailedAt: null,
      since,
    });
  return { registry, refreshed, stop, watch, navigate };
}

it("polls each watched run once, however often the watches change", () => {
  using _timers = { [Symbol.dispose]: () => vi.useRealTimers() };
  vi.useFakeTimers();
  const { registry, refreshed, stop, watch } = setup();
  registry.set(guideAtom(`${environmentId}:1`), AsyncResult.success(running));
  registry.set(guideAtom(`${environmentId}:2`), AsyncResult.success(running));
  watch(1);
  watch(2);
  vi.advanceTimersByTime(5_000);
  expect(refreshed().toSorted()).toEqual(["1", "2"]);
  stop();
});

it("does not report the previous run's failure when a Running answer starts a watch", () => {
  using _timers = { [Symbol.dispose]: () => vi.useRealTimers() };
  vi.useFakeTimers();
  const { registry, stop } = setup();
  const atom = guideAtom(`${environmentId}:1`);
  const key = guideRunKey(environmentId, reference(1));
  registry.set(
    atom,
    AsyncResult.success({
      guide: null,
      run: { _tag: "Failed", failedAt: "2026-10-01T00:00:00.000Z", detail: "old failure" },
    } as unknown as PullRequestReviewGuideResult),
  );
  // What the reviewGuide answer handler does before the Running answer replaces the atom's value.
  useGuideRunStore.getState().watch({
    environmentId,
    reference: reference(1),
    title: null,
    previousGuideAt: null,
    previousFailedAt: null,
    since: 0,
    answeredRunning: true,
  });
  expect(useGuideRunStore.getState().watches[key]).toBeDefined();
  registry.set(atom, AsyncResult.success(running));
  expect(useGuideRunStore.getState().watches[key]).toBeDefined();
  registry.set(atom, AsyncResult.success(idle));
  expect(useGuideRunStore.getState().watches[key]).toBe(undefined);
  stop();
});

it("lets a status read slower than the poll interval finish", async () => {
  using _timers = { [Symbol.dispose]: () => vi.useRealTimers() };
  vi.useFakeTimers();
  let reads = 0;
  let interrupted = 0;
  const replies: Array<(result: PullRequestReviewGuideResult) => void> = [];
  const slowAtom = Atom.make(
    Effect.gen(function* () {
      reads += 1;
      if (reads === 1) return running;
      return yield* Effect.promise(
        (signal) =>
          new Promise<PullRequestReviewGuideResult>((resolve) => {
            replies.push(resolve);
            signal.addEventListener("abort", () => {
              interrupted += 1;
            });
          }),
      );
    }),
  );
  const family = guides.family;
  guides.family = () => slowAtom;
  using _family = { [Symbol.dispose]: () => (guides.family = family) };
  vi.stubGlobal("document", { visibilityState: "hidden", hasFocus: () => false });
  using _document = { [Symbol.dispose]: () => vi.unstubAllGlobals() };
  const { stop, watch } = setup();
  const key = guideRunKey(environmentId, reference(1));
  watch(1);
  // The first poll starts a read that is still pending when the second poll fires.
  await vi.advanceTimersByTimeAsync(10_000);
  expect(interrupted).toBe(0);
  replies[0]?.({
    guide: null,
    run: { _tag: "Failed", failedAt: "2026-12-01T00:00:00.000Z", detail: "boom" },
  } as unknown as PullRequestReviewGuideResult);
  await vi.advanceTimersByTimeAsync(0);
  expect(useGuideRunStore.getState().watches[key]).toBe(undefined);
  stop();
});

it.each(["desktop", "browser", "rejected"] as const)(
  "reveals the desktop window only when a guide notification is clicked (%s)",
  async (kind) => {
    const currentSettings = settings.getClientSettings();
    const settingsMock = vi.spyOn(settings, "getClientSettings").mockReturnValue({
      ...currentSettings,
      notificationMode: "notifications",
    });
    using _settings = { [Symbol.dispose]: () => settingsMock.mockRestore() };
    const notifications: EventTarget[] = [];
    const close = vi.fn();
    class MockNotification extends EventTarget {
      static permission = "granted";
      close = close;
      constructor() {
        super();
        notifications.push(this);
      }
    }
    const focus = vi.fn();
    const revealWindow =
      kind === "rejected"
        ? vi.fn().mockRejectedValue(new Error("unavailable"))
        : vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("Notification", MockNotification);
    vi.stubGlobal("document", { visibilityState: "hidden", hasFocus: () => false });
    vi.stubGlobal("window", {
      focus,
      ...(kind === "browser" ? {} : { desktopBridge: { revealWindow } }),
    });
    using _globals = { [Symbol.dispose]: () => vi.unstubAllGlobals() };
    const { registry, stop, navigate } = setup();
    using _stop = { [Symbol.dispose]: stop };
    const atom = guideAtom(environmentId + ":1");
    registry.set(atom, AsyncResult.success(running));
    useGuideRunStore.getState().watch({
      environmentId,
      reference: reference(1),
      title: "Test guide",
      previousGuideAt: null,
      previousFailedAt: null,
      since: 0,
    });
    registry.set(
      atom,
      AsyncResult.success({
        guide: null,
        run: { _tag: "Failed", failedAt: "2026-12-01T00:00:00.000Z", detail: "boom" },
      } as unknown as PullRequestReviewGuideResult),
    );
    expect(notifications).toHaveLength(1);
    expect(revealWindow).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    notifications[0]?.dispatchEvent(new Event("click"));
    await Promise.resolve();
    expect(revealWindow).toHaveBeenCalledTimes(kind === "browser" ? 0 : 1);
    expect(focus).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "/pull-requests",
        search: expect.objectContaining({
          selectedEnvironmentId: environmentId,
          selectedProjectId: reference(1).projectId,
          number: 1,
        }),
      }),
    );
  },
);

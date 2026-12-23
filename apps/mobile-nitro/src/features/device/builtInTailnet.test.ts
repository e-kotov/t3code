import { describe, expect, it } from "@effect/vitest";
import * as Effect from "effect/Effect";

import "../../platform/intlPolyfills.ts";

import {
  makeBuiltInTailnetController,
  type BuiltInTailnetStatus,
  type TailnetNative,
} from "./builtInTailnetController.ts";
import {
  builtInTailnetRowDetail,
  describeBuiltInTailnetStatus,
} from "./builtInTailnetPresentation.ts";

const reply = (result: unknown) => JSON.stringify({ ok: true, result });
const status = (state: BuiltInTailnetStatus["state"], extra: object = {}) =>
  reply({ state, forwards: [], ...extra });

function fakeNative(options: { enabled?: boolean; signedIn?: boolean; state?: string } = {}) {
  const calls: string[] = [];
  let config = {
    enabled: options.enabled ?? true,
    position: "after-tailscale",
    signedIn: options.signedIn ?? true,
    idleTimeoutSeconds: 300,
  };
  let state = options.state ?? "running";
  let share = { enabled: false, status: "Off" };
  const native: TailnetNative = {
    tailnetAvailable: () => {
      calls.push("loadEngine");
      return true;
    },
    tailnetConfig: () => config,
    setTailnetConfig: (enabled, position) => {
      calls.push(`config ${enabled} ${position}`);
      config = { ...config, enabled, position };
    },
    tailnetStart: async (idle) => {
      calls.push(`start ${idle}`);
      return status(state as BuiltInTailnetStatus["state"]);
    },
    tailnetStop: async () => {
      calls.push("stop");
      state = "stopped";
      return status("stopped");
    },
    tailnetLogout: async () => {
      calls.push("logout");
      config = { ...config, signedIn: false };
      return status("needs-login");
    },
    tailnetStatus: async () => status(state as BuiltInTailnetStatus["state"]),
    tailnetWaitReady: async () => {
      calls.push("waitReady");
      return status(state as BuiltInTailnetStatus["state"], {
        authUrl: "https://login.tailscale.com/a/1",
      });
    },
    tailnetForward: async (target) => {
      calls.push(`forward ${target}`);
      return target.startsWith("bad")
        ? JSON.stringify({ ok: false, error: "no route" })
        : reply({ port: 4100 + calls.length });
    },
    tailnetLogs: async () => reply({ lines: ["a", "b"] }),
    phoneShareState: () => share,
    setPhoneShareEnabled: (enabled) => {
      calls.push(`share ${enabled}`);
      share = { enabled, status: enabled ? "Starting" : "Off" };
    },
  };
  return { native, calls };
}

const foreground = { appActive: () => true, directNotificationsEnabled: () => false };

describe("Nitro built-in Tailscale", () => {
  it("routes through the node only when enabled and signed in, at the saved position", () => {
    const mode = (native: TailnetNative) =>
      makeBuiltInTailnetController(native, foreground).driver?.mode();
    expect(mode(fakeNative().native)).toBe("after-tailscale");
    expect(mode(fakeNative({ signedIn: false }).native)).toBe("off");
    expect(mode(fakeNative({ enabled: false }).native)).toBe("off");
    expect(makeBuiltInTailnetController(null, foreground).driver).toBeUndefined();
  });

  it.effect("forwards each target through a running node and reports a failed one", () =>
    Effect.gen(function* () {
      const { native, calls } = fakeNative();
      const tailnet = makeBuiltInTailnetController(native, foreground);
      const ports = yield* tailnet.driver!.forward(["100.64.0.1:3773", "bad:1"]);
      expect([...ports.keys()]).toEqual(["100.64.0.1:3773"]);
      expect(calls).toEqual([
        "loadEngine",
        "start 300",
        "forward 100.64.0.1:3773",
        "forward bad:1",
      ]);
      expect(tailnet.getSnapshot().error).toBe("no route");
    }),
  );

  it.effect("starts the node only when signed in and visible or notifying", () =>
    Effect.gen(function* () {
      const signedOut = fakeNative({ signedIn: false });
      yield* makeBuiltInTailnetController(signedOut.native, foreground).driver!.forward(["h:1"]);
      expect(signedOut.calls).toEqual(["loadEngine"]);

      const background = fakeNative();
      const hidden = { appActive: () => false, directNotificationsEnabled: () => false };
      yield* makeBuiltInTailnetController(background.native, hidden).driver!.forward(["h:1"]);
      expect(background.calls).toEqual(["loadEngine"]);

      const notifying = fakeNative();
      const listening = { appActive: () => false, directNotificationsEnabled: () => true };
      yield* makeBuiltInTailnetController(notifying.native, listening).driver!.forward(["h:1"]);
      expect(notifying.calls).toEqual(["loadEngine", "start 300", "forward h:1"]);
    }),
  );

  it.effect("stops a node that needs a login, except while Settings signs in", () =>
    Effect.gen(function* () {
      const attempt = fakeNative({ state: "needs-login" });
      const tailnet = makeBuiltInTailnetController(attempt.native, foreground);
      const ports = yield* tailnet.driver!.forward(["h:1"]);
      expect(ports.size).toBe(0);
      expect(attempt.calls).toEqual(["loadEngine", "start 300", "waitReady", "stop"]);

      const signIn = fakeNative({ state: "needs-login" });
      const settings = makeBuiltInTailnetController(signIn.native, foreground);
      expect(yield* Effect.promise(settings.beginSignIn)).toBe("https://login.tailscale.com/a/1");
      yield* settings.driver!.forward(["h:1"]);
      expect(signIn.calls).not.toContain("stop");
      settings.endSignIn();
      yield* settings.driver!.forward(["h:1"]);
      expect(signIn.calls.at(-1)).toBe("stop");
    }),
  );

  it("turning it off stops the node, and phone sharing follows the native service", async () => {
    const { native, calls } = fakeNative();
    const tailnet = makeBuiltInTailnetController(native, foreground);
    tailnet.setPhoneSharing(true);
    expect(tailnet.getSnapshot().phoneShare).toEqual({ enabled: true, status: "Starting" });
    tailnet.setConfig(false, "first");
    await Promise.resolve();
    expect(calls).toEqual(["loadEngine", "share true", "config false first", "stop"]);
    expect(tailnet.getSnapshot()).toMatchObject({ enabled: false, position: "first" });
  });

  it.effect("does not load the engine at launch while built-in Tailscale is off", () =>
    Effect.gen(function* () {
      const { native, calls } = fakeNative({ enabled: false });
      const tailnet = makeBuiltInTailnetController(native, foreground);
      expect(tailnet.driver?.mode()).toBe("off");
      expect((yield* tailnet.driver!.forward(["h:1"])).size).toBe(0);
      expect(tailnet.getSnapshot().enabled).toBe(false);
      expect(calls).toEqual([]);
    }),
  );

  it("keeps the last status when the engine reply cannot be read", async () => {
    const { native } = fakeNative();
    const tailnet = makeBuiltInTailnetController(
      { ...native, tailnetStatus: async () => "not json" },
      foreground,
    );
    await tailnet.refreshStatus();
    expect(tailnet.getSnapshot()).toMatchObject({
      status: null,
      error: "Unreadable reply from built-in Tailscale.",
    });
  });

  it("describes the node as apps/mobile does", () => {
    expect(builtInTailnetRowDetail({ enabled: false, signedIn: true, position: "last" })).toBe(
      "Off",
    );
    expect(builtInTailnetRowDetail({ enabled: true, signedIn: false, position: "last" })).toBe(
      "Not signed in",
    );
    expect(
      builtInTailnetRowDetail({ enabled: true, signedIn: true, position: "before-tailscale" }),
    ).toBe("Before Tailscale app");
    expect(
      describeBuiltInTailnetStatus(
        {
          state: "running",
          name: "t3-pixel",
          addresses: ["100.64.0.9"],
          forwards: [{ target: "h:1", port: 4101, active: 2 }],
        },
        true,
      ),
    ).toBe("Connected as t3-pixel (100.64.0.9). 2 open connections.");
    expect(describeBuiltInTailnetStatus(null, false)).toBe(
      "Not signed in. Built-in Tailscale is used only after you sign in.",
    );
  });
});

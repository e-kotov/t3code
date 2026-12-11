import * as NodeModule from "node:module";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

const { config, nativeImport } = vi.hoisted(() => ({
  config: {
    extra: {} as { eas?: { projectId?: unknown }; relay?: { url: string } },
  },
  nativeImport: vi.fn(),
}));
vi.mock("expo-constants", () => ({ default: { expoConfig: config } }));
// Vite may resolve the mock while building the module graph without running the SDK.
vi.mock("expo-observe", () => ({}));

beforeEach(() => {
  // The Metro adapter uses CommonJS require, which the ESM mock does not intercept.
  const require = NodeModule.createRequire(import.meta.url);
  const id = require.resolve("expo-observe");
  const prior = require.cache[id];
  const mock = new NodeModule.Module(id);
  mock.loaded = true;
  mock.exports = {
    get Observe() {
      nativeImport();
      throw new Error("Mock loader was accessed.");
    },
  };
  require.cache[id] = mock;
  return () => {
    if (prior === undefined) delete require.cache[id];
    else require.cache[id] = prior;
  };
});

afterEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  nativeImport.mockClear();
  config.extra = {};
});

it.each([undefined, "", "  ", null])(
  "starts without loading native Observe when the project ID is %s",
  async (projectId) => {
    vi.stubGlobal("__DEV__", false);
    config.extra = {
      ...(projectId === undefined ? {} : { eas: { projectId } }),
      relay: { url: "https://relay.example.test" },
    };
    const startup = await import("./observe");
    expect(startup.crashReportingAvailable).toBe(false);
    await expect(startup.setCrashReportsEnabled(true)).resolves.toBeUndefined();
    const { Observe } = await import("./forkObserve");
    expect(() => Observe.reportError(new Error("render failure"))).not.toThrow();
    expect(nativeImport).not.toHaveBeenCalled();
  },
);

it("accesses the mocked native loader when given a project ID", async () => {
  config.extra = { eas: { projectId: "test-project-id" } };
  await expect(import("./forkObserve")).rejects.toThrow("Mock loader was accessed.");
  expect(nativeImport).toHaveBeenCalledOnce();
});

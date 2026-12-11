import * as NodeModule from "node:module";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

const { config, nativeImport, nativeModule } = vi.hoisted(() => {
  const nativeImport = vi.fn();
  return {
    config: {
      extra: {} as { eas?: { projectId?: unknown }; relay?: { url: string } },
    },
    nativeImport,
    nativeModule: {
      get Observe() {
        nativeImport();
        throw new Error("Project ID is required to send observability metrics.");
      },
    },
  };
});
vi.mock("expo-constants", () => ({ default: { expoConfig: config } }));
// Resolving the mock is harmless; reading the native API is not.
vi.mock("expo-observe", () => nativeModule);

beforeEach(() => {
  // The Metro adapter uses CommonJS require, which the ESM mock does not intercept.
  const require = NodeModule.createRequire(import.meta.url);
  const id = require.resolve("expo-observe");
  const prior = require.cache[id];
  const mock = new NodeModule.Module(id);
  mock.loaded = true;
  mock.exports = nativeModule;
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
    await expect(startup.setCrashReportsEnabled(true)).resolves.toBeUndefined();
    expect(startup.crashReportingAvailable).toBe(false);
    const { Observe } = await import("./forkObserve");
    expect(() => Observe.reportError(new Error("render failure"))).not.toThrow();
    expect(nativeImport).not.toHaveBeenCalled();
  },
);

it("accesses the mocked native loader when given a project ID", async () => {
  config.extra = { eas: { projectId: "test-project-id" } };
  await expect(import("./forkObserve")).rejects.toThrow(
    "Project ID is required to send observability metrics.",
  );
  expect(nativeImport).toHaveBeenCalledOnce();
});

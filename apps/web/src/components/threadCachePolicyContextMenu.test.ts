import { expect, it, vi } from "vite-plus/test";
import { AuthSettingsWriteScope } from "@t3tools/contracts/auth";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ContextMenuItem, ContextMenuSource } from "@t3tools/contracts/ipc";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { DEFAULT_SERVER_SETTINGS, type ServerSettings } from "@t3tools/contracts/settings";
import { applyServerSettingsPatch } from "@t3tools/shared/serverSettings";

const state = vi.hoisted(() => ({
  selected: null as string | null,
  canWrite: true,
  source: undefined as ContextMenuSource | undefined,
  items: [] as readonly ContextMenuItem[],
  write: vi.fn(),
  settings: undefined as ServerSettings | undefined,
}));
vi.mock("../rpc/atomRegistry", () => ({
  appAtomRegistry: {
    get: (atom: string) =>
      atom === "config"
        ? { environment: { capabilities: { modelAwareIdlePolicy: true } } }
        : (state.settings ?? DEFAULT_SERVER_SETTINGS),
  },
}));
vi.mock("../state/server", () => ({
  serverEnvironment: {
    settingsValueAtom: () => "settings",
    configValueAtom: () => "config",
    updateSettings: "update",
  },
}));
vi.mock("../state/session", () => ({
  readEnvironmentScope: (_env: string, scope: string) =>
    scope === AuthSettingsWriteScope && state.canWrite,
}));
vi.mock("@t3tools/client-runtime/state/runtime", () => ({
  runAtomCommand: (...args: unknown[]) => {
    state.write(...args);
    return Promise.resolve({ _tag: "Success" });
  },
}));
vi.mock("../localApi", () => ({
  readLocalApi: () => ({
    contextMenu: {
      show: (items: readonly ContextMenuItem[], _position: unknown, source?: ContextMenuSource) => {
        state.source = source;
        state.items = items;
        return Promise.resolve(state.selected);
      },
    },
  }),
}));
vi.mock("../state/entities", () => ({ readProject: vi.fn() }));
vi.mock("./ui/toast", () => ({
  toastManager: { add: vi.fn() },
  stackedThreadToast: (value: unknown) => value,
}));
vi.mock("../composerDraftStore", () => ({
  useComposerDraftStore: { getState: () => ({ addThreadContexts: vi.fn() }) },
}));

import { showThreadCachePolicyMenu } from "./threadCachePolicyContextMenu";
const thread = {
  environmentId: EnvironmentId.make("remote-machine"),
  id: ThreadId.make("thread"),
  modelSelection: { instanceId: ProviderInstanceId.make("claudeAgent"), model: "claude" },
  cacheHud: null,
};

it("adds a checked per-thread menu while preserving ordinary actions and targets the correct remote machine", async () => {
  state.selected = "rename";
  expect(
    await showThreadCachePolicyMenu(
      thread,
      [{ id: "rename", label: "Rename" }],
      undefined,
      undefined,
      "keyboard",
    ),
  ).toBe("rename");
  expect(state.source).toBe("keyboard");
  expect(state.items[0]).toEqual({ id: "rename", label: "Rename" });
  expect(
    state.items[1]?.children?.find((choice) => choice.id === "cache-policy:default")?.checked,
  ).toBe(true);
  state.source = undefined;
  expect(
    await showThreadCachePolicyMenu(
      { ...thread, projectId: ProjectId.make("project"), title: "Thread" },
      [{ id: "rename", label: "Rename" }],
      undefined,
      async () => null,
      "keyboard",
    ),
  ).toBe("rename");
  expect(state.source).toBe("keyboard");
  state.selected = "cache-policy:warm";
  expect(await showThreadCachePolicyMenu(thread, [])).toBeNull();
  expect(state.write).toHaveBeenCalledWith(
    expect.anything(),
    "update",
    {
      environmentId: thread.environmentId,
      input: { patch: { threadCachePolicies: { [thread.id]: "warm" } } },
    },
    expect.anything(),
  );
});

it("offers only Default and Off to an Orchestrator thread on a machine policy", async () => {
  state.settings = applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, {
    machineIdlePolicy: { mode: "compact" },
    threadCachePolicies: { [thread.id]: "off" },
  });
  state.selected = "cache-policy:default";
  state.write.mockClear();
  try {
    await showThreadCachePolicyMenu(
      {
        ...thread,
        modelSelection: {
          instanceId: ProviderInstanceId.make("antigravity"),
          model: "gemini-pro-orchestrator-neon",
        },
      },
      [],
    );
    expect(state.items[0]?.children?.map(({ id, checked }) => [id, checked])).toEqual([
      ["cache-policy:default", false],
      ["cache-policy:off", true],
    ]);
    expect(state.write).toHaveBeenCalledWith(
      expect.anything(),
      "update",
      {
        environmentId: thread.environmentId,
        input: { patch: { threadCachePolicies: { [thread.id]: "default" } } },
      },
      expect.anything(),
    );
  } finally {
    state.settings = undefined;
  }
});

it("requires settings permission even when a menu implementation returns a disabled action", async () => {
  state.canWrite = false;
  state.selected = "cache-policy:off";
  state.write.mockClear();
  await showThreadCachePolicyMenu(thread, []);
  expect(state.items[0]?.children?.every((choice) => choice.disabled)).toBe(true);
  expect(state.write).not.toHaveBeenCalled();
  state.canWrite = true;
});

import type { ReactNode } from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { DEFAULT_SERVER_SETTINGS, type ServerSettingsPatch } from "@t3tools/contracts/settings";
import { applyServerSettingsPatch } from "@t3tools/shared/serverSettings";
import { idleThreadState } from "@t3tools/shared/threadCachePolicy";
import { expect, it, vi } from "vite-plus/test";
import { IdleThreadSettings, type IdleThreadMachineTarget } from "./IdleThreadSettings";

vi.mock("react-native", () => ({
  View: ({ children }: { children: ReactNode }) => <div>{children}</div>,
  TextInput: () => null,
  Pressable: (props: { children: ReactNode; disabled?: boolean; onPress: () => void }) => (
    <button disabled={props.disabled} onClick={props.onPress}>
      {props.children}
    </button>
  ),
}));
vi.mock("../../components/ui/AppText", () => ({
  AppText: ({ children }: { children: ReactNode }) => <span>{children}</span>,
}));
vi.mock("../../components/ui/ListChoiceRow", () => ({
  ListChoiceRow: (props: {
    label: string;
    selected: boolean;
    disabled?: boolean;
    onPress: () => void;
  }) => (
    <button
      role="radio"
      aria-checked={props.selected}
      disabled={props.disabled}
      onClick={props.onPress}
    >
      {props.label}
    </button>
  ),
}));

const thread = ThreadId.make("thread");
/** Idle compaction reads as off, while one thread still compacts by its own older setting. */
const OLDER: ServerSettingsPatch = {
  idleCompaction: "off",
  threadCachePolicies: { [thread]: "compact" },
};
const machine = (
  label: string,
  patch: ServerSettingsPatch = {},
  capabilities: IdleThreadMachineTarget["capabilities"] = {
    machineIdlePolicy: true,
    machineIdlePolicyRemoval: true,
  },
): IdleThreadMachineTarget => ({
  environmentId: EnvironmentId.make(label),
  label,
  settings: applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, patch),
  capabilities,
});
/** A server from before machine policies, with a Claude account that ignores the global mode. */
const withAccount = (idleCompaction: "off" | "onReturn") =>
  machine(
    "Older",
    {
      idleCompaction,
      providerInstances: {
        [ProviderInstanceId.make("claudeAgent")]: {
          driver: ProviderDriverKind.make("claudeAgent"),
          config: { idleCompaction: "beforeCacheExpires" },
        },
      },
    },
    {},
  );

function setup(target: IdleThreadMachineTarget, others: ReadonlyArray<IdleThreadMachineTarget>) {
  const onSave = vi.fn(async (_id: EnvironmentId, _patch: ServerSettingsPatch) => true);
  const host = document.createElement("div");
  const root = createRoot(host);
  const globals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = globals.IS_REACT_ACT_ENVIRONMENT;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  act(() =>
    root.render(<IdleThreadSettings machine={target} others={others} canWrite onSave={onSave} />),
  );
  return {
    host,
    onSave,
    press: (label: string) =>
      act(async () => {
        const buttons = [...host.querySelectorAll("button")];
        const button = buttons.find((entry) => entry.textContent === label);
        if (!button || button.disabled) throw new Error(`Cannot press ${label}`);
        button.click();
      }),
    [Symbol.dispose]() {
      act(() => root.unmount());
      globals.IS_REACT_ACT_ENVIRONMENT = previous;
    },
  };
}

it("saves Never on a machine where only the global setting was off", async () => {
  using screen = setup(machine("Phone", OLDER), []);
  expect(screen.host.querySelector('[aria-checked="true"]')).toBeNull();
  await screen.press("Never");
  expect(screen.onSave.mock.calls).toEqual([["Phone", { machineIdlePolicy: { mode: "off" } }]]);
});

it.each([
  [{ machineIdlePolicy: { mode: "off" } }, { machineIdlePolicy: { mode: "off" } }],
  [{}, { idleCompaction: "onReturn", machineIdlePolicy: null }],
] as const)("copies %j over a machine's older thread settings", async (source, patch) => {
  using screen = setup(machine("Phone", source), [machine("Server", OLDER)]);
  expect(screen.host.textContent).toContain("Different on Server.");
  await screen.press("Use on all machines");
  expect(screen.onSave.mock.calls).toEqual([["Server", patch]]);
});

it("returns a machine from Never without waking its older thread settings", async () => {
  const phone = machine("Phone", { ...OLDER, machineIdlePolicy: { mode: "off" } });
  using screen = setup(phone, []);
  expect(screen.host.querySelector('[aria-checked="true"]')?.textContent).toBe("Never");
  await screen.press("When you return");
  expect(screen.onSave).toHaveBeenCalledTimes(1);
  const saved = applyServerSettingsPatch(phone.settings, screen.onSave.mock.calls[0]![1]);
  expect(saved.threadCachePolicies).toEqual({});
  expect(idleThreadState({ ...phone, settings: saved })).toBe("onReturn");
});

it.each([
  ["off", undefined, "change the Claude account’s own setting", "When you return", "onReturn"],
  [
    "onReturn",
    "When you return",
    "“Never” is unavailable",
    "Before the cache expires (beta)",
    "beforeCacheExpires",
  ],
] as const)(
  "disables Never under global %s while a Claude account ignores it",
  async (global, selected, reason, choice, idleCompaction) => {
    using screen = setup(withAccount(global), []);
    expect(screen.host.querySelector('[aria-checked="true"]')?.textContent).toBe(selected);
    expect(screen.host.textContent).toContain(reason);
    await expect(screen.press("Never")).rejects.toThrow("Cannot press Never");
    await screen.press(choice);
    expect(screen.onSave.mock.calls).toEqual([["Older", { idleCompaction }]]);
  },
);

it("warns about unsupported Orchestrator thresholds and copies only supported settings", async () => {
  const source = machine(
    "Phone",
    {
      machineIdlePolicy: {
        mode: "compact",
        antigravity: { idleMinutes: 45, minContextTokens: 200_000 },
        antigravityOrchestrator: { idleMinutes: 50, minContextTokens: 300_000 },
      },
    },
    { machineIdlePolicy: true, modelAwareIdlePolicy: true },
  );
  using screen = setup(source, [machine("Older", { machineIdlePolicy: { mode: "compact" } })]);
  expect(screen.host.textContent).toContain("Antigravity Orchestrator · Update T3 Code on Older.");
  await screen.press("Use on all machines");
  expect(screen.onSave).toHaveBeenCalledOnce();
  const [environment, patch] = screen.onSave.mock.calls[0]!;
  expect(environment).toBe("Older");
  expect(patch.machineIdlePolicy).toMatchObject({
    mode: "compact",
    antigravity: { idleMinutes: 45, minContextTokens: 200_000 },
  });
  expect(patch.machineIdlePolicy).not.toHaveProperty("antigravityOrchestrator");
});

it("reports a machine that cannot take Never instead of skipping it", async () => {
  using screen = setup(machine("Phone", { machineIdlePolicy: { mode: "off" } }), [
    withAccount("off"),
  ]);
  expect(screen.host.textContent).toContain("Different on Older.");
  await screen.press("Use on all machines");
  expect(screen.host.textContent).toContain("Could not save on Older.");
  expect(screen.onSave).not.toHaveBeenCalled();
});

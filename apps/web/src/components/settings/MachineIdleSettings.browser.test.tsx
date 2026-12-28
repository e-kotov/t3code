import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import {
  DEFAULT_SERVER_SETTINGS,
  type ServerSettings,
  type ServerSettingsPatch,
} from "@t3tools/contracts/settings";
import { applyServerSettingsPatch } from "@t3tools/shared/serverSettings";
import { idleThreadState } from "@t3tools/shared/threadCachePolicy";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import "~/index.css";

import { render } from "../../../test/render";
import { IdleThreadSettings, type IdleThreadMachineTarget } from "./MachineIdleSettings";

const FORK = { machineIdlePolicy: true, machineIdlePolicyRemoval: true };
const settings = (patch: ServerSettingsPatch): ServerSettings =>
  applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, patch);
const machine = (
  label: string,
  patch: ServerSettingsPatch = {},
  capabilities: IdleThreadMachineTarget["capabilities"] = FORK,
): IdleThreadMachineTarget => ({
  environmentId: EnvironmentId.make(label),
  label,
  settings: settings(patch),
  capabilities,
});
const thread = ThreadId.make("thread");
/** Idle compaction reads as off, while one thread still compacts by its own older setting. */
const OLDER: ServerSettingsPatch = {
  idleCompaction: "off",
  threadCachePolicies: { [thread]: "compact" },
};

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

function view(
  target: IdleThreadMachineTarget,
  others: ReadonlyArray<IdleThreadMachineTarget> = [],
  unsaved = false,
) {
  const onSave = vi.fn<(patch: ServerSettingsPatch, onFailed?: () => void) => void>();
  const onSaveElsewhere = vi.fn(async (other: IdleThreadMachineTarget) => other.label !== "Phone");
  const onFailed = vi.fn<(machines: ReadonlyArray<string>) => void>();
  return {
    onSave,
    onSaveElsewhere,
    onFailed,
    element: (
      <section data-testid="idle-settings-capture" className="max-w-xl p-4">
        <IdleThreadSettings
          serverScoped={false}
          canWrite
          machine={target}
          unsaved={unsaved}
          others={others}
          onSave={onSave}
          onSaveElsewhere={onSaveElsewhere}
          onFailed={onFailed}
        />
      </section>
    ),
  };
}

it("offers one choice first and the numbers only when they apply", async () => {
  const { element, onSave } = view(machine("Mac"));
  await using screen = await render(element);
  const mode = screen.getByRole("combobox", { name: "Compact idle threads" });
  await expect.element(mode).toHaveTextContent("When you return");
  await expect.element(screen.getByRole("button", { name: "Advanced" })).not.toBeInTheDocument();
  await mode.click();
  await page.getByRole("option", { name: "Before the cache expires (beta)" }).click();
  expect(onSave).toHaveBeenCalledExactlyOnceWith({ machineIdlePolicy: { mode: "compact" } });
});

it("changes the cutoffs under Advanced and refuses a Claude wait past its cache", async () => {
  const { element, onSave } = view(machine("Mac", { machineIdlePolicy: { mode: "compact" } }), [
    machine("Server"),
  ]);
  await using screen = await render(element);
  await screen.getByRole("button", { name: "Advanced" }).click();
  const cutoff = screen.getByRole("spinbutton", { name: "Claude · Minimum context (k tokens)" });
  await expect.element(cutoff).toHaveValue(200);
  if (import.meta.env.VITE_MACHINE_IDLE_CAPTURE === "1") {
    await page
      .getByTestId("idle-settings-capture")
      .screenshot({ path: "../../../../../.t3/idle-policy-evidence/after.png" });
  }
  await userEvent.clear(cutoff);
  await userEvent.type(cutoff, "150");
  await userEvent.keyboard("{Enter}");
  expect(onSave).toHaveBeenCalledExactlyOnceWith(
    { machineIdlePolicy: { claudeAgent: { minContextTokens: 150_000 } } },
    expect.any(Function),
  );
  const wait = screen.getByRole("spinbutton", { name: "Claude · Idle time (min)" });
  await userEvent.clear(wait);
  await userEvent.type(wait, "70");
  await userEvent.keyboard("{Enter}");
  await expect.element(wait).toHaveValue(55);
  expect(onSave).toHaveBeenCalledTimes(1);
});

it("switches Antigravity Orchestrator from inherited settings to Off", async () => {
  const { element, onSave } = view(
    machine(
      "Mac",
      { machineIdlePolicy: { mode: "compact" } },
      {
        ...FORK,
        modelAwareIdlePolicy: true,
      },
    ),
  );
  await using screen = await render(element);
  await screen.getByRole("button", { name: "Advanced" }).click();
  const mode = screen.getByRole("combobox", { name: "Antigravity Orchestrator" });
  await expect.element(mode).toHaveTextContent("Use default");
  if (import.meta.env.VITE_MACHINE_IDLE_CAPTURE === "1") {
    await page
      .getByTestId("idle-settings-capture")
      .screenshot({ path: "../../../../../.t3/idle-policy-evidence/orchestrator.png" });
  }
  await mode.click();
  await page.getByRole("option", { name: "Off", exact: true }).click();
  expect(onSave).toHaveBeenCalledExactlyOnceWith({
    machineIdlePolicy: { antigravityOrchestrator: "off" },
  });
});

it("restores a rejected Orchestrator number edit and follows the refreshed mode", async () => {
  const capabilities = { ...FORK, modelAwareIdlePolicy: true };
  const custom = view(
    machine(
      "Mac",
      {
        machineIdlePolicy: { mode: "compact", antigravityOrchestrator: {} },
      },
      capabilities,
    ),
  );
  await using screen = await render(custom.element);
  await screen.getByRole("button", { name: "Advanced" }).click();
  const wait = screen.getByRole("spinbutton", {
    name: "Antigravity Orchestrator · Idle time (min)",
  });
  await userEvent.clear(wait);
  await userEvent.type(wait, "42");
  await userEvent.keyboard("{Enter}");
  expect(custom.onSave).toHaveBeenCalledExactlyOnceWith(
    { machineIdlePolicy: { antigravityOrchestrator: { idleMinutes: 42 } } },
    expect.any(Function),
  );
  const [, reject] = custom.onSave.mock.calls[0]!;
  reject!();
  await expect.element(wait).toHaveValue(55);
  const off = view(
    machine(
      "Mac",
      {
        machineIdlePolicy: { mode: "compact", antigravityOrchestrator: "off" },
      },
      capabilities,
    ),
  );
  await screen.rerender(off.element);
  await expect.element(wait).not.toBeInTheDocument();
  await expect
    .element(screen.getByRole("combobox", { name: "Antigravity Orchestrator" }))
    .toHaveTextContent("Off");
  expect(off.onSave).not.toHaveBeenCalled();
});

it.each(["off", { idleMinutes: 45, minContextTokens: 350_000 }] as const)(
  "skips older machines that cannot copy Orchestrator %s",
  async (antigravityOrchestrator) => {
    const source = machine(
      "Current",
      { machineIdlePolicy: { mode: "compact", antigravityOrchestrator } },
      { ...FORK, modelAwareIdlePolicy: true },
    );
    const unknown = { ...machine("Unknown"), capabilities: undefined };
    const { element } = view(source, [machine("Older"), machine("Upstream", {}, {}), unknown]);
    await using screen = await render(element);
    await expect.element(screen.getByText("Different on Older, Upstream, Unknown.")).toBeVisible();
    await expect
      .element(screen.getByText(/Skipped Older, Upstream, Unknown:.*Antigravity Orchestrator/))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Use on all machines" }))
      .toBeDisabled();
  },
);

it("copies the mode and numbers to every machine that differs and names the ones that fail", async () => {
  const mac = machine("Mac", {
    machineIdlePolicy: { mode: "compact", codex: { idleMinutes: 25 } },
  });
  const server = machine("Server");
  const upstream = machine("upstream", {}, {});
  const phone = machine("Phone");
  const same = machine("same", { machineIdlePolicy: mac.settings.machineIdlePolicy! });
  const { element, onSaveElsewhere, onFailed } = view(mac, [server, upstream, phone, same]);
  await using screen = await render(element);
  await expect.element(screen.getByText("Different on Server, upstream, Phone.")).toBeVisible();
  await expect
    .element(
      screen.getByText("On upstream, this only covers Claude and your numbers do not apply."),
    )
    .toBeVisible();
  await screen.getByRole("button", { name: "Use on all machines" }).click();
  await vi.waitFor(() => expect(onFailed).toHaveBeenCalledExactlyOnceWith(["Phone"]));
  const policy = { machineIdlePolicy: mac.settings.machineIdlePolicy };
  expect(onSaveElsewhere.mock.calls).toEqual([
    [server, policy],
    [upstream, { idleCompaction: "beforeCacheExpires" }],
    [phone, policy],
  ]);
});

it("does not copy a change the machine itself has not saved yet", async () => {
  const mac = machine("Mac", { machineIdlePolicy: { mode: "compact" } });
  const { element } = view(mac, [machine("Server")], true);
  await using screen = await render(element);
  await expect.element(screen.getByRole("button", { name: "Use on all machines" })).toBeDisabled();
});

it("saves Never on a machine where only the global setting was off", async () => {
  const { element, onSave } = view(machine("Mac", OLDER));
  await using screen = await render(element);
  const mode = screen.getByRole("combobox", { name: "Compact idle threads" });
  await expect.element(mode).toHaveTextContent("Older settings");
  await mode.click();
  await page.getByRole("option", { name: "Never" }).click();
  expect(onSave).toHaveBeenCalledExactlyOnceWith({ machineIdlePolicy: { mode: "off" } });
});

it.each([
  [{ machineIdlePolicy: { mode: "off" } }, { machineIdlePolicy: { mode: "off" } }],
  [{}, { idleCompaction: "onReturn", machineIdlePolicy: null }],
] as const)("copies %j over a machine's older thread settings", async (source, patch) => {
  const server = machine("Server", OLDER);
  const { element, onSaveElsewhere } = view(machine("Mac", source), [server]);
  await using screen = await render(element);
  await expect.element(screen.getByText("Different on Server.")).toBeVisible();
  await screen.getByRole("button", { name: "Use on all machines" }).click();
  await vi.waitFor(() => expect(onSaveElsewhere.mock.calls).toEqual([[server, patch]]));
});

it("returns a machine from Never without waking its older thread settings", async () => {
  const mac = machine("Mac", { ...OLDER, machineIdlePolicy: { mode: "off" } });
  const { element, onSave } = view(mac);
  await using screen = await render(element);
  const mode = screen.getByRole("combobox", { name: "Compact idle threads" });
  await expect.element(mode).toHaveTextContent("Never");
  await mode.click();
  await page.getByRole("option", { name: "When you return" }).click();
  expect(onSave).toHaveBeenCalledTimes(1);
  const saved = applyServerSettingsPatch(mac.settings, onSave.mock.calls[0]![0]);
  expect(saved.threadCachePolicies).toEqual({});
  expect(idleThreadState({ ...mac, settings: saved })).toBe("onReturn");
});

it.each([
  [
    "off",
    "Older settings",
    /change the Claude account’s own setting/,
    "When you return",
    "onReturn",
  ],
  [
    "onReturn",
    "When you return",
    /Each Claude provider can override this/,
    "Before the cache expires (beta)",
    "beforeCacheExpires",
  ],
] as const)(
  "disables Never under global %s while a Claude account ignores it",
  async (global, shown, reason, choice, idleCompaction) => {
    const { element, onSave } = view(withAccount(global));
    await using screen = await render(element);
    const mode = screen.getByRole("combobox", { name: "Compact idle threads" });
    await expect.element(mode).toHaveTextContent(shown);
    await expect.element(screen.getByText(reason)).toBeVisible();
    await mode.click();
    await expect
      .element(page.getByRole("option", { name: "Never" }))
      .toHaveAttribute("data-disabled");
    await page.getByRole("option", { name: choice }).click();
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ idleCompaction });
  },
);

it("reports a machine that cannot take Never instead of skipping it", async () => {
  const mac = machine("Mac", { machineIdlePolicy: { mode: "off" } });
  const { element, onSaveElsewhere, onFailed } = view(mac, [withAccount("off")]);
  await using screen = await render(element);
  await expect.element(screen.getByText("Different on Older.")).toBeVisible();
  await screen.getByRole("button", { name: "Use on all machines" }).click();
  await vi.waitFor(() => expect(onFailed).toHaveBeenCalledExactlyOnceWith(["Older"]));
  expect(onSaveElsewhere).not.toHaveBeenCalled();
});

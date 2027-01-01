import { RegistryContext } from "@effect/atom-react";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it, vi } from "vite-plus/test";

import { act, render } from "../../../test/render";
import { useLegacyProviderFieldAllowed } from "./forkMachineIdleProviderFields";

const state = vi.hoisted(() => ({ settingsValueAtom: vi.fn() }));

vi.mock("../../state/server", () => ({
  serverEnvironment: { settingsValueAtom: state.settingsValueAtom },
}));

type Settings = { machineIdlePolicy?: { mode: "off" | "compact" } };

function AllowedFields(props: {
  readonly environmentId?: EnvironmentId | undefined;
  readonly driverKind?: string | undefined;
}) {
  const allowed = useLegacyProviderFieldAllowed(props.environmentId, props.driverKind);
  return <div>{["idleCompaction", "command", "apiKey"].filter(allowed).join(",")}</div>;
}

it("hides only the legacy Claude idle field, based on the selected machine's settings", async () => {
  const first = EnvironmentId.make("idle-policy-first");
  const second = EnvironmentId.make("idle-policy-second");
  const firstSettings = Atom.make<Settings | undefined>(undefined);
  const secondSettings = Atom.make<Settings | undefined>({
    machineIdlePolicy: { mode: "compact" },
  });
  state.settingsValueAtom.mockImplementation((id: EnvironmentId) =>
    id === first ? firstSettings : secondSettings,
  );
  const registry = AtomRegistry.make();
  using _registry = { [Symbol.dispose]: () => registry.dispose() };
  const ui = (environmentId: EnvironmentId | undefined, driverKind: string | undefined) => (
    <RegistryContext.Provider value={registry}>
      <AllowedFields environmentId={environmentId} driverKind={driverKind} />
    </RegistryContext.Provider>
  );

  await using screen = await render(ui(first, "claudeAgent"), { router: false });
  await expect
    .element(screen.getByText("idleCompaction,command,apiKey", { exact: true }))
    .toBeVisible();

  await act(() => registry.set(firstSettings, { machineIdlePolicy: { mode: "off" } }));
  await expect.element(screen.getByText("command,apiKey", { exact: true })).toBeVisible();
  await act(() => registry.set(firstSettings, { machineIdlePolicy: { mode: "compact" } }));
  await expect.element(screen.getByText("command,apiKey", { exact: true })).toBeVisible();

  await screen.rerender(ui(second, "codex"));
  await expect
    .element(screen.getByText("idleCompaction,command,apiKey", { exact: true }))
    .toBeVisible();
  await screen.rerender(ui(second, "claudeAgent"));
  await expect.element(screen.getByText("command,apiKey", { exact: true })).toBeVisible();
  await screen.rerender(ui(second, undefined));
  await expect
    .element(screen.getByText("idleCompaction,command,apiKey", { exact: true }))
    .toBeVisible();
  await screen.rerender(ui(undefined, "claudeAgent"));
  await expect
    .element(screen.getByText("idleCompaction,command,apiKey", { exact: true }))
    .toBeVisible();
  await screen.rerender(ui(first, "claudeAgent"));
  await act(() => registry.set(firstSettings, {}));
  await expect
    .element(screen.getByText("idleCompaction,command,apiKey", { exact: true }))
    .toBeVisible();
});

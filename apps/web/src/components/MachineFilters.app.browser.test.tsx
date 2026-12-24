import { createMemoryHistory } from "@tanstack/react-router";
import {
  BearerConnectionTarget,
  type EnvironmentPresentation,
  type EnvironmentConnectionPhase,
} from "@t3tools/client-runtime/connection";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { DEFAULT_CLIENT_SETTINGS, DEFAULT_SERVER_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import * as Option from "effect/Option";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import { useUiStateStore } from "~/uiStateStore";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../test/fakeEnvironment";
import { act, render } from "../../test/render";
import { openCommandPalette } from "../commandPaletteBus";
import "../index.css";

const machines = vi.hoisted(() => ({
  primaryOffline: false,
  presentations: [] as EnvironmentPresentation[],
}));
vi.mock("../../../../packages/client-runtime/src/connection/driver.ts", async (importOriginal) => {
  const [actual, { fakeDriver }, Layer] = await Promise.all([
    importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
    import("../../test/fakeEnvironment"),
    import("effect/Layer"),
  ]);
  return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
});
vi.mock(import("~/state/environments"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    useEnvironmentIdentities: () => [
      ...actual.useEnvironmentIdentities(),
      ...machines.presentations.map((p) => ({
        environmentId: p.entry.target.environmentId,
        label: p.entry.target.label,
      })),
    ],
    useEnvironments: () => {
      const state = actual.useEnvironments();
      return {
        ...state,
        environments: [
          ...state.environments.map((environment) =>
            machines.primaryOffline
              ? {
                  ...environment,
                  connection: { ...environment.connection, phase: "offline" as const },
                }
              : environment,
          ),
          ...machines.presentations.map((p) => ({
            ...p,
            environmentId: p.entry.target.environmentId,
            label: p.entry.target.label,
            displayUrl: null,
            relayManaged: false,
            pinned: p.entry.pinned === true,
          })),
        ],
      };
    },
  };
});
vi.mock(import("~/state/presentation"), async (original) => {
  const actual = await original();
  return {
    ...actual,
    useEnvironmentPresentation: (id: EnvironmentId | null) => {
      const state = actual.useEnvironmentPresentation(id);
      return {
        ...state,
        presentation:
          machines.presentations.find((p) => p.entry.target.environmentId === id) ??
          state.presentation,
      };
    },
  };
});

const GWDG = EnvironmentId.make("filter-gwdg");
const HUB = EnvironmentId.make("filter-hub");
function machine(
  id: EnvironmentId,
  label: string,
  phase: EnvironmentConnectionPhase,
): EnvironmentPresentation {
  return {
    entry: {
      target: new BearerConnectionTarget({ environmentId: id, label, connectionId: id }),
      enabled: true,
      profile: Option.none(),
    },
    refusedRouteIds: [],
    connection: { phase, error: null, traceId: null },
    serverConfig: {
      newProjectsRoot: "/workspace",
      environment: { platform: { machine: "server" }, capabilities: {} },
      settings: DEFAULT_SERVER_SETTINGS,
      slurmJobStatus: {
        jobId: "16627419",
        state: "running",
        remainingSeconds: 5400,
        observedAt: 0,
        serverNow: 0,
      },
    } as EnvironmentPresentation["serverConfig"],
  };
}

async function mount(machineScope: EnvironmentId | null = null) {
  const stack = new AsyncDisposableStack();
  try {
    machines.primaryOffline = false;
    const thread = threadWithHistory("machine-filters", 1);
    stack.use(installFakeEnvironment([thread]));
    machines.presentations = [
      machine(GWDG, "GWDG", "reconnecting"),
      machine(HUB, "hub", "connected"),
    ];
    useUiStateStore.setState({
      sidebarEnvironmentScopeId: machineScope,
      sidebarProjectScopeKeys: [],
    });
    __setClientSettingsForTests({
      ...DEFAULT_CLIENT_SETTINGS,
      onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
    });
    await page.viewport(1280, 800);
    const router = getRouter(
      createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
    );
    await router.load();
    const app = stack.use(
      await render(<AppRoot router={router} />, {
        // AppRoot owns the production router.
        router: false,
      }),
    );
    await expect.element(page.getByTestId("composer-editor")).toBeVisible();
    return Object.assign(stack.move(), { app });
  } catch (error) {
    await stack.disposeAsync();
    throw error;
  }
}

async function openAddProjectFromSidebar(app: Awaited<ReturnType<typeof mount>>["app"]) {
  // Capture can run against main from before Add project moved into the scope picker.
  // The actual behavior tests below always use the new entry point.
  if (import.meta.env.VITE_MACHINE_FILTER_CAPTURE === "before") {
    const baselineButton = app.getByRole("button", { name: "Add project", exact: true });
    if (baselineButton.query() !== null) {
      await userEvent.click(baselineButton);
      return;
    }
  }
  await userEvent.click(
    app.getByRole("combobox", { name: /^Filter threads by project or machine/ }),
  );
  await userEvent.click(page.getByRole("option", { name: "Add project", exact: true }));
}

it("toggles machine filters with Shift-click and Shift+Enter without closing the picker", async () => {
  await using screen = await mount();
  await userEvent.click(
    screen.app.getByRole("combobox", { name: /^Filter threads by project or machine/ }),
  );
  const gwdg = page.getByRole("option", { name: /GWDG/ });
  const hub = page.getByRole("option", { name: /hub/ });
  const capture = import.meta.env.VITE_MACHINE_FILTER_CAPTURE;
  if (capture === "before") {
    await page
      .getByRole("listbox")
      .screenshot({ path: "../../../../.t3/machine-filter-evidence/before-filter.png" });
    return;
  }
  await expect.element(gwdg.getByRole("button", { name: "GWDG is reconnecting" })).toBeVisible();
  expect(gwdg.element().querySelector(".motion-safe\\:animate-status-ping")).not.toBeNull();
  await userEvent.click(gwdg, { modifiers: ["Shift"] });
  await userEvent.click(hub, { modifiers: ["Shift"] });
  await expect.element(page.getByTestId("sidebar-filter-active")).toBeVisible();
  await expect.element(gwdg).toHaveAttribute("aria-selected", "true");
  await expect.element(hub).toHaveAttribute("aria-selected", "true");
  expect(useUiStateStore.getState().sidebarEnvironmentScopeId).toEqual([GWDG, HUB]);
  if (capture)
    await page
      .getByRole("listbox")
      .screenshot({ path: "../../../../.t3/machine-filter-evidence/after-filter.png" });
  const search = page.getByRole("combobox", { name: "Search projects or machines" });
  await search.fill("GWDG");
  await userEvent.keyboard("{ArrowDown}{Shift>}{Enter}{/Shift}");
  await expect.element(gwdg).toHaveAttribute("aria-selected", "false");
  expect(useUiStateStore.getState().sidebarEnvironmentScopeId).toBe(HUB);
  await search.fill("");
  await userEvent.click(page.getByRole("option", { name: /All machines/ }));
  await expect.element(page.getByTestId("sidebar-filter-active")).not.toBeInTheDocument();
  expect(useUiStateStore.getState().sidebarEnvironmentScopeId).toBeNull();
  await expect.element(page.getByRole("listbox")).not.toBeInTheDocument();
});

it.skipIf(import.meta.env.VITE_MACHINE_FILTER_CAPTURE === "before")(
  "adds an opened thread's machine to the filter instead of clearing it",
  async () => {
    await using _screen = await mount(HUB);
    await expect.element(page.getByTestId("sidebar-row-card").first()).toBeVisible();
    const { sidebarEnvironmentScopeId, sidebarProjectScopeKeys } = useUiStateStore.getState();
    expect(sidebarEnvironmentScopeId).toEqual([HUB, ENVIRONMENT_ID]);
    // Only the machine filter hid the thread, so no project filter appears.
    expect(sidebarProjectScopeKeys).toEqual([]);
  },
);

it("shows reconnecting machines and Slurm time remaining when adding a project", async () => {
  await using screen = await mount();
  await openAddProjectFromSidebar(screen.app);
  const gwdg = page.getByRole("option", { name: /GWDG/ });
  const capture = import.meta.env.VITE_MACHINE_FILTER_CAPTURE;
  if (capture === "before") {
    await page
      .getByRole("dialog")
      .screenshot({ path: "../../../../.t3/machine-filter-evidence/before-project-picker.png" });
    return;
  }
  await expect.element(gwdg).not.toBeInTheDocument();
  await expect
    .element(page.getByRole("dialog").getByRole("button", { name: "GWDG is reconnecting" }))
    .toBeVisible();
  await expect.element(page.getByRole("option", { name: /hub/ }).getByText("1h30m")).toBeVisible();
  if (capture)
    await page
      .getByRole("dialog")
      .screenshot({ path: "../../../../.t3/machine-filter-evidence/after-project-picker.png" });
});

it.skipIf(import.meta.env.VITE_MACHINE_FILTER_CAPTURE === "before")(
  "starts a new project on a connected machine when the primary is offline",
  async () => {
    await using _screen = await mount();
    machines.primaryOffline = true;
    await act(() => openCommandPalette());
    await page
      .getByRole("dialog", { name: "Command palette" })
      .getByRole("combobox")
      .fill("New project");
    await page.getByRole("option", { name: "New project", exact: true }).click();
    await expect.element(page.getByPlaceholder("Project name")).toBeVisible();
    await expect
      .element(page.getByText("Goes in /workspace on hub", { exact: true }))
      .toBeVisible();
    await expect.element(page.getByRole("option", { name: /GWDG/ })).not.toBeInTheDocument();
  },
);

it.skipIf(import.meta.env.VITE_MACHINE_FILTER_CAPTURE === "before")(
  "keeps connection recovery alongside machine status when every destination is unavailable",
  async () => {
    await using screen = await mount();
    machines.primaryOffline = true;
    machines.presentations = machines.presentations.map((presentation) => ({
      ...presentation,
      connection: { ...presentation.connection, phase: "reconnecting" },
    }));
    await openAddProjectFromSidebar(screen.app);
    await expect
      .element(page.getByRole("option", { name: /Connect an environment/ }))
      .toBeVisible();
    await expect
      .element(page.getByRole("dialog").getByRole("button", { name: "GWDG is reconnecting" }))
      .toBeVisible();
    await expect.element(page.getByRole("option", { name: /GWDG/ })).not.toBeInTheDocument();
  },
);

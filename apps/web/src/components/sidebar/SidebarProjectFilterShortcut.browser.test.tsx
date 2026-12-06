import { createMemoryHistory } from "@tanstack/react-router";
import { ProjectId } from "@t3tools/contracts";
import { DEFAULT_CLIENT_SETTINGS } from "@t3tools/contracts/settings";
import type * as Context from "effect/Context";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { AppRoot } from "~/AppRoot";
// The thread route loads ChatView lazily; its first transform would eat the test's timeout.
import "~/components/ChatView";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import { useUiStateStore } from "~/uiStateStore";
import {
  ENVIRONMENT_ID,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { act, render } from "../../../test/render";

// The socket is the only fake layer; the server sends the default keybindings.
vi.mock(
  "../../../../../packages/client-runtime/src/connection/driver.ts",
  async (importOriginal) => {
    const [actual, { fakeDriver }, Layer] = await Promise.all([
      importOriginal<{ readonly ConnectionDriver: Context.Key<unknown, FakeDriver> }>(),
      import("../../../test/fakeEnvironment"),
      import("effect/Layer"),
    ]);
    return { ...actual, layer: Layer.succeed(actual.ConnectionDriver, fakeDriver) };
  },
);
vi.mock(import("~/rpc/requestLatencyState"), async (original) => ({
  ...(await original()),
  trackRpcRequestSent: () => {},
}));
vi.mock(import("~/lib/t3ProjectFileDefaults"), async (original) => ({
  ...(await original()),
  readT3ProjectFile: async () => null,
}));

it("toggles the sidebar filter to the open thread's project with the default chord", async () => {
  const thread = threadWithHistory("filter-shortcut", 1);
  using _environment = installFakeEnvironment([thread], {
    extraProjects: [{ id: ProjectId.make("project-other"), title: "other" }],
  });
  using _platform = vi.spyOn(navigator, "platform", "get").mockReturnValue("MacIntel");
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await act(() => useUiStateStore.getState().setSidebarProjectScopeKeys([]));
  await page.viewport(1400, 900);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
  );
  await router.load();
  await using _app = await render(<AppRoot router={router} />, {
    // AppRoot brings its own router.
    router: false,
  });
  await expect.element(page.getByText(`Thread ${thread.id}`).first()).toBeVisible();

  const scope = () => useUiStateStore.getState().sidebarProjectScopeKeys;
  const events: KeyboardEvent[] = [];
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.code === "KeyF") events.push(event);
  };
  window.addEventListener("keydown", onKeyDown);
  using _listener = { [Symbol.dispose]: () => window.removeEventListener("keydown", onKeyDown) };
  const press = () => userEvent.keyboard("{Meta>}{Alt>}f{/Alt}{/Meta}");

  await userEvent.click(page.getByTestId("composer-editor"));
  await press();
  await vi.waitFor(() => expect(scope()).toHaveLength(1));
  expect(events.at(-1)?.defaultPrevented).toBe(true);
  await expect.element(page.getByText(`Thread ${thread.id}`).first()).toBeVisible();

  await press();
  await vi.waitFor(() => expect(scope()).toEqual([]));

  // On macOS the chord never reaches the shell, so it also works from a focused terminal.
  const terminal = document.createElement("input");
  terminal.setAttribute("data-terminal-owner", "drawer");
  document.body.append(terminal);
  using _terminal = { [Symbol.dispose]: () => terminal.remove() };
  terminal.focus();
  await press();
  await vi.waitFor(() => expect(scope()).toHaveLength(1));
  expect(events.at(-1)?.defaultPrevented).toBe(true);
});

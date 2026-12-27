import { createMemoryHistory } from "@tanstack/react-router";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import {
  DEFAULT_CLIENT_SETTINGS,
  DEFAULT_SERVER_SETTINGS,
  type ServerSettingsPatch,
} from "@t3tools/contracts/settings";
import { applyServerSettingsPatch } from "@t3tools/shared/serverSettings";
import type * as Context from "effect/Context";
import * as Effect from "effect/Effect";
import { expect, it, vi } from "vite-plus/test";
import { commands, page, userEvent } from "vite-plus/test/browser";
import { AppRoot } from "~/AppRoot";
import "~/components/ChatView";
import { DraftId, useComposerDraftStore } from "~/composerDraftStore";
import { __setClientSettingsForTests } from "~/hooks/useSettings";
import { getRouter } from "~/router";
import {
  CLAUDE_PROVIDER,
  CODEX_PROVIDER,
  ENVIRONMENT_ID,
  PROJECT_ID,
  answerRpc,
  installFakeEnvironment,
  threadWithHistory,
  type FakeDriver,
} from "../../../test/fakeEnvironment";
import { openApp } from "../../../test/openApp";
import { render } from "../../../test/render";
import "../../index.css";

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

it("shows the active environment without a model chip in the complete client", async () => {
  const thread = threadWithHistory("header-context-app", 1);
  using _environment = installFakeEnvironment([thread]);
  __setClientSettingsForTests({
    ...DEFAULT_CLIENT_SETTINGS,
    onboardingCompletedAt: "2026-01-01T00:00:00.000Z",
  });
  await page.viewport(1280, 800);
  const router = getRouter(
    createMemoryHistory({ initialEntries: [`/${ENVIRONMENT_ID}/${thread.id}`] }),
  );
  await router.load();
  await using app = await render(<AppRoot router={router} />, {
    // AppRoot owns the router, as it does in main.tsx.
    router: false,
  });
  await expect.element(page.getByTestId("composer-editor")).toBeVisible();
  await expect.element(page.getByText(`Answer 0 for ${thread.id}.`)).toBeVisible();
  await document.fonts.ready;
  app.container.dataset.testid = "header-context-app-root";
  const captureRoot = page.getByTestId("header-context-app-root");
  if (import.meta.env.VITE_HEADER_CONTEXT_CAPTURE === "before") {
    await captureRoot.screenshot({ path: "../../../../../.t3/header-evidence/before-client.png" });
    return;
  }
  const header = app.container.querySelector("[data-chat-header]");
  expect(header?.querySelector("[data-header-machine]")).not.toBeNull();
  expect(header?.querySelector("[data-header-model]")).toBeNull();
  if (import.meta.env.VITE_HEADER_CONTEXT_CAPTURE) {
    await captureRoot.screenshot({ path: "../../../../../.t3/header-evidence/after-client.png" });
  }
});

const MODIFIER = navigator.platform.startsWith("Mac") ? "Meta" : "Control";

/** The composer's model picker on Favorites, with the modifier that shows its drag handles held. */
async function openFavorites(name: string, codexModels: ReadonlyArray<string>) {
  const stack = new AsyncDisposableStack();
  const models = codexModels.map((model) => ({
    slug: model,
    name: model,
    isCustom: false,
    capabilities: null,
  }));
  const favorites = [
    ...codexModels.map((model) => ({ provider: "codex", model })),
    { provider: "claudeAgent", model: "claude-opus-4-6" },
  ];
  stack.use(
    installFakeEnvironment([], {
      providers: [{ ...CODEX_PROVIDER, models }, CLAUDE_PROVIDER],
      settings: { favorites },
    }),
  );
  const patches: ServerSettingsPatch[] = [];
  stack.use(
    answerRpc(
      WS_METHODS.serverUpdateSettings,
      ({ patch }: { readonly patch: ServerSettingsPatch }) => {
        patches.push(patch);
        return Effect.succeed(applyServerSettingsPatch(DEFAULT_SERVER_SETTINGS, patch));
      },
    ),
  );
  const draftId = DraftId.make(`draft-${name}`);
  useComposerDraftStore
    .getState()
    .setProjectDraftThreadId(scopeProjectRef(ENVIRONMENT_ID, PROJECT_ID), draftId);
  await page.viewport(1280, 800);
  const app = stack.use(await openApp(`/draft/${draftId}`));
  const trigger = await vi.waitFor(() => {
    const button = app.container.querySelector<HTMLElement>("[data-chat-provider-model-picker]");
    if (button === null) throw new Error("The composer has no model picker yet");
    return button;
  });
  await userEvent.click(trigger);
  await page.getByRole("button", { name: "Favorites" }).click();

  const options = page.getByRole("option");
  await vi.waitFor(() => expect(options.elements().length).toBeGreaterThan(2));
  const handles = page.getByRole("button", { name: "Drag to reorder" });
  expect(handles.elements()).toHaveLength(0);
  await userEvent.keyboard(`{${MODIFIER}>}`);
  await vi.waitFor(() => expect(handles.elements().length).toBeGreaterThan(2));
  stack.defer(() => userEvent.keyboard(`{/${MODIFIER}}`));

  const disposable = stack.move();
  return {
    patches,
    trigger,
    handleOf: (model: string) =>
      page
        .getByRole("option", { name: new RegExp(`^${model}`) })
        .getByRole("button", { name: "Drag to reorder" }),
    /** Top to bottom: a virtualized list doesn't keep its rows in DOM order. */
    order: () =>
      options
        .elements()
        .toSorted((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
        .map((option) => option.textContent.split(",")[0]?.trim()),
    /** During a drag, visual displacement can precede the actual layout order. */
    layoutOrder: () => {
      const layoutTop = (option: Element) => {
        const surface = option.closest('[data-slot="combobox-item"]') ?? option;
        const y = Number.parseFloat(getComputedStyle(surface).translate.split(" ")[1] ?? "0") || 0;
        return surface.getBoundingClientRect().top - y;
      };
      return options
        .elements()
        .toSorted((a, b) => layoutTop(a) - layoutTop(b))
        .map((option) => option.textContent.split(",")[0]?.trim());
    },
    [Symbol.asyncDispose]: () => disposable.disposeAsync(),
  };
}

it("drags a favorite above another provider's in the model picker", async () => {
  await using picker = await openFavorites("reorder-favorites", ["alpha", "beta"]);
  expect(picker.order()).toEqual(["alpha", "beta", "Claude Opus 4.6"]);
  const chosen = picker.trigger.textContent;

  await userEvent.dragAndDrop(picker.handleOf("Claude Opus 4.6"), picker.handleOf("alpha"));

  await vi.waitFor(() => expect(picker.order()).toEqual(["Claude Opus 4.6", "alpha", "beta"]));
  await vi.waitFor(() =>
    expect(picker.patches).toEqual([
      {
        setProviderModelOrder: {
          provider: "fork-favorites-order",
          modelOrder: ["claudeAgent:claude-opus-4-6", "codex:alpha", "codex:beta"],
        },
      },
    ]),
  );
  // The release ends the drag. It doesn't pick the model under the pointer.
  expect(picker.trigger.textContent).toBe(chosen);
  await expect.element(page.getByPlaceholder("Search models...")).toBeVisible();
});

it("drops a drag when a shortcut switches the provider tab, and saves nothing", async () => {
  await using picker = await openFavorites("reorder-switch", ["alpha", "beta", "gamma"]);
  const chosen = picker.trigger.textContent;

  await userEvent.hover(picker.handleOf("gamma"));
  await commands.pointerDown();
  try {
    await userEvent.hover(picker.handleOf("alpha"));
    await vi.waitFor(() =>
      expect(picker.order()).toEqual(["gamma", "alpha", "beta", "Claude Opus 4.6"]),
    );
    await userEvent.keyboard("{Shift>}{ArrowDown}{/Shift}");
    await vi.waitFor(() => expect(picker.order()).toEqual(["alpha", "beta", "gamma"]));
  } finally {
    await commands.pointerUp();
  }

  // The picker is still open, and the next drag is the only one saved, to the tab it happened in.
  await userEvent.dragAndDrop(picker.handleOf("beta"), picker.handleOf("alpha"));
  await vi.waitFor(() =>
    expect(picker.patches).toEqual([
      { setProviderModelOrder: { provider: "codex", modelOrder: ["beta", "alpha", "gamma"] } },
    ]),
  );
  expect(picker.trigger.textContent).toBe(chosen);
});

it.each([
  { ending: "dropped", keys: "" },
  { ending: "cancelled with Escape", keys: "{Escape}" },
])("doesn't pick a model when its drag is $ending over its own row", async ({ ending, keys }) => {
  await using picker = await openFavorites(`reorder-own-row-${ending.length}`, ["alpha", "beta"]);
  const chosen = picker.trigger.textContent;

  await userEvent.hover(picker.handleOf("beta"));
  const row = picker
    .handleOf("beta")
    .element()
    .closest<HTMLElement>('[data-slot="combobox-item"]')!;
  const originalTop = row.getBoundingClientRect().top;
  await commands.pointerDown();
  try {
    // Off the handle and far enough to drag, but not to trade places.
    await userEvent.hover(page.getByRole("option", { name: /^beta/ }), {
      position: { x: 40, y: 4 },
    });
    await vi.waitFor(() => {
      expect(document.querySelector("[data-reordering]")).not.toBeNull();
      expect(row.hasAttribute("data-model-reorder-lifted")).toBe(true);
      expect(Math.abs(row.getBoundingClientRect().top - originalTop)).toBeGreaterThan(3);
      expect(getComputedStyle(row).boxShadow).not.toBe("none");
    });
    if (keys) await userEvent.keyboard(keys);
  } finally {
    await commands.pointerUp();
  }

  await vi.waitFor(() => {
    expect(document.querySelector("[data-reordering]")).toBeNull();
    expect(document.querySelector("[data-model-reorder-lifted]")).toBeNull();
    expect(document.querySelector("[data-model-reorder-layer]")).toBeNull();
  });
  await userEvent.dragAndDrop(picker.handleOf("beta"), picker.handleOf("alpha"));
  await vi.waitFor(() => expect(picker.order()).toEqual(["beta", "alpha", "Claude Opus 4.6"]));
  expect(picker.trigger.textContent).toBe(chosen);
});

it("scrolls a long list of favorites while one is dragged past its edge", async () => {
  const models = Array.from(
    { length: 24 },
    (_, index) => `model-${String(index).padStart(2, "0")}`,
  );
  await using picker = await openFavorites("reorder-long", models);
  const handle = picker.handleOf("model-00").element();
  const { left, top } = handle.getBoundingClientRect();
  const point = (type: string, target: EventTarget, clientY: number) =>
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, clientX: left, clientY }),
    );

  point("pointerdown", handle, top);
  try {
    point("pointermove", window, window.innerHeight);
    // Autoscroll advances per animation frame, so a busy runner can take several seconds.
    await vi.waitFor(
      () =>
        expect(picker.layoutOrder().slice(-3)).toEqual(["model-23", "Claude Opus 4.6", "model-00"]),
      { timeout: 5_000 },
    );
  } catch (error) {
    point("pointercancel", window, window.innerHeight);
    throw error;
  }
  point("pointerup", window, window.innerHeight);

  await vi.waitFor(() =>
    expect(picker.patches.map((patch) => patch.setProviderModelOrder?.modelOrder)).toEqual([
      [
        ...models.slice(1).map((model) => `codex:${model}`),
        "claudeAgent:claude-opus-4-6",
        "codex:model-00",
      ],
    ]),
  );
  await vi.waitFor(() => {
    expect(document.querySelector("[data-model-reorder-lifted]")).toBeNull();
    expect(picker.order().slice(-3)).toEqual(["model-23", "Claude Opus 4.6", "model-00"]);
  });
});

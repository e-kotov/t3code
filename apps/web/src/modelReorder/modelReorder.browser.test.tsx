import {
  defaultInstanceIdForDriver,
  ProviderDriverKind,
  ProviderInstanceId,
} from "@t3tools/contracts/providerInstance";
import type { ServerSettingsPatch } from "@t3tools/contracts/settings";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { type ComponentProps, useState } from "react";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import "~/index.css";

import { render } from "../../test/render";
import { ProviderModelPicker } from "../components/chat/ProviderModelPicker";
import { ProviderModelsSection } from "../components/settings/ProviderModelsSection";
import { deriveProviderInstanceEntries } from "../providerInstances";

const codex = ProviderInstanceId.make("codex");
const claude = ProviderInstanceId.make("claudeAgent");
const MODIFIER = navigator.platform.startsWith("Mac") ? "Meta" : "Control";

const saved = vi.hoisted(() => ({
  favorites: [] as Array<{ provider: string; model: string }>,
  save: vi.fn(),
}));

vi.mock("../components/chat/GlobalVoiceInputIndicator", () => ({
  GlobalVoiceInputIndicator: () => null,
}));
vi.mock(import("../hooks/useSettings"), async (original) => ({
  ...(await original()),
  useEnvironmentModelPreferences: (() => ({
    favorites: saved.favorites,
    providerModelPreferences: {},
  })) as never,
  useUpdateEnvironmentModelPreferences: (() => saved.save) as never,
}));
vi.mock(import("../state/session"), async (original) => ({
  ...(await original()),
  useEnvironmentScope: () => true,
}));

function setup() {
  saved.favorites = [
    { provider: codex, model: "astra" },
    { provider: codex, model: "sol" },
    { provider: claude, model: "opus" },
  ];
  saved.save.mockReset();
  saved.save.mockResolvedValue(AsyncResult.success(undefined));
}

/** Names from top to bottom, since a virtualized list doesn't keep DOM order. */
const byPosition = (elements: ReadonlyArray<Element>) =>
  elements
    .toSorted((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
    .map((element) => element.textContent?.split(",")[0]);

const pickerOrder = () => byPosition(page.getByRole("option").elements());

const twoProviders = new Map([
  [
    codex,
    [
      { slug: "astra", name: "Astra" },
      { slug: "sol", name: "Sol" },
    ],
  ],
  [claude, [{ slug: "opus", name: "Opus" }]],
]);

function Picker({ options = twoProviders }: { options?: typeof twoProviders }) {
  const [model, setModel] = useState("sol");
  return (
    <>
      <output aria-label="Selected model">{model}</output>
      <ProviderModelPicker
        environmentId={null}
        activeInstanceId={codex}
        model={model}
        lockedProvider={null}
        instanceEntries={deriveProviderInstanceEntries(
          [codex, claude].map((instanceId) => ({
            instanceId,
            driver: ProviderDriverKind.make(instanceId),
            enabled: true,
            installed: true,
            version: null,
            status: "ready" as const,
            auth: { status: "authenticated" as const },
            checkedAt: "2026-01-01T00:00:00.000Z",
            models: [],
            slashCommands: [],
            skills: [],
          })),
        )}
        keybindings={[]}
        modelOptionsByInstance={options}
        triggerAriaLabel="Choose model"
        onInstanceModelChange={(_, selected) => setModel(selected)}
      />
    </>
  );
}

it("drags a favorite above another provider's while the modifier is held", async () => {
  setup();
  await using screen = await render(<Picker />);
  await page.getByRole("button", { name: "Choose model" }).click();
  await vi.waitFor(() => expect(pickerOrder()).toEqual(["Astra", "Sol", "Opus"]));
  const handles = page.getByRole("button", { name: "Drag to reorder" });
  expect(handles.elements()).toHaveLength(0);

  await userEvent.keyboard(`{${MODIFIER}>}`);
  await vi.waitFor(() => expect(handles.elements()).toHaveLength(3));
  const handleOf = (name: RegExp) =>
    page.getByRole("option", { name }).getByRole("button", { name: "Drag to reorder" });
  await userEvent.dragAndDrop(handleOf(/^Opus/), handleOf(/^Astra/));
  await userEvent.keyboard(`{/${MODIFIER}}`);

  await vi.waitFor(() => expect(pickerOrder()).toEqual(["Opus", "Astra", "Sol"]));
  await vi.waitFor(() => expect(handles.elements()).toHaveLength(0));
  expect(saved.save.mock.calls).toEqual([
    [
      {
        setProviderModelOrder: {
          provider: "fork-favorites-order",
          modelOrder: ["claudeAgent:opus", "codex:astra", "codex:sol"],
        },
      } satisfies ServerSettingsPatch,
    ],
  ]);
  // The release is the end of a drag, not a click on the row under it.
  await expect
    .element(screen.getByRole("status", { name: "Selected model" }))
    .toHaveTextContent("sol");
  await expect.element(page.getByPlaceholder("Search models...")).toBeVisible();
});

it("keeps a dragged favorite under the pointer while a long list scrolls", async () => {
  setup();
  const slugs = Array.from({ length: 18 }, (_, index) => `m${index}`);
  saved.favorites = slugs.map((model) => ({ provider: codex, model }));
  const options = new Map([[codex, slugs.map((slug) => ({ slug, name: slug }))]]);
  await using _screen = await render(<Picker options={options} />);
  await page.getByRole("button", { name: "Choose model" }).click();
  await userEvent.keyboard(`{${MODIFIER}>}`);
  const handles = page.getByRole("button", { name: "Drag to reorder" });
  await vi.waitFor(() => expect(handles.elements().length).toBeGreaterThan(5));

  const point = (type: string, target: EventTarget, clientX: number, clientY: number) =>
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, clientX, clientY }),
    );
  const first = page.getByRole("option", { name: /^m0,/ }).getByRole("button", {
    name: "Drag to reorder",
  });
  const { left, top } = first.element().getBoundingClientRect();
  point("pointerdown", first.element(), left, top);
  point("pointermove", window, left, window.innerHeight);
  await vi.waitFor(() => expect(pickerOrder().at(-1)).toBe("m0"));
  await vi.waitFor(() => expect(pickerOrder().at(-2)).toBe("m17"));
  point("pointerup", window, left, window.innerHeight);
  await userEvent.keyboard(`{/${MODIFIER}}`);

  expect(saved.save).toHaveBeenCalledExactlyOnceWith({
    setProviderModelOrder: {
      provider: "fork-favorites-order",
      modelOrder: [...slugs.slice(1), "m0"].map((slug) => `codex:${slug}`),
    },
  });
});

const models = [
  "Astra",
  "Astra Mini",
  "Sol",
  "Sol Mini",
  "Terra",
  "Luna",
  "Opus",
  "Haiku",
  "Fable",
];

function settings(props: Partial<ComponentProps<typeof ProviderModelsSection>>) {
  const driverKind = ProviderDriverKind.make("codex");
  return (
    <ProviderModelsSection
      instanceId={defaultInstanceIdForDriver(driverKind)}
      driverKind={driverKind}
      models={models.map((name) => ({ slug: name, name, isCustom: false, capabilities: null }))}
      customModels={[]}
      canManageCustomModels
      hiddenModels={[]}
      favoriteModels={[]}
      modelOrder={[]}
      onChange={async () => true}
      onHiddenModelsChange={() => {}}
      onFavoriteModelsChange={() => {}}
      onToggleFavorite={() => {}}
      onModelOrderChange={() => {}}
      {...props}
    />
  );
}

it("reorders a provider's models by dragging and with the arrow keys", async () => {
  const results = [AsyncResult.success(undefined), AsyncResult.fail("offline")];
  const onModelOrderChange = vi.fn(async () => results.shift());
  await using screen = await render(settings({ onModelOrderChange }));
  const order = () =>
    [...screen.container.querySelectorAll<HTMLElement>("[data-model-slug]")].map(
      (row) => row.dataset.modelSlug,
    );
  const handle = (name: string, position: number) =>
    screen.getByRole("button", { name: `Reorder ${name}, position ${position}`, exact: true });

  await userEvent.dragAndDrop(handle("Terra", 5), handle("Astra", 1));
  const dragged = ["Terra", ...models.filter((name) => name !== "Terra")];
  await vi.waitFor(() => expect(order()).toEqual(dragged));
  expect(onModelOrderChange).toHaveBeenLastCalledWith(dragged);

  handle("Terra", 1).element().focus();
  await userEvent.keyboard("{ArrowDown}");
  expect(onModelOrderChange).toHaveBeenLastCalledWith(["Astra", "Terra", ...dragged.slice(2)]);
  // That save failed, so the list shows what is saved again.
  await vi.waitFor(() => expect(order()).toEqual(models));
});

it("disables only the models the filter matches", async () => {
  const onHiddenModelsChange = vi.fn();
  await using screen = await render(settings({ onHiddenModelsChange, hiddenModels: ["Luna"] }));
  await userEvent.fill(screen.getByRole("textbox", { name: "Filter models" }), "ast");
  await userEvent.click(screen.getByRole("button", { name: "Disable all (2)" }));
  expect(onHiddenModelsChange).toHaveBeenCalledWith(
    ["Luna", "Astra", "Astra Mini"],
    ["Astra", "Astra Mini"],
  );
});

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

const DIR = "../../../../.t3/model-reorder";
const press = (type: string, target: EventTarget, y: number, x: number) =>
  target.dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      cancelable: true,
      pointerId: 1,
      button: 0,
      clientX: x,
      clientY: y,
      ctrlKey: true,
      metaKey: true,
    }),
  );

it("captures the picker", async () => {
  await page.viewport(520, 260);
  setup();
  await using _screen = await render(<Picker />);
  await page.getByRole("button", { name: "Choose model" }).click();
  await vi.waitFor(() => expect(pickerOrder()).toHaveLength(3));
  await page.screenshot({ path: `${DIR}/picker-1-rest.png` });
  await userEvent.keyboard(`{${MODIFIER}>}`);
  const handles = page.getByRole("button", { name: "Drag to reorder" });
  await vi.waitFor(() => expect(handles.elements()).toHaveLength(3));
  await page.screenshot({ path: `${DIR}/picker-2-held.png` });
  const boxes = handles
    .elements()
    .map((handle) => ({ handle, box: handle.getBoundingClientRect() }))
    .toSorted((a, b) => a.box.top - b.box.top);
  const from = boxes[2]!;
  const to = boxes[0]!;
  press("pointerdown", from.handle, from.box.top + 8, from.box.left + 8);
  press("pointermove", window, to.box.top + 8, to.box.left + 8);
  await vi.waitFor(() => expect(pickerOrder()).toEqual(["Opus", "Astra", "Sol"]));
  await page.screenshot({ path: `${DIR}/picker-3-dragging.png` });
  // Escape puts the row back and leaves the picker open.
  await userEvent.keyboard("{Escape}");
  await vi.waitFor(() => expect(pickerOrder()).toEqual(["Astra", "Sol", "Opus"]));
  await expect.element(page.getByPlaceholder("Search models...")).toBeVisible();
  expect(saved.save).not.toHaveBeenCalled();
  await userEvent.keyboard(`{/${MODIFIER}}`);
});

it("captures settings", async () => {
  await page.viewport(900, 420);
  await using screen = await render(
    <div style={{ width: 760, padding: 16 }}>
      {settings({ favoriteModels: ["Sol", "Opus"], hiddenModels: ["Luna"] })}
    </div>,
  );
  const at = (name: string) => screen.getByRole("button", { name }).element();
  const from = at("Reorder Terra, position 4").getBoundingClientRect();
  const to = at("Reorder Astra, position 1").getBoundingClientRect();
  press("pointerdown", at("Reorder Terra, position 4"), from.top + 8, from.left + 8);
  press("pointermove", window, to.top + 8, to.left + 8);
  await expect
    .element(screen.getByRole("button", { name: "Reorder Terra, position 1" }))
    .toBeVisible();
  await page.screenshot({ path: `${DIR}/settings-1.png` });
  press("pointerup", window, to.top + 8, to.left + 8);
  await userEvent.fill(screen.getByRole("textbox", { name: "Filter models" }), "ast");
  await expect.element(screen.getByRole("button", { name: "Disable all (2)" })).toBeVisible();
  await page.screenshot({ path: `${DIR}/settings-2-filtered.png` });
});

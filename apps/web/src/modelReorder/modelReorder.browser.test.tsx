import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { type ComponentProps, useState } from "react";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import "~/index.css";

import { act, render } from "../../test/render";
import { ProviderModelsSection } from "../components/settings/ProviderModelsSection";
import { ModelReorderHandle } from "./ModelReorderHandle";
import { useModelPickerReorder } from "./useModelPickerReorder";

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
  return (
    <ProviderModelsSection
      instanceId={ProviderInstanceId.make("codex")}
      driverKind={ProviderDriverKind.make("codex")}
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

it.each([
  { kind: "boolean", saved: true, failed: false },
  {
    kind: "AsyncResult",
    saved: AsyncResult.success(undefined),
    failed: AsyncResult.fail("offline"),
  },
])("reorders a provider's models ($kind save result)", async ({ saved, failed }) => {
  type Result = typeof saved | typeof failed;
  const saves: Array<(result: Result) => void> = [];
  const onModelOrderChange = vi.fn(() => new Promise<Result>((resolve) => saves.push(resolve)));
  await using screen = await render(settings({ onModelOrderChange }));
  const order = () =>
    [...screen.container.querySelectorAll<HTMLElement>("[data-model-slug]")].map(
      (row) => row.dataset.modelSlug,
    );
  const handle = (name: string, position: number) =>
    screen.getByRole("button", { name: `Reorder ${name}, position ${position}`, exact: true });

  await userEvent.dragAndDrop(handle("Terra", 5), handle("Astra", 1));
  const dragged = ["Terra", ...models.filter((name) => name !== "Terra")];
  await vi.waitFor(() => expect(saves).toHaveLength(1));
  expect(onModelOrderChange).toHaveBeenLastCalledWith(dragged);
  // Settle the save promise so a misread success would already have snapped back.
  await act(() => saves[0]!(saved));
  expect(order()).toEqual(dragged);

  handle("Terra", 1).element().focus();
  await userEvent.keyboard("{ArrowDown}");
  await vi.waitFor(() => expect(saves).toHaveLength(2));
  expect(onModelOrderChange).toHaveBeenLastCalledWith(["Astra", "Terra", ...dragged.slice(2)]);
  // That save failed, so the list shows what is saved again.
  await act(() => saves[1]!(failed));
  expect(order()).toEqual(models);
});

it("keeps the last visible model on screen and focused when moved past the fold", async () => {
  const many = Array.from({ length: 26 }, (_, index) => `Model ${index + 1}`);
  const list = many.map((name) => ({ slug: name, name, isCustom: false, capabilities: null }));
  const savedOrders: Array<ReadonlyArray<string>> = [];
  function CollapsedSettings() {
    const [modelOrder, setModelOrder] = useState<ReadonlyArray<string>>([]);
    return settings({
      models: list,
      modelOrder,
      onModelOrderChange: async (next) => {
        savedOrders.push(next);
        setModelOrder(next);
        return true;
      },
    });
  }

  await using screen = await render(<CollapsedSettings />);
  const visible = () =>
    [...screen.container.querySelectorAll<HTMLElement>("[data-model-slug]")].map(
      (row) => row.dataset.modelSlug,
    );
  const handle = (name: string, position: number) =>
    screen.getByRole("button", { name: `Reorder ${name}, position ${position}`, exact: true });
  const showAll = screen.getByRole("button", { name: "Show all 26 models" });

  expect(visible()).toEqual(many.slice(0, 20));
  await expect.element(showAll).toBeVisible();

  handle("Model 20", 20).element().focus();
  await expect.element(handle("Model 20", 20)).toHaveFocus();

  const keptVisible = [...many.slice(0, 19), "Model 21", "Model 20"];
  await userEvent.keyboard("{ArrowDown}");
  const first = [...many.slice(0, 19), "Model 21", "Model 20", ...many.slice(21)];
  await vi.waitFor(() => expect(savedOrders).toEqual([first]));
  await vi.waitFor(() => expect(visible()).toEqual(keptVisible));
  await expect.element(handle("Model 20", 21)).toHaveFocus();

  await userEvent.keyboard("{ArrowDown}");
  const second = [...many.slice(0, 19), "Model 21", "Model 22", "Model 20", ...many.slice(22)];
  await vi.waitFor(() => expect(savedOrders).toEqual([first, second]));
  await vi.waitFor(() => expect(visible()).toEqual(keptVisible));
  await expect.element(handle("Model 20", 22)).toHaveFocus();
  await expect.element(showAll).toBeVisible();
});

it("disables only the models the filter matches", async () => {
  const onHiddenModelsChange = vi.fn();
  await using screen = await render(settings({ onHiddenModelsChange, hiddenModels: ["Luna"] }));
  await userEvent.fill(screen.getByRole("textbox", { name: "Filter models" }), "ast");
  await userEvent.click(screen.getByRole("button", { name: "Hide 2 matches" }));
  expect(onHiddenModelsChange).toHaveBeenCalledWith(
    ["Luna", "Astra", "Astra Mini"],
    ["Astra", "Astra Mini"],
  );
});

const CODEX = ProviderInstanceId.make("codex");
const pickerModels = ["Astra", "Sol"].map((slug) => ({ instanceId: CODEX, slug }));
const noFavorites: ReadonlySet<string> = new Set();

function PickerRows(props: {
  readonly environment: string;
  readonly tab: ProviderInstanceId | "favorites";
  readonly searching: boolean;
}) {
  const { models: ordered, rowProps } = useModelPickerReorder(
    pickerModels,
    EnvironmentId.make(props.environment),
    props.tab,
    noFavorites,
    props.searching,
  );
  return (
    <div className="h-40 overflow-y-auto">
      {ordered.map((model) => (
        <ModelReorderHandle
          key={model.slug}
          rowKey={`codex:${model.slug}`}
          group="all"
          dragging={rowProps(model).reordering}
          onStart={rowProps(model).onReorderStart}
        />
      ))}
    </div>
  );
}

it.each([
  { change: "environment", next: { environment: "second" } },
  { change: "provider tab", next: { tab: CODEX } },
  { change: "search", next: { searching: true } },
])("ends a picker drag when the $change changes", async ({ next }) => {
  const shown = { environment: "first", tab: "favorites", searching: false } as const;
  await using screen = await render(<PickerRows {...shown} />);
  const dragged = () => screen.container.querySelectorAll("[data-reordering]").length;
  const handle = screen.container.querySelector("button")!;
  const point = (type: string, target: EventTarget, clientY: number) =>
    target.dispatchEvent(
      new PointerEvent(type, { bubbles: true, pointerId: 1, button: 0, clientY }),
    );

  point("pointerdown", handle, 0);
  point("pointermove", window, 10);
  await vi.waitFor(() => expect(dragged()).toBe(1));
  await screen.rerender(<PickerRows {...shown} />);
  expect(dragged()).toBe(1);

  await screen.rerender(<PickerRows {...shown} {...next} />);
  expect(dragged()).toBe(0);
  point("pointerup", window, 10);
});

import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import type { ComponentProps } from "react";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import "~/index.css";

import { render } from "../../test/render";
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

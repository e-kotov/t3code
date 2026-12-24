import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import type { ComponentProps } from "react";
import { expect, it, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import "~/index.css";

import { render } from "../../test/render";
import { ProviderModelsSection } from "../components/settings/ProviderModelsSection";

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

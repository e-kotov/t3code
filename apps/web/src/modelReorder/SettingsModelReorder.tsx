import type { ListedModel, ProviderModelListing } from "@t3tools/client-runtime/provider-models";
import type { ServerProviderModel } from "@t3tools/contracts/server";
import { type ComponentProps, createContext, use } from "react";

import { ModelReorderHandle } from "./ModelReorderHandle";
import { sortByKeys } from "./modelReorder.logic";
import { useModelReorder } from "./useModelReorder";

/**
 * The drag handle replaces the move up and down buttons. Their code stays as upstream wrote it,
 * so syncs keep merging cleanly.
 */
export const SHOW_MOVE_BUTTONS: boolean = false;

const slugOf = ({ model }: ListedModel) => model.slug;

/** The provider's models with a drag in progress, or one still being saved, applied. */
export function useSettingsModelReorder(
  listing: ProviderModelListing,
  onReorder: Parameters<typeof useModelReorder>[0]["onReorder"],
) {
  const reorder = useModelReorder({
    rows: listing.rows.map(({ model, group }) => ({ key: model.slug, group })),
    onReorder,
  });
  const rows = [...sortByKeys(listing.rows, slugOf, reorder.order)];
  return {
    reorder: { ...reorder, rows },
    listing: { ...listing, rows, shown: listing.filtering ? listing.shown : rows },
  };
}

type SettingsReorder = ReturnType<typeof useSettingsModelReorder>["reorder"];

const SettingsReorderContext = createContext<SettingsReorder | null>(null);

/** Reaches the handles through context, so a drag doesn't re-render every memoized row. */
export function ModelReorderList({
  reorder,
  ...props
}: ComponentProps<"div"> & { readonly reorder: SettingsReorder }) {
  return (
    <SettingsReorderContext value={reorder}>
      <div {...props} />
    </SettingsReorderContext>
  );
}

export function SettingsReorderHandle({
  model,
  disabled,
}: {
  readonly model: ServerProviderModel;
  readonly disabled: boolean;
}) {
  const reorder = use(SettingsReorderContext);
  const group = reorder?.rows.find((row) => slugOf(row) === model.slug)?.group;
  if (!reorder || group === undefined) return null;
  const members = reorder.rows.filter((row) => row.group === group);
  if (members.length < 2) return null;
  return (
    <ModelReorderHandle
      rowKey={model.slug}
      group={group}
      dragging={reorder.draggingKey === model.slug}
      disabled={disabled}
      keyboard={{
        name: model.name,
        position: members.findIndex((row) => slugOf(row) === model.slug) + 1,
        onStep: reorder.step,
      }}
      onStart={reorder.start}
    />
  );
}

/** The models Enable all and Disable all change: only the matching ones while filtering. */
export function bulkToggleModels(
  models: ReadonlyArray<ServerProviderModel>,
  { filtering, shown }: Pick<ProviderModelListing, "filtering" | "shown">,
): ReadonlyArray<ServerProviderModel> {
  if (!filtering) return models;
  const matching = new Set(shown.map(slugOf));
  return models.filter((model) => matching.has(model.slug));
}

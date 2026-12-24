import { AuthSettingsWriteScope } from "@t3tools/contracts/auth";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { providerModelKey } from "@t3tools/client-runtime/model-ordering";
import { isMacPlatform } from "@t3tools/shared/keybindingMatching";
import { useEffect, useState } from "react";

import {
  useEnvironmentModelPreferences,
  useUpdateEnvironmentModelPreferences,
} from "../hooks/useSettings";
import { useOwnerWindow } from "../lib/ownerWindow";
import { useEnvironmentScope } from "../state/session";
import type { PickerReorderProps } from "./ModelReorderHandle";
import { mergeArrangedKeys, sortByKeys } from "./modelReorder.logic";
import { useModelReorder } from "./useModelReorder";

/**
 * Favorites come from several providers, so their order is saved beside the providers' own, under
 * an id no provider has. Without an entry the tab keeps its default order, grouped by provider.
 */
const FAVORITES_ORDER_ID = ProviderInstanceId.make("fork-favorites-order");

interface PickerModel {
  readonly instanceId: ProviderInstanceId;
  readonly slug: string;
  readonly subProvider?: string;
  readonly isLegacy?: boolean | undefined;
}

const keyOf = (model: PickerModel) => providerModelKey(model.instanceId, model.slug);

/** Cmd on a Mac, Ctrl elsewhere, in the window that shows the picker. */
function useReorderModifierHeld(): boolean {
  const view = useOwnerWindow();
  const [held, setHeld] = useState(false);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- follows the modifier key through the owner window's events while the picker is open
  useEffect(() => {
    const mac = isMacPlatform(view.navigator.platform);
    const listeners = new AbortController();
    const options = { capture: true, signal: listeners.signal };
    // Pointer moves also carry the modifier, which catches a release another window received.
    const sync = (event: KeyboardEvent | PointerEvent) =>
      setHeld(mac ? event.metaKey : event.ctrlKey);
    view.addEventListener("keydown", sync, options);
    view.addEventListener("keyup", sync, options);
    view.addEventListener("pointermove", sync, options);
    view.addEventListener("blur", () => setHeld(false), { signal: listeners.signal });
    return () => listeners.abort();
  }, [view]);
  return held;
}

/** The picker's rows in the user's order, with drag handles while Cmd or Ctrl is held. */
export function useModelPickerReorder<T extends PickerModel>(
  models: ReadonlyArray<T>,
  environmentId: EnvironmentId | null,
  tab: ProviderInstanceId | "favorites",
  favoriteKeys: ReadonlySet<string>,
  /** Search results are ranked, so they have no order to change. */
  searching: boolean,
) {
  const { providerModelPreferences } = useEnvironmentModelPreferences(environmentId);
  const canWrite = useEnvironmentScope(environmentId, AuthSettingsWriteScope);
  const save = useUpdateEnvironmentModelPreferences(environmentId);
  const held = useReorderModifierHeld();

  const listId = tab === "favorites" ? FAVORITES_ORDER_ID : tab;
  const savedOrder = providerModelPreferences[listId]?.modelOrder ?? [];
  const listed = tab === "favorites" && !searching ? sortByKeys(models, keyOf, savedOrder) : models;
  const groupOf = (model: PickerModel) =>
    tab === "favorites"
      ? "favorites"
      : JSON.stringify([
          model.subProvider ?? null,
          favoriteKeys.has(keyOf(model)) ? "favorite" : model.isLegacy ? "legacy" : "current",
        ]);

  const { order, draggingKey, start } = useModelReorder({
    listId: JSON.stringify([environmentId, listId, searching]),
    rows: listed.map((model) => ({ key: keyOf(model), group: groupOf(model) })),
    onReorder: (next) => {
      const slugs = new Map(listed.map((model) => [keyOf(model), model.slug] as const));
      const arranged = tab === "favorites" ? next : next.flatMap((key) => slugs.get(key) ?? []);
      return save({
        setProviderModelOrder: {
          provider: listId,
          modelOrder: mergeArrangedKeys(savedOrder, arranged),
        },
      });
    },
  });

  const showHandles = !searching && canWrite && (held || draggingKey !== null);
  return {
    models: searching ? listed : sortByKeys(listed, keyOf, order),
    rowProps: (model: PickerModel): PickerReorderProps => ({
      reorderGroup: showHandles ? groupOf(model) : null,
      reordering: draggingKey === keyOf(model),
      onReorderStart: start,
    }),
  };
}

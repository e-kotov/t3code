import { providerModelKey } from "@t3tools/client-runtime/model-ordering";
import type { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { useGT } from "gt-react";
import { GripVerticalIcon } from "lucide-react";

import { cn } from "../lib/utils";
import type { StartModelReorder, StepModelReorder } from "./useModelReorder";

export function ModelReorderHandle({
  rowKey,
  group,
  dragging,
  disabled = false,
  keyboard,
  onStart,
}: {
  readonly rowKey: string;
  readonly group: string;
  readonly dragging: boolean;
  readonly disabled?: boolean;
  /** Arrow keys move the row. Left out where the handle only shows while a modifier is held. */
  readonly keyboard?: {
    readonly name: string;
    readonly position: number;
    readonly onStep: StepModelReorder;
  };
  readonly onStart: StartModelReorder;
}) {
  const gt = useGT();
  return (
    <button
      type="button"
      tabIndex={keyboard ? undefined : -1}
      disabled={disabled}
      data-model-reorder-key={rowKey}
      data-model-reorder-group={group}
      data-reordering={dragging || undefined}
      aria-label={
        keyboard
          ? gt`Reorder ${{ route: keyboard.name }}, position ${{ position: keyboard.position }}`
          : gt`Drag to reorder`
      }
      className={cn(
        "flex size-5 shrink-0 touch-none items-center justify-center rounded text-muted-foreground/70 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40",
        dragging ? "cursor-grabbing text-foreground" : "cursor-grab",
      )}
      onPointerDown={(event) => onStart(event, rowKey)}
      // Keeps focus where it was, such as in the picker's search box, and selects no text.
      onMouseDown={(event) => event.preventDefault()}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        if (!keyboard || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
        event.preventDefault();
        event.stopPropagation();
        keyboard.onStep(rowKey, event.key === "ArrowUp" ? -1 : 1);
      }}
    >
      <GripVerticalIcon className="size-3.5" aria-hidden />
    </button>
  );
}

export interface PickerReorderProps {
  /** Set while the row can be dragged, to the rows it can trade places with. */
  readonly reorderGroup: string | null;
  readonly reordering: boolean;
  readonly onReorderStart: StartModelReorder;
}

export function PickerReorderHandle({
  instanceId,
  slug,
  reorderGroup,
  reordering,
  onReorderStart,
}: PickerReorderProps & { readonly instanceId: ProviderInstanceId; readonly slug: string }) {
  if (reorderGroup === null) return null;
  return (
    <>
      {reordering ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-sm bg-foreground/5 ring-1 ring-inset ring-ring/60"
        />
      ) : null}
      <ModelReorderHandle
        rowKey={providerModelKey(instanceId, slug)}
        group={reorderGroup}
        dragging={reordering}
        onStart={onReorderStart}
      />
    </>
  );
}

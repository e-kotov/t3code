import { useState } from "react";

/** Counts overlapping saves, so `saving` holds until the last one settles. */
export function usePendingSaves() {
  const [pending, setPending] = useState(0);
  const track = <Result>(save: Promise<Result>): Promise<Result> => {
    setPending((count) => count + 1);
    return save.finally(() => setPending((count) => count - 1));
  };
  return { saving: pending > 0, track };
}

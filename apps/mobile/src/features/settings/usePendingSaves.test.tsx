import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it } from "vite-plus/test";
import { usePendingSaves } from "./usePendingSaves";

it("keeps saving until every overlapping save has settled", async () => {
  const globals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = globals.IS_REACT_ACT_ENVIRONMENT;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  const root = createRoot(document.createElement("div"));
  using _screen = {
    [Symbol.dispose]() {
      act(() => root.unmount());
      globals.IS_REACT_ACT_ENVIRONMENT = previous;
    },
  };
  const seen: Array<ReturnType<typeof usePendingSaves>> = [];
  function Probe() {
    const saves = usePendingSaves();
    seen.push(saves);
    return null;
  }
  act(() => root.render(<Probe />));
  const first = Promise.withResolvers<boolean>();
  const second = Promise.withResolvers<boolean>();
  await act(async () => {
    void seen.at(-1)?.track(first.promise);
  });
  await act(async () => {
    void seen.at(-1)?.track(second.promise);
  });
  await act(async () => first.resolve(true));
  expect(seen.at(-1)?.saving).toBe(true);
  await act(async () => second.resolve(false));
  expect(seen.at(-1)?.saving).toBe(false);
});

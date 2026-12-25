import { expect, it } from "vite-plus/test";

import { DEFAULT_STORED_SIDEBAR_ROW_LAYOUT, sidebarRowLayoutProblem } from "./sidebarRowLayout.ts";

it("accepts older agent layouts without the fork cache item and validates explicit placement", () => {
  const layout = DEFAULT_STORED_SIDEBAR_ROW_LAYOUT;
  const bottom = layout.bottom.filter((item) => item !== "cache");
  expect(sidebarRowLayoutProblem({ ...layout, bottom })).toBeNull();
  expect(
    sidebarRowLayoutProblem({ ...layout, bottom, hidden: [...layout.hidden, "cache"] }),
  ).toBeNull();
  expect(sidebarRowLayoutProblem({ ...layout, hidden: [...layout.hidden, "cache"] })).toContain(
    '"cache" appears more',
  );
});

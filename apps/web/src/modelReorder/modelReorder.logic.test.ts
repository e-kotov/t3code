import { describe, expect, it } from "vite-plus/test";

import { mergeArrangedKeys, moveKey, neighborInGroup, sortByKeys } from "./modelReorder.logic";

describe("model reordering", () => {
  it("moves a key up or down to the target's place", () => {
    expect(moveKey(["a", "b", "c", "d"], "d", "b")).toEqual(["a", "d", "b", "c"]);
    expect(moveKey(["a", "b", "c", "d"], "a", "c")).toEqual(["b", "c", "a", "d"]);
    expect(moveKey(["a", "b"], "a", "gone")).toEqual(["a", "b"]);
  });

  it("keeps rows the saved order doesn't name in their usual order, after the named ones", () => {
    const rows = ["new-1", "a", "new-2", "b"];
    expect(sortByKeys(rows, (row) => row, ["b", "a"])).toEqual(["b", "a", "new-1", "new-2"]);
    expect(sortByKeys(rows, (row) => row, [])).toEqual(rows);
  });

  it.each([
    { saved: ["hidden", "a", "off", "b"], arranged: ["b", "a"], next: ["hidden", "b", "off", "a"] },
    { saved: ["hidden", "a"], arranged: ["b", "a"], next: ["hidden", "b", "a"] },
    { saved: [], arranged: ["b", "a"], next: ["b", "a"] },
    { saved: ["a", "a", "b"], arranged: ["b", "a"], next: ["b", "a"] },
  ])("saves $arranged over $saved without moving the models not shown", (row) => {
    const next = mergeArrangedKeys(row.saved, row.arranged);
    expect(next).toEqual(row.next);
    expect(sortByKeys(row.arranged.toSorted(), (key) => key, next)).toEqual(row.arranged);
  });

  it("steps past rows of another group and stops at the ends", () => {
    const order = ["a", "x", "b"];
    const groups = new Map([
      ["a", "shown"],
      ["x", "other"],
      ["b", "shown"],
    ]);
    expect(neighborInGroup(order, groups, "a", 1)).toBe("b");
    expect(neighborInGroup(order, groups, "b", -1)).toBe("a");
    expect(neighborInGroup(order, groups, "a", -1)).toBeNull();
    expect(neighborInGroup(order, groups, "b", 1)).toBeNull();
  });
});

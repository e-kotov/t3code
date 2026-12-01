import { describe, expect, it } from "vite-plus/test";
import type { SidebarRowToken } from "@t3tools/client-runtime/thread-row-layout";
import { sidebarCacheFollowsEnvironment } from "./sidebarCachePlacement";

const token = (id: SidebarRowToken["id"]): SidebarRowToken => ({ id, form: null, key: id });

const defaultCard = {
  top: [token("projectIcon"), token("projectName"), token("spacer"), token("time")],
  middle: [token("title")],
  bottom: [token("environment"), token("spacer"), token("agents")],
};

describe("sidebarCacheFollowsEnvironment", () => {
  it("moves the cache beside the machine name on the bottom line", () => {
    expect(sidebarCacheFollowsEnvironment(defaultCard, "This Mac")).toBe(true);
  });

  it("follows the machine name to the middle line", () => {
    expect(
      sidebarCacheFollowsEnvironment(
        { top: [], middle: [token("title"), token("environment")], bottom: [] },
        "Build server",
      ),
    ).toBe(true);
  });

  it("keeps the top line's own slot when the machine name is on the top line", () => {
    expect(
      sidebarCacheFollowsEnvironment(
        { top: [token("environment"), token("time")], middle: [token("title")], bottom: [] },
        "Build server",
      ),
    ).toBe(false);
  });

  it("keeps the cache on the top line when the machine name is hidden", () => {
    expect(
      sidebarCacheFollowsEnvironment(
        { ...defaultCard, bottom: [token("spacer"), token("agents")] },
        "This Mac",
      ),
    ).toBe(false);
  });

  it("keeps the cache on the top line when there is no machine name to show", () => {
    expect(sidebarCacheFollowsEnvironment(defaultCard, null)).toBe(false);
  });
});

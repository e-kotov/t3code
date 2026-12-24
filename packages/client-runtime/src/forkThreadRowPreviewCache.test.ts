import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { describe, expect, it } from "vite-plus/test";

import {
  DEFAULT_SIDEBAR_ROW_LAYOUT,
  MOBILE_DEFAULT_STORED_LAYOUT,
  SIDEBAR_ROW_ITEMS,
  moveSidebarRowToken,
  resolveSidebarRowLayout,
  resolveSidebarRowLines,
  storedSidebarRowLayout,
} from "./threadRowLayout.ts";
import { previewThreads, samplePreviewCacheHud } from "./threadRowPreviewThreads.ts";

describe("thread row cache layout item", () => {
  it("registers cache as a first-class row item after environment on desktop and mobile", () => {
    expect(SIDEBAR_ROW_ITEMS.map((item) => item.id)).toContain("cache");

    const desktopBottom = DEFAULT_SIDEBAR_ROW_LAYOUT.bottom.map((token) => token.id);
    expect(desktopBottom.indexOf("cache")).toBe(desktopBottom.indexOf("environment") + 1);

    const mobile = resolveSidebarRowLayout({}, MOBILE_DEFAULT_STORED_LAYOUT);
    const mobileBottom = mobile.bottom.map((token) => token.id);
    expect(mobileBottom.indexOf("cache")).toBe(mobileBottom.indexOf("environment") + 1);
  });

  it("moves, hides, and round-trips cache across lines", () => {
    const onTop = moveSidebarRowToken(DEFAULT_SIDEBAR_ROW_LAYOUT, "cache", "top", 2);
    expect(onTop.top.map((token) => token.id)).toContain("cache");
    expect(onTop.bottom.map((token) => token.id)).not.toContain("cache");
    expect(resolveSidebarRowLayout(storedSidebarRowLayout(onTop))).toEqual(onTop);

    const hidden = moveSidebarRowToken(DEFAULT_SIDEBAR_ROW_LAYOUT, "cache", "hidden", 0);
    expect(hidden.hidden.map((token) => token.id)).toContain("cache");
    expect(hidden.bottom.map((token) => token.id)).not.toContain("cache");
    expect(resolveSidebarRowLayout(storedSidebarRowLayout(hidden))).toEqual(hidden);
  });

  it("places cache on its default line for saved layouts that predate it", () => {
    const legacy = resolveSidebarRowLayout({
      top: ["projectIcon", "projectName", "spacer", "time"],
      middle: ["title"],
      bottom: ["environment:wide", "spacer", "agents"],
      hidden: ["branch:wide", "terminals", "subagents", "pullRequest", "issues"],
    });
    expect(legacy.bottom.map((token) => token.id)).toContain("cache");

    const emptyBottom = resolveSidebarRowLayout({
      top: [],
      middle: ["title"],
      bottom: [],
      hidden: [
        "projectIcon",
        "projectName",
        "environment",
        "branch",
        "terminals",
        "subagents",
        "pullRequest",
        "issues",
        "agents",
      ],
      keep: ["middle", "bottom"],
    });
    expect(emptyBottom.bottom).toEqual([]);
    expect(emptyBottom.hidden.map((token) => token.id)).toContain("cache");
  });

  it("folds an otherwise empty bottom line when cache has no content", () => {
    const layout = resolveSidebarRowLayout({
      top: ["projectIcon", "title", "time"],
      middle: [],
      bottom: ["cache", "spacer", "agents"],
      hidden: [
        "projectName",
        "environment",
        "branch",
        "terminals",
        "subagents",
        "pullRequest",
        "issues",
      ],
    });
    const empty = resolveSidebarRowLines({
      lines: layout,
      titleLine: "top",
      keepLines: [],
      hasContent: (token) => token.id !== "cache",
    });
    expect(empty.bottom).toBeNull();
    expect(empty.top?.map((token) => token.id)).toContain("cache");

    const populated = resolveSidebarRowLines({
      lines: layout,
      titleLine: "top",
      keepLines: [],
      hasContent: () => true,
    });
    expect(populated.bottom?.map((token) => token.id)).toEqual(["cache", "spacer", "agents"]);
  });

  it("populates sample cache HUDs for preview threads while leaving idle threads empty", () => {
    const now = Date.parse("2026-06-02T12:00:00.000Z");
    const samples = previewThreads({
      environmentId: EnvironmentId.make("preview-env"),
      providerInstanceId: ProviderInstanceId.make("codex"),
      now,
      random: null,
    });
    expect(
      samples.some(
        (sample) => sample.thread.cacheHud !== null && sample.thread.cacheHud !== undefined,
      ),
    ).toBe(true);
    expect(samples.some((sample) => sample.thread.cacheHud === null)).toBe(true);
    expect(samplePreviewCacheHud(now).usage.cachedInputTokens).toBe(120_000);
  });
});

import {
  EnvironmentId,
  ProviderDriverKind,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock(import("../chat/CacheHud"), () => ({ CacheHud: () => <i data-cache="readout" /> }));
vi.mock(import("../ThreadCachePolicyControl"), () => ({
  ThreadCachePolicyControl: () => <i data-cache="policy" />,
}));

import { sidebarThreadRowCacheNode } from "./SidebarThreadCache";

const cacheHud = {
  driver: ProviderDriverKind.make("claudeAgent"),
  basis: "reported" as const,
  ttlMs: 3_600_000,
  usage: {
    usedTokens: 120_000,
    maxTokens: 200_000,
    inputTokens: 100_000,
    cachedInputTokens: 96_000,
    updatedAt: "2026-06-02T11:55:00.000Z",
  },
};

function makeThread(withCache: boolean) {
  return {
    environmentId: EnvironmentId.make("local"),
    id: ThreadId.make("thread"),
    cacheHud: withCache ? cacheHud : null,
    modelSelection: { instanceId: ProviderInstanceId.make("claude"), model: "claude" },
  };
}

const marks = (html: string) => [...html.matchAll(/data-cache="([^"]+)"/g)].map((m) => m[1]);

describe("sidebarThreadRowCacheNode", () => {
  it("returns null when a thread has no cache HUD so empty lines can fold", () => {
    expect(sidebarThreadRowCacheNode(makeThread(false))).toBeNull();
  });

  it("renders the compact cache readout and policy control for a cached thread", () => {
    const node = sidebarThreadRowCacheNode(makeThread(true));
    expect(node).not.toBeNull();
    expect(marks(renderToStaticMarkup(<>{node}</>))).toEqual(["readout", "policy"]);
  });

  it("omits the live policy control in layout preview rows", () => {
    const node = sidebarThreadRowCacheNode(makeThread(true), true);
    expect(node).not.toBeNull();
    expect(marks(renderToStaticMarkup(<>{node}</>))).toEqual(["readout"]);
  });
});

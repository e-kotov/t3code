import {
  EnvironmentId,
  ProviderDriverKind,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock("react-native", () => ({
  View: ({ children }: { children: ReactNode }) => <div>{children}</div>,
}));
vi.mock("./CacheHud", () => ({
  CacheHud: () => <span data-cache="readout">~12:56 96% ⇣120k</span>,
}));
vi.mock("./ThreadCachePolicyControl", () => ({
  ThreadCachePolicyControl: () => <span data-cache="policy">policy</span>,
}));

import { sampleThreadRowCacheNode, threadRowCacheNode } from "./ForkThreadRowCache";

const cacheHud = {
  driver: ProviderDriverKind.make("claudeAgent"),
  basis: "reported" as const,
  ttlMs: 3_600_000,
  usage: {
    usedTokens: 132_000,
    maxTokens: 200_000,
    inputTokens: 125_000,
    cachedInputTokens: 120_000,
    updatedAt: "2026-06-02T11:56:00.000Z",
  },
};

function makeThread(withCache: boolean) {
  return {
    environmentId: EnvironmentId.make("local"),
    id: ThreadId.make("thread-1"),
    cacheHud: withCache ? cacheHud : null,
    modelSelection: { instanceId: ProviderInstanceId.make("claude"), model: "claude" },
  };
}

function renderNode(node: ReactNode) {
  const host = document.createElement("div");
  const root = createRoot(host);
  const globals = globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean };
  const previous = globals.IS_REACT_ACT_ENVIRONMENT;
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  act(() => root.render(<>{node}</>));
  const html = host.innerHTML;
  act(() => root.unmount());
  globals.IS_REACT_ACT_ENVIRONMENT = previous;
  return html;
}

describe("ForkThreadRowCache", () => {
  it("returns null when a thread has no cache HUD", () => {
    expect(threadRowCacheNode(makeThread(false))).toBeNull();
  });

  it("renders both the cache readout and policy control for live rows", () => {
    const html = renderNode(threadRowCacheNode(makeThread(true)));
    expect(html).toContain('data-cache="readout"');
    expect(html).toContain('data-cache="policy"');
  });

  it("omits the policy control in preview rows and sample chips", () => {
    const previewHtml = renderNode(threadRowCacheNode(makeThread(true), true));
    expect(previewHtml).toContain('data-cache="readout"');
    expect(previewHtml).not.toContain('data-cache="policy"');

    const chipHtml = renderNode(sampleThreadRowCacheNode(Date.parse("2026-06-02T12:00:00.000Z")));
    expect(chipHtml).toContain('data-cache="readout"');
  });
});

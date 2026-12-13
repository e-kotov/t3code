import {
  EnvironmentId,
  ProviderDriverKind,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import { isValidElement, type ReactNode } from "react";
import { describe, expect, it } from "vite-plus/test";

import { CacheHud } from "./CacheHud";
import { sampleThreadRowCacheNode, threadRowCacheNode } from "./ForkThreadRowCache";
import { ThreadCachePolicyControl } from "./ThreadCachePolicyControl";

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

function containsElementType(node: ReactNode, target: unknown): boolean {
  if (Array.isArray(node)) return node.some((child) => containsElementType(child, target));
  if (!isValidElement<{ children?: ReactNode }>(node)) return false;
  if (node.type === target) return true;
  return containsElementType(node.props.children, target);
}

describe("ForkThreadRowCache", () => {
  it("returns null when a thread has no cache HUD", () => {
    expect(threadRowCacheNode(makeThread(false))).toBeNull();
  });

  it("includes both CacheHud and ThreadCachePolicyControl for live rows", () => {
    const node = threadRowCacheNode(makeThread(true));
    expect(containsElementType(node, CacheHud)).toBe(true);
    expect(containsElementType(node, ThreadCachePolicyControl)).toBe(true);
  });

  it("omits ThreadCachePolicyControl in preview rows and sample chips", () => {
    const previewNode = threadRowCacheNode(makeThread(true), true);
    expect(containsElementType(previewNode, CacheHud)).toBe(true);
    expect(containsElementType(previewNode, ThreadCachePolicyControl)).toBe(false);

    const chipNode = sampleThreadRowCacheNode(Date.parse("2026-06-02T12:00:00.000Z"));
    expect(containsElementType(chipNode, CacheHud)).toBe(true);
    expect(containsElementType(chipNode, ThreadCachePolicyControl)).toBe(false);
  });
});

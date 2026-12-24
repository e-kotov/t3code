import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock(import("../chat/CacheHud"), () => ({ CacheHud: () => <i data-cache="readout" /> }));
vi.mock(import("../ThreadCachePolicyControl"), () => ({
  ThreadCachePolicyControl: (props: {
    readonly instanceId?: ProviderInstanceId | undefined;
    readonly model?: string | undefined;
    readonly driver?: string | null | undefined;
  }) => (
    <i
      data-cache="policy"
      data-instance={props.instanceId ?? ""}
      data-model={props.model ?? ""}
      data-driver={props.driver ?? ""}
    />
  ),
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
  it("keeps the policy control mounted before cache telemetry arrives", () => {
    const node = sidebarThreadRowCacheNode(makeThread(false));
    expect(node).not.toBeNull();
    const html = renderToStaticMarkup(<>{node}</>);
    expect(marks(html)).toEqual(["policy"]);
    expect(html).toContain('data-instance="claude"');
    expect(html).toContain('data-model="claude"');
    expect(html).toContain('data-driver=""');
  });

  it("returns null for preview rows without cache telemetry", () => {
    expect(sidebarThreadRowCacheNode(makeThread(false), true)).toBeNull();
  });

  it("renders the compact cache readout and policy control for a cached thread", () => {
    const node = sidebarThreadRowCacheNode(makeThread(true));
    expect(node).not.toBeNull();
    const html = renderToStaticMarkup(<>{node}</>);
    expect(marks(html)).toEqual(["readout", "policy"]);
    expect(html).toContain('data-driver="claudeAgent"');
  });

  it("omits the live policy control in layout preview rows", () => {
    const node = sidebarThreadRowCacheNode(makeThread(true), true);
    expect(node).not.toBeNull();
    expect(marks(renderToStaticMarkup(<>{node}</>))).toEqual(["readout"]);
  });
});

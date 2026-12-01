import { EnvironmentId, ProviderInstanceId, ThreadId } from "@t3tools/contracts";
import type { SidebarRowToken } from "@t3tools/client-runtime/thread-row-layout";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vite-plus/test";

vi.mock(import("../chat/CacheHud"), () => ({ CacheHud: () => <i data-cache="readout" /> }));
vi.mock(import("../ThreadCachePolicyControl"), () => ({
  ThreadCachePolicyControl: () => <i data-cache="policy" />,
}));

import { sidebarCardCacheSlots } from "./SidebarThreadCache";

const thread = {
  environmentId: EnvironmentId.make("local"),
  id: ThreadId.make("thread"),
  cacheHud: null,
  modelSelection: { instanceId: ProviderInstanceId.make("claude"), model: "claude" },
} as Parameters<typeof sidebarCardCacheSlots>[0];
const token = (id: SidebarRowToken["id"]): SidebarRowToken => ({ id, form: null, key: id });
const layout = {
  top: [token("projectIcon"), token("projectName"), token("time")],
  middle: [token("title")],
  bottom: [token("environment"), token("agents")],
};

/** Draws a card the way the row does: each line's items through `after`, then the top slot. */
function drawCard(slots: ReturnType<typeof sidebarCardCacheSlots>, lines: typeof layout) {
  const line = (tokens: ReadonlyArray<SidebarRowToken>) =>
    tokens.map((item) => (
      <span key={item.key}>{slots.after(item, <b data-item={item.id} />)}</span>
    ));
  return renderToStaticMarkup(
    <div>
      <p>
        {line(lines.top)}
        {slots.top}
      </p>
      <p>{line(lines.middle)}</p>
      <p>{line(lines.bottom)}</p>
    </div>,
  );
}

const marks = (html: string) => [...html.matchAll(/data-(item|cache)="([^"]+)"/g)].map((m) => m[2]);

describe("sidebarCardCacheSlots", () => {
  it("draws the cache once, right after the machine name", () => {
    const html = drawCard(sidebarCardCacheSlots(thread, "card", layout, "This Mac"), layout);
    expect(marks(html)).toEqual([
      "projectIcon",
      "projectName",
      "time",
      "title",
      "environment",
      "readout",
      "policy",
      "agents",
    ]);
  });

  it("draws the cache once at the end of the top line without a machine name", () => {
    const html = drawCard(sidebarCardCacheSlots(thread, "card", layout, null), layout);
    expect(marks(html)).toEqual([
      "projectIcon",
      "projectName",
      "time",
      "readout",
      "policy",
      "title",
      "environment",
      "agents",
    ]);
  });

  it("leaves slim rows to show the cache beside their title", () => {
    const slots = sidebarCardCacheSlots(thread, "slim", layout, "This Mac");
    const node = <b data-item="environment" />;
    expect(slots.after(token("environment"), node)).toBe(node);
  });
});

import type { SidebarRowLayout } from "@t3tools/client-runtime/thread-row-layout";

/**
 * Card rows move the cache off the crowded top line to just after the machine name. A machine
 * name on the top line, hidden or absent leaves the cache in the top line's own slot, outside the
 * line's clipping, so it never disappears.
 */
export function sidebarCacheFollowsEnvironment(
  layout: Pick<SidebarRowLayout, "top" | "middle" | "bottom">,
  environmentLabel: string | null,
): boolean {
  if (environmentLabel === null) return false;
  return [layout.middle, layout.bottom].some((line) =>
    line.some((token) => token.id === "environment"),
  );
}

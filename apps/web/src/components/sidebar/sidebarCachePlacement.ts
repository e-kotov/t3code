import type { SidebarRowLayout } from "@t3tools/client-runtime/thread-row-layout";

/**
 * Card rows show the cache right after the machine name, wherever the layout puts it. Without a
 * visible machine name the cache stays at the end of the top line, so it never disappears.
 */
export function sidebarCacheFollowsEnvironment(
  layout: Pick<SidebarRowLayout, "top" | "middle" | "bottom">,
  environmentLabel: string | null,
): boolean {
  if (environmentLabel === null) return false;
  return [layout.top, layout.middle, layout.bottom].some((line) =>
    line.some((token) => token.id === "environment"),
  );
}

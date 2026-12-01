import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import type { SidebarRowLayout, SidebarRowToken } from "@t3tools/client-runtime/thread-row-layout";
import type { ReactNode } from "react";

import { ThreadCachePolicyControl } from "../ThreadCachePolicyControl";
import { CacheHud } from "../chat/CacheHud";
import { sidebarCacheFollowsEnvironment } from "./sidebarCachePlacement";

type CacheThread = Pick<
  EnvironmentThreadShell,
  "environmentId" | "id" | "cacheHud" | "modelSelection"
>;

/** The compact readout, outside any truncating title so it stays on its line. */
function SidebarCacheHudSlot(props: { readonly hud: CacheThread["cacheHud"] }) {
  return (
    <span className="flex shrink-0">
      <CacheHud hud={props.hud} compact />
    </span>
  );
}

/**
 * Where a card row draws its cache: after the machine name when it shows below the top line,
 * otherwise at the end of the top line. Slim and folder rows show it beside their title instead.
 */
export function sidebarCardCacheSlots(
  thread: CacheThread,
  variant: string,
  layout: Pick<SidebarRowLayout, "top" | "middle" | "bottom">,
  environmentLabel: string | null,
) {
  const besideEnvironment =
    variant === "card" && sidebarCacheFollowsEnvironment(layout, environmentLabel);
  // Held to the meta line's height so the policy button cannot grow the card. On a crowded line
  // the readout truncates while the button keeps its room.
  const beside = besideEnvironment ? (
    <span className="flex h-4 items-center gap-1.5">
      <span className="flex min-w-0">
        <CacheHud hud={thread.cacheHud} compact />
      </span>
      <SidebarThreadCachePolicy thread={thread} />
    </span>
  ) : null;
  return {
    top: besideEnvironment ? null : (
      <>
        <SidebarCacheHudSlot hud={thread.cacheHud} />
        <SidebarThreadCachePolicy thread={thread} />
      </>
    ),
    after: (token: Pick<SidebarRowToken, "id">, node: ReactNode): ReactNode =>
      beside !== null && node !== null && token.id === "environment" ? (
        <>
          {node}
          {beside}
        </>
      ) : (
        node
      ),
  };
}

export function SidebarThreadCacheTitle(props: {
  readonly variant: "card" | "slim";
  readonly thread: CacheThread;
  readonly children: ReactNode;
}) {
  return (
    <span
      className={
        props.variant === "slim"
          ? "flex min-w-0 flex-1 items-center gap-1.5"
          : "flex min-w-0 flex-1 items-center gap-2"
      }
    >
      {props.children}
      {props.variant === "slim" ? (
        <>
          <SidebarCacheHudSlot hud={props.thread.cacheHud} />
          <SidebarThreadCachePolicy thread={props.thread} />
        </>
      ) : null}
    </span>
  );
}

function SidebarThreadCachePolicy(props: { readonly thread: CacheThread }) {
  return (
    <ThreadCachePolicyControl
      environmentId={props.thread.environmentId}
      threadId={props.thread.id}
      instanceId={props.thread.modelSelection.instanceId}
      model={props.thread.modelSelection.model}
      driver={props.thread.cacheHud?.driver}
      reveal
    />
  );
}

import { scopedThreadKey } from "@t3tools/client-runtime/environment";
import type { SideThreadOpenIntent } from "@t3tools/client-runtime/side-thread";
import {
  threadTreeChildren,
  threadTreeParent,
  threadTreeParentFromReferences,
  threadTreeTargetRef,
} from "@t3tools/client-runtime/state/thread-tree";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ThreadTreeLinkKind, ThreadTreeLinkTarget } from "@t3tools/contracts/fork/threadTree";
import type { OrchestrationV2RunStatus } from "@t3tools/contracts/orchestrationV2";
import { T, useGT } from "gt-react";
import { ChevronDownIcon, ChevronRightIcon, ListTreeIcon } from "lucide-react";
import { useState, type ComponentProps } from "react";

import { useSideThreadTrigger } from "../../hooks/useSideThreadTrigger";
import type { resolveThreadOpenRoute } from "../../lib/sideChatPane";
import { useRightPanelStore } from "../../rightPanelStore";
import { useQuietThreadShell, useQuietThreadShells } from "../../state/entities";
import { useEnvironment } from "../../state/environments";
import { useEnvironmentQuery } from "../../state/query";
import { threadTreeLinks, useThreadReferences } from "../../state/threadTree";
import { Spinner } from "../ui/spinner";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import { ThreadDetailsSection } from "./ThreadDetailsSection";
import { ThreadRelationshipsPanel } from "./ThreadRelationshipsControl";

const RUNNING_STATUSES = new Set<OrchestrationV2RunStatus>([
  "preparing",
  "starting",
  "running",
  "waiting",
]);

/** Guards a walk through records that could name each other, and keeps a deep chain readable. */
const MAX_TREE_DEPTH = 12;

interface TreeNodeInfo {
  readonly ref: ScopedThreadRef;
  /** How this thread came from its parent in the tree; null for the root. */
  readonly kind: ThreadTreeLinkKind | null;
  readonly title: string | null;
}

type OpenableShell = Parameters<typeof resolveThreadOpenRoute>[1];

/** Opens a related thread where the click asked: beside the open thread or in its place. */
export type RelatedThreadOpener = (
  ref: ScopedThreadRef,
  shell: OpenableShell,
  intent: SideThreadOpenIntent,
) => void;

interface TreeContext {
  /** The open thread, from the root down to it. */
  readonly path: ReadonlyArray<TreeNodeInfo>;
  readonly current: ScopedThreadRef;
  readonly onOpen: RelatedThreadOpener;
}

const linksQuery = (ref: ScopedThreadRef) =>
  threadTreeLinks({ environmentId: ref.environmentId, input: { threadId: ref.threadId } });

const nodeInfo = (target: ThreadTreeLinkTarget): TreeNodeInfo => ({
  ref: threadTreeTargetRef(target),
  kind: target.kind,
  title: target.title,
});

/** The Lineage panel, followed by the entry to the whole tree when lineage is shown. */
export function ThreadRelationshipsWithTree(
  props: ComponentProps<typeof ThreadRelationshipsPanel>,
) {
  return (
    <>
      <ThreadRelationshipsPanel {...props} />
      {props.showLineage ? (
        <ThreadTreeEntry environmentId={props.environmentId} threadId={props.threadId} />
      ) : null}
    </>
  );
}

/** Opens the Threads tab beside the chat, where the tree and the thread's references stay in view. */
function ThreadTreeEntry(props: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ScopedThreadRef["threadId"];
}) {
  const gt = useGT();
  const current = { environmentId: props.environmentId, threadId: props.threadId };
  return (
    <ThreadDetailsSection
      headingId="thread-details-tree-heading"
      title={gt`Thread tree`}
      showHeading={false}
    >
      <div>
        <ThreadDetailsControl
          size="sm"
          variant="ghost"
          onClick={() => useRightPanelStore.getState().open(current, "threads")}
        >
          <ListTreeIcon className="size-3.5" />
          <T>Thread tree</T>
        </ThreadDetailsControl>
      </div>
    </ThreadDetailsSection>
  );
}

/** Where the open thread came from and what it started, rooted at the topmost thread found. */
export function ThreadTreeView(props: {
  readonly current: ScopedThreadRef;
  readonly onOpen: RelatedThreadOpener;
}) {
  return (
    <TreeFromAncestor
      path={[{ ref: props.current, kind: null, title: null }]}
      current={props.current}
      onOpen={props.onOpen}
    />
  );
}

/**
 * Walks up one parent at a time; the topmost thread it can read becomes the root. A thread that
 * records no parent may still have been launched by an agent before launches were recorded on the
 * thread, which only the launcher's environment knows, so its references are asked last.
 */
function TreeFromAncestor(props: {
  readonly path: ReadonlyArray<TreeNodeInfo>;
  readonly current: ScopedThreadRef;
  readonly onOpen: RelatedThreadOpener;
}) {
  const gt = useGT();
  const top = props.path[0]!;
  const shell = useQuietThreadShell(top.ref);
  const recorded = threadTreeParent(shell, null);
  // Only a thread without recorded lineage needs its history read for a launcher.
  const links = useEnvironmentQuery(recorded === null ? linksQuery(top.ref) : null);
  const linked = recorded ?? threadTreeParent(null, links.data);
  const settled = recorded !== null || links.data !== null || !links.isPending;
  const references = useThreadReferences(settled && linked === null ? top.ref : null);
  const parent =
    linked ?? (references === null ? null : threadTreeParentFromReferences(references.items));
  if (!settled) {
    return <TreeLoading />;
  }
  const seen = new Set(props.path.map((node) => scopedThreadKey(node.ref)));
  if (
    parent !== null &&
    !seen.has(scopedThreadKey(threadTreeTargetRef(parent))) &&
    props.path.length < MAX_TREE_DEPTH
  ) {
    const [first, ...rest] = props.path;
    return (
      <TreeFromAncestor
        path={[
          { ref: threadTreeTargetRef(parent), kind: null, title: parent.title },
          { ...first!, kind: parent.kind },
          ...rest,
        ]}
        current={props.current}
        onOpen={props.onOpen}
      />
    );
  }
  return (
    <ul aria-label={gt`Thread tree`} className="flex flex-col">
      <TreeNode
        node={top}
        depth={0}
        pathIndex={0}
        visited={[]}
        context={{ path: props.path, current: props.current, onOpen: props.onOpen }}
      />
    </ul>
  );
}

function TreeNode(props: {
  readonly node: TreeNodeInfo;
  readonly depth: number;
  /** This node's place on the path to the open thread, or -1 off it. */
  readonly pathIndex: number;
  readonly visited: ReadonlyArray<string>;
  readonly context: TreeContext;
}) {
  const gt = useGT();
  const { node, context } = props;
  const key = scopedThreadKey(node.ref);
  const isCurrent = key === scopedThreadKey(context.current);
  const [expanded, setExpanded] = useState(props.pathIndex >= 0);
  const shell = useQuietThreadShell(node.ref);
  const environment = useEnvironment(node.ref.environmentId);
  const title = shell?.title.trim() || node.title?.trim() || node.ref.threadId;
  const status = shell?.latestRun?.status;
  const running = status !== undefined && RUNNING_STATUSES.has(status);
  const canExpand = props.depth + 1 < MAX_TREE_DEPTH;
  const elsewhere = node.ref.environmentId !== context.current.environmentId;
  const trigger = useSideThreadTrigger();
  return (
    <li data-thread-tree-item={title} aria-current={isCurrent ? "page" : undefined}>
      <div
        className="flex min-w-0 items-center gap-1.5 rounded-md py-0.5 pe-2 hover:bg-accent/60 data-current:bg-accent"
        data-current={isCurrent || undefined}
        style={{ paddingInlineStart: `${props.depth * 1.25}rem` }}
      >
        {canExpand ? (
          <button
            type="button"
            className="flex size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground"
            aria-label={gt`Threads started from ${{ title }}`}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {expanded ? (
              <ChevronDownIcon className="size-3.5" />
            ) : (
              <ChevronRightIcon className="size-3.5" />
            )}
          </button>
        ) : (
          <span className="size-5 shrink-0" />
        )}
        {running ? (
          <span aria-label={gt`Running`} className="size-1.5 shrink-0 rounded-full bg-primary" />
        ) : null}
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-start text-sm hover:underline disabled:no-underline"
          disabled={isCurrent || environment === null}
          {...trigger((intent) => context.onOpen(node.ref, shell, intent))}
        >
          {title}
        </button>
        {node.kind === null ? null : (
          <span className="shrink-0 text-2xs text-muted-foreground">
            <TreeKindLabel kind={node.kind} />
          </span>
        )}
        {elsewhere ? (
          <span className="max-w-40 shrink-0 truncate rounded border border-border px-1 text-2xs text-muted-foreground">
            {environment?.label ?? gt`Not connected`}
          </span>
        ) : null}
      </div>
      {expanded && canExpand ? (
        <TreeChildren
          node={node}
          depth={props.depth}
          pathIndex={props.pathIndex}
          visited={[...props.visited, key]}
          context={context}
        />
      ) : null}
    </li>
  );
}

function TreeChildren(props: {
  readonly node: TreeNodeInfo;
  readonly depth: number;
  readonly pathIndex: number;
  readonly visited: ReadonlyArray<string>;
  readonly context: TreeContext;
}) {
  const { node, context } = props;
  const shells = useQuietThreadShells();
  const links = useEnvironmentQuery(linksQuery(node.ref));
  const onPath = props.pathIndex >= 0 ? context.path[props.pathIndex + 1] : undefined;
  const children: Array<TreeNodeInfo> = threadTreeChildren({
    ref: node.ref,
    shells,
    links: links.data,
  }).map(nodeInfo);
  // The open thread's branch stays visible even when its parent's history cannot be read.
  if (
    onPath !== undefined &&
    !children.some((child) => scopedThreadKey(child.ref) === scopedThreadKey(onPath.ref))
  ) {
    children.push(onPath);
  }
  const visible = children.filter((child) => !props.visited.includes(scopedThreadKey(child.ref)));
  return (
    <ul className="flex flex-col">
      {visible.map((child) => (
        <TreeNode
          key={scopedThreadKey(child.ref)}
          node={child}
          depth={props.depth + 1}
          pathIndex={
            onPath !== undefined && scopedThreadKey(child.ref) === scopedThreadKey(onPath.ref)
              ? props.pathIndex + 1
              : -1
          }
          visited={props.visited}
          context={context}
        />
      ))}
      {links.data === null && links.isPending ? (
        <li style={{ paddingInlineStart: `${(props.depth + 1) * 1.25 + 1.25}rem` }}>
          <TreeLoading />
        </li>
      ) : null}
      {links.error !== null ? (
        <li
          className="py-0.5 text-2xs text-muted-foreground"
          style={{ paddingInlineStart: `${(props.depth + 1) * 1.25 + 1.25}rem` }}
        >
          <T>Threads this one launched cannot be read from its environment.</T>
        </li>
      ) : null}
      {visible.length === 0 && links.isSuccess ? (
        <li
          className="py-0.5 text-2xs text-muted-foreground"
          style={{ paddingInlineStart: `${(props.depth + 1) * 1.25 + 1.25}rem` }}
        >
          <T>No threads started from here.</T>
        </li>
      ) : null}
    </ul>
  );
}

function TreeKindLabel(props: { readonly kind: ThreadTreeLinkKind }) {
  switch (props.kind) {
    case "subagent":
      return <T context="thread tree: how a thread came from its parent">subagent</T>;
    case "fork":
      return <T context="thread tree: how a thread came from its parent">fork</T>;
    case "side-chat":
      return <T context="thread tree: how a thread came from its parent">side chat</T>;
    case "delegated":
      return <T context="thread tree: how a thread came from its parent">delegated task</T>;
    case "launched":
      return <T context="thread tree: how a thread came from its parent">launched</T>;
  }
}

function TreeLoading() {
  return (
    <span className="flex items-center gap-1.5 py-1 text-2xs text-muted-foreground">
      <Spinner size="xs" aria-hidden />
      <T>Reading related threads…</T>
    </span>
  );
}

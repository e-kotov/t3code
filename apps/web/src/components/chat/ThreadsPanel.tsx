import { useOwnerWindow } from "~/lib/ownerWindow";
import { visibleThreadReferences } from "@t3tools/client-runtime/state/thread-tree";
import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ThreadReference } from "@t3tools/contracts/fork/threadTree";
import type { OrchestrationV2RunStatus } from "@t3tools/contracts/orchestrationV2";
import { useNavigate } from "@tanstack/react-router";
import { part, plural, T, useGT } from "gt-react";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import { useState } from "react";

import { useSideThreadTrigger } from "../../hooks/useSideThreadTrigger";
import { openSideThread, resolveThreadOpenRoute } from "../../lib/sideChatPane";
import { useQuietThreadShell } from "../../state/entities";
import { useEnvironment } from "../../state/environments";
import { useThreadReferences } from "../../state/threadTree";
import { buildThreadRouteParams } from "../../threadRoutes";
import { Checkbox } from "../ui/checkbox";
import { Spinner } from "../ui/spinner";
import { ThreadTreeView, type RelatedThreadOpener } from "./ThreadTree";

const RUNNING_STATUSES = new Set<OrchestrationV2RunStatus>([
  "preparing",
  "starting",
  "running",
  "waiting",
]);

/**
 * The Threads tab: the dependency tree the open thread sits in, then the network of threads that
 * referred to it or that it referred to. The two never mix; only a recorded launch is in both.
 */
export function ThreadsPanel({ threadRef }: { threadRef: ScopedThreadRef }) {
  const navigate = useNavigate();
  const fromPopout = useOwnerWindow() !== window;
  // A thread of this environment opens as a tab beside the chat; one elsewhere replaces it.
  const onOpen: RelatedThreadOpener = (ref, shell, intent) => {
    const toMain = (target: ScopedThreadRef) =>
      void navigate({
        to: "/$environmentId/$threadId",
        params: buildThreadRouteParams(resolveThreadOpenRoute(target, shell, fromPopout)),
      });
    if (ref.environmentId !== threadRef.environmentId) {
      toMain(ref);
      return;
    }
    openSideThread({ threadRef: ref, panelRef: threadRef, intent, navigate: toMain });
  };
  return (
    <div
      className="flex h-full min-h-0 flex-col gap-4 overflow-y-auto px-3 py-3"
      data-threads-panel
    >
      <section aria-labelledby="threads-panel-tree-heading" className="flex flex-col gap-1">
        <h2
          id="threads-panel-tree-heading"
          className="px-1 text-xs font-medium text-muted-foreground"
        >
          <T>Thread tree</T>
        </h2>
        <ThreadTreeView current={threadRef} onOpen={onOpen} />
      </section>
      <ThreadReferencesSection threadRef={threadRef} onOpen={onOpen} />
    </div>
  );
}

function ThreadReferencesSection(props: {
  readonly threadRef: ScopedThreadRef;
  readonly onOpen: RelatedThreadOpener;
}) {
  const gt = useGT();
  const [includeReads, setIncludeReads] = useState(false);
  const merged = useThreadReferences(props.threadRef);
  const items = merged === null ? [] : visibleThreadReferences(merged.items, includeReads);
  const incoming = items.filter((item) => item.direction === "incoming");
  const outgoing = items.filter((item) => item.direction === "outgoing");
  const reading = merged !== null && merged.pending.length > 0;
  return (
    <section aria-labelledby="threads-panel-references-heading" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 px-1">
        <h2
          id="threads-panel-references-heading"
          className="text-xs font-medium text-muted-foreground"
        >
          <T>References</T>
        </h2>
        <label className="flex cursor-pointer items-center gap-1.5 text-2xs text-muted-foreground">
          <Checkbox
            checked={includeReads}
            onCheckedChange={(checked) => setIncludeReads(checked === true)}
          />
          <T>Include reads</T>
        </label>
      </div>
      {incoming.length > 0 ? (
        <ReferenceList
          label={gt`Threads that refer to this one`}
          items={incoming}
          threadRef={props.threadRef}
          onOpen={props.onOpen}
        />
      ) : null}
      {outgoing.length > 0 ? (
        <ReferenceList
          label={gt`Threads this one refers to`}
          items={outgoing}
          threadRef={props.threadRef}
          onOpen={props.onOpen}
        />
      ) : null}
      {reading ? (
        <span className="flex items-center gap-1.5 px-1 text-2xs text-muted-foreground">
          <Spinner size="xs" aria-hidden />
          <T>Reading related threads…</T>
        </span>
      ) : null}
      {!reading && items.length === 0 ? (
        <p className="px-1 text-2xs text-muted-foreground">
          <T>No other thread refers to this one, and it refers to none.</T>
        </p>
      ) : null}
      {merged?.indexing.map((environmentId) => (
        <EnvironmentNotice key={environmentId} environmentId={environmentId} reason="indexing" />
      ))}
      {merged?.failed.map((environmentId) => (
        <EnvironmentNotice key={environmentId} environmentId={environmentId} reason="failed" />
      ))}
      {merged?.outdated.map((environmentId) => (
        <EnvironmentNotice key={environmentId} environmentId={environmentId} reason="outdated" />
      ))}
    </section>
  );
}

function ReferenceList(props: {
  readonly label: string;
  readonly items: ReadonlyArray<ThreadReference>;
  readonly threadRef: ScopedThreadRef;
  readonly onOpen: RelatedThreadOpener;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <h3 className="px-1 text-2xs text-muted-foreground">{props.label}</h3>
      <ul aria-label={props.label} className="flex flex-col">
        {props.items.map((item) => (
          <ReferenceRow
            key={`${item.direction}:${item.environmentId}:${item.threadId}`}
            item={item}
            threadRef={props.threadRef}
            onOpen={props.onOpen}
          />
        ))}
      </ul>
    </div>
  );
}

function ReferenceRow(props: {
  readonly item: ThreadReference;
  readonly threadRef: ScopedThreadRef;
  readonly onOpen: RelatedThreadOpener;
}) {
  const gt = useGT();
  const { item } = props;
  const ref = { environmentId: item.environmentId, threadId: item.threadId };
  const shell = useQuietThreadShell(ref);
  const environment = useEnvironment(item.environmentId);
  const trigger = useSideThreadTrigger();
  const title = shell?.title.trim() || item.threadId;
  const status = shell?.latestRun?.status;
  const running = status !== undefined && RUNNING_STATUSES.has(status);
  const elsewhere = item.environmentId !== props.threadRef.environmentId;
  const Arrow = item.direction === "incoming" ? ArrowLeftIcon : ArrowRightIcon;
  return (
    <li
      data-thread-reference={title}
      className="flex flex-col rounded-md py-0.5 hover:bg-accent/60"
    >
      <div className="flex min-w-0 items-center gap-1.5 px-1">
        <Arrow aria-hidden className="size-3 shrink-0 text-muted-foreground" />
        {running ? (
          <span aria-label={gt`Running`} className="size-1.5 shrink-0 rounded-full bg-primary" />
        ) : null}
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-start text-sm hover:underline disabled:no-underline"
          disabled={environment === null}
          {...trigger((intent) => props.onOpen(ref, shell, intent), { panel: !elsewhere })}
        >
          {title}
        </button>
        {elsewhere ? (
          <span className="max-w-40 shrink-0 truncate rounded border border-border px-1 text-2xs text-muted-foreground">
            {environment?.label ?? gt`Not connected`}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-1 ps-6 pe-1">
        {item.kinds.map((entry) => (
          <span key={entry.kind} className="rounded bg-muted px-1 text-2xs text-muted-foreground">
            <ReferenceKindLabel
              kind={entry.kind}
              count={entry.count}
              incoming={item.direction === "incoming"}
            />
          </span>
        ))}
      </div>
    </li>
  );
}

function ReferenceKindLabel(props: {
  readonly kind: ThreadReference["kinds"][number]["kind"];
  readonly count: number;
  readonly incoming: boolean;
}) {
  const gt = useGT();
  const { count } = props;
  switch (props.kind) {
    case "launched":
      return props.incoming ? <T>launched this thread</T> : <T>launched by this thread</T>;
    case "message":
      return gt`${plural(
        { count },
        {
          one: part`${{ count }} message`,
          other: part`${{ count }} messages`,
        },
      )}`;
    case "link":
      return gt`${plural(
        { count },
        {
          one: part`linked ${{ count }} time`,
          other: part`linked ${{ count }} times`,
        },
      )}`;
    case "read":
      return gt`${plural(
        { count },
        {
          one: part`read ${{ count }} time`,
          other: part`read ${{ count }} times`,
        },
      )}`;
  }
}

function EnvironmentNotice(props: {
  readonly environmentId: EnvironmentId;
  readonly reason: "indexing" | "failed" | "outdated";
}) {
  const gt = useGT();
  const label = useEnvironment(props.environmentId)?.label ?? props.environmentId;
  return (
    <p className="px-1 text-2xs text-muted-foreground">
      {props.reason === "indexing"
        ? gt`${{ label }} is still reading its history, so older references may be missing.`
        : props.reason === "failed"
          ? gt`References from ${{ label }} could not be read.`
          : gt`${{ label }} runs an older version that does not record references.`}
    </p>
  );
}

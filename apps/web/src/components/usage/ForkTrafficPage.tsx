import { useAtomValue } from "@effect/atom-react";
import {
  formatForkTrafficBytes,
  sortForkTrafficEnvironments,
  type ForkTrafficBytes,
  type ForkTrafficReceived,
  type ForkTrafficSnapshot,
} from "@t3tools/client-runtime/fork-socket-traffic";
import type { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import type { TimestampFormat } from "@t3tools/contracts/settings";
import { T, useGT, useLocale, useMessages } from "gt-react";
import {
  createContext,
  use,
  useEffect,
  useEffectEvent,
  useState,
  useRef,
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from "react";

import { isCommandPaletteOpen } from "../../commandPaletteBus";
import { isModelPickerOpen } from "../../modelPickerVisibility";
import { environmentCatalog } from "../../connection/catalog";
import {
  forkDesktopTrafficAvailable,
  forkTrafficCounter,
  forkTrafficHistory,
} from "../../connection/forkTraffic";
import type { TrafficHistoryRead } from "../../connection/forkTrafficHistory";
import { type Filters, safeId, oldestBucket } from "../../connection/forkTrafficHistoryModel";
import { environmentProjects } from "../../state/projects";
import { PROVIDER_PRESENTATION, PROVIDER_ORDER } from "./usageProviders";
import { ForkTrafficOverview, type ChartGroup, type TableGroup } from "./ForkTrafficOverview";
import { RefreshIcon } from "../ui/refresh-icon";
import { Button } from "../ui/button";
import { Select, SelectItem, SelectPopup, SelectTrigger, SelectValue } from "../ui/select";
import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbSeparator,
} from "../WorkspaceBreadcrumb";
import { formatDayShort, makeWindow } from "@t3tools/shared/usageFormat";
import { primaryServerKeybindingsAtom } from "../../state/server";
import { usePrimarySettings } from "../../hooks/useSettings";
import { textDirection } from "../../textDirection";
import { formatDateTimeTimestamp } from "../../timestampFormat";
import { AppRouteModalClose } from "../AppRouteModal";
import { ScrollArea } from "../ui/scroll-area";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { WorkspacePageContainer } from "../WorkspacePageContainer";
import {
  METRIC_OPTIONS,
  WINDOW_OPTIONS,
  resolveUsageShortcut,
  type UsageMetric,
} from "./usageShortcuts";
import {
  readUsagePagePreferences,
  saveUsagePagePreferences,
  type UsagePagePreferences,
} from "./usagePagePreferences";

/** Presentation capability; transport measurement remains independently desktop-gated. */
export const ForkTrafficCapability = createContext(forkDesktopTrafficAvailable);
export const ForkTrafficHistorySource = createContext<Pick<
  NonNullable<typeof forkTrafficHistory>,
  "read"
> | null>(forkTrafficHistory);

type UsagePreferenceState = readonly [
  UsagePagePreferences,
  Dispatch<SetStateAction<UsagePagePreferences>>,
];
const ForkUsagePreferences = createContext<UsagePreferenceState | null>(null);

export function useForkUsagePrefs(): UsagePreferenceState {
  const state = use(ForkUsagePreferences);
  if (state === null) throw new Error("Usage preferences require the Usage page");
  return state;
}

/** Switches pane ownership, so Traffic never mounts the server usage readers. */
export function ForkUsageTrafficSwitch({
  renderMetrics,
  renderTraffic,
}: {
  readonly renderMetrics: (openTraffic: (() => void) | undefined) => ReactNode;
  readonly renderTraffic: (onMetric: (metric: UsageMetric) => void) => ReactNode;
}) {
  const desktop = use(ForkTrafficCapability);
  const [traffic, setTraffic] = useState(false);
  const [preferences, setPreferences] = useState(readUsagePagePreferences);
  const returnToMetric = (metric: UsageMetric) => {
    setPreferences((current) => ({ ...current, metric }));
    saveUsagePagePreferences({ metric });
    setTraffic(false);
  };
  // The pane switch survives either pane's unmount, even when persistence fails.
  return (
    <ForkUsagePreferences value={[preferences, setPreferences]}>
      {desktop && traffic
        ? renderTraffic(returnToMetric)
        : renderMetrics(desktop ? () => setTraffic(true) : undefined)}
    </ForkUsagePreferences>
  );
}

export function ForkUsageTrafficPage({
  actionsRef,
  renderMetrics,
}: {
  readonly actionsRef: RefObject<DialogPrimitive.Root.Actions | null>;
  readonly renderMetrics: (openTraffic: (() => void) | undefined) => ReactNode;
}) {
  return (
    <ForkUsageTrafficSwitch
      renderMetrics={renderMetrics}
      renderTraffic={(onMetric) => <ForkTrafficPage actionsRef={actionsRef} onMetric={onMetric} />}
    />
  );
}

function TrafficValue({ bytes }: { readonly bytes: bigint }) {
  const locale = useLocale();
  const exact = new Intl.NumberFormat(locale).format(bytes);
  return (
    <span className="inline-flex flex-col tabular-nums">
      <span>{formatForkTrafficBytes(bytes, locale)}</span>
      {bytes >= 1024n ? (
        <span className="text-xs font-normal text-muted-foreground">{exact} B</span>
      ) : null}
    </span>
  );
}

function TrafficRow({
  name,
  bytes,
  breakdown,
}: {
  readonly name: string;
  readonly bytes: ForkTrafficBytes;
  readonly breakdown: ForkTrafficReceived;
}) {
  return (
    <tr className="border-t">
      <th scope="row" className="py-2 pe-4 text-start font-normal break-all">
        {name}
      </th>
      <td className="py-2 pe-4 text-end">
        <TrafficValue bytes={bytes.received} />
      </td>
      <td className="py-2 pe-4 text-end">
        <TrafficValue bytes={bytes.sent} />
      </td>
      <td className="py-2 pe-4 text-end">
        <TrafficValue bytes={bytes.received + bytes.sent} />
      </td>
      {(
        ["onDemand", "backgroundOnly", "prefetch", "otherRpc", "unclassified", "http"] as const
      ).map((category) => (
        <td key={category} className="py-2 pe-4 text-end">
          <TrafficValue bytes={breakdown[category]} />
        </td>
      ))}
    </tr>
  );
}

export function ForkTrafficSummary({
  snapshot,
  environmentLabels,
  timestampFormat,
}: {
  readonly snapshot: ForkTrafficSnapshot;
  readonly environmentLabels: ReadonlyMap<string, string>;
  readonly timestampFormat: TimestampFormat;
}) {
  const gt = useGT();
  const since = formatDateTimeTimestamp(new Date(snapshot.since).toISOString(), timestampFormat);
  const rows = sortForkTrafficEnvironments(snapshot.environments);
  const receivedByEnvironment = new Map(
    snapshot.received.environments.map((entry) => [entry.environmentId, entry]),
  );
  return (
    <section className="space-y-5">
      <div className="space-y-2">
        <h2 className="text-xl font-semibold">
          <T>Traffic</T>
        </h2>
        <p className="text-sm text-muted-foreground">
          {gt`This desktop window since ${{ since }}.`}
        </p>
        <p className="text-sm text-muted-foreground">
          <T>
            For environments other than the primary connection: RPC WebSocket payload bytes before
            compression and after decompression, plus completed, consumed thread HTTP snapshot and
            history response bodies after decompression. Sent bytes are submitted to the socket, not
            confirmed delivered, and are not classified. Other HTTP, media, partial or redirected
            HTTP responses, TLS, network and OS overhead, and other windows are not counted.
          </T>
        </p>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">
            <T>Received</T>
          </p>
          <p className="mt-1 text-2xl font-semibold">
            <TrafficValue bytes={snapshot.total.received} />
          </p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">
            <T>Sent (unclassified)</T>
          </p>
          <p className="mt-1 text-2xl font-semibold">
            <TrafficValue bytes={snapshot.total.sent} />
          </p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-sm text-muted-foreground">
            <T>Total</T>
          </p>
          <p className="mt-1 text-2xl font-semibold">
            <TrafficValue bytes={snapshot.total.received + snapshot.total.sent} />
          </p>
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        <T>
          Received breakdown: thread data loaded on request or shared by an ordinary reader, live
          updates held only by keep-alive, other thread prefetch, other RPC, and mixed or
          unclassified data. HTTP is a subset of received, not an additional total.
        </T>
      </p>
      {rows.length === 0 && snapshot.other.received + snapshot.other.sent === 0n ? (
        <p className="text-sm text-muted-foreground">
          <T>No measured traffic from other environments has been recorded in this window yet.</T>
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label={gt`Traffic by environment`} className="w-full text-sm">
            <thead>
              <tr className="text-muted-foreground">
                <th scope="col" className="pb-2 pe-4 text-start">
                  <T>Environment</T>
                </th>
                <th scope="col" className="pb-2 pe-4 text-end">
                  <T>Received</T>
                </th>
                <th scope="col" className="pb-2 pe-4 text-end">
                  <T>Sent (unclassified)</T>
                </th>
                <th scope="col" className="pb-2 pe-4 text-end">
                  <T>Total</T>
                </th>
                <th scope="col" className="pb-2 pe-4 text-end">
                  <T>Thread data on request / shared</T>
                </th>
                <th scope="col" className="pb-2 pe-4 text-end">
                  <T>Background-only live updates</T>
                </th>
                <th scope="col" className="pb-2 pe-4 text-end">
                  <T>Other thread prefetch</T>
                </th>
                <th scope="col" className="pb-2 pe-4 text-end">
                  <T>Other RPC</T>
                </th>
                <th scope="col" className="pb-2 pe-4 text-end">
                  <T>Mixed / unclassified</T>
                </th>
                <th scope="col" className="pb-2 text-end">
                  <T>Of received: HTTP</T>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((entry) => {
                const breakdown = receivedByEnvironment.get(entry.environmentId);
                return breakdown === undefined ? null : (
                  <TrafficRow
                    key={entry.environmentId}
                    name={environmentLabels.get(entry.environmentId) ?? entry.environmentId}
                    bytes={entry}
                    breakdown={breakdown}
                  />
                );
              })}
              {snapshot.other.received + snapshot.other.sent > 0n ? (
                <TrafficRow
                  name={gt`Other environments`}
                  bytes={snapshot.other}
                  breakdown={snapshot.received.other}
                />
              ) : null}
            </tbody>
            <tfoot>
              <TrafficRow
                name={gt`All environments`}
                bytes={snapshot.total}
                breakdown={snapshot.received.total}
              />
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

function ForkTrafficPage({
  onMetric,
  actionsRef,
}: {
  readonly onMetric: (metric: UsageMetric) => void;
  readonly actionsRef: RefObject<DialogPrimitive.Root.Actions | null>;
}) {
  const gt = useGT();
  const locale = useLocale();
  const m = useMessages();
  const [preferences, setPreferences] = useForkUsagePrefs();
  const { windowDays } = preferences;
  const source = use(ForkTrafficHistorySource);
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const catalog = useAtomValue(environmentCatalog.catalogValueAtom);
  const projects = useAtomValue(environmentProjects.projectsAtom);
  const timestampFormat = usePrimarySettings((settings) => settings.timestampFormat);
  const [filters, setFilters] = useState<Filters>({});
  // The overview can unmount while a new period loads or history is unavailable.
  const [chartGroup, setChartGroup] = useState<ChartGroup>("activity");
  const [tableGroup, setTableGroup] = useState<TableGroup>("machine");
  const [history, setHistory] = useState<{
    days: typeof windowDays;
    result: TrafficHistoryRead;
  } | null>(null);
  const [historyError, setHistoryError] = useState(false);
  const fallback = !source || historyError;
  const [refreshing, setRefreshing] = useState(false);
  const [snapshot, setSnapshot] = useState(forkTrafficCounter.snapshot);
  const [readAt, setReadAt] = useState(() => Date.now());
  const readNow = useRef<() => void>(() => undefined);
  const selectPeriod = (days: UsagePagePreferences["windowDays"]) => {
    setPreferences((current) => ({ ...current, windowDays: days }));
    saveUsagePagePreferences({ windowDays: days });
  };

  // A single local read in flight. Changing period or closing the pane invalidates older replies.
  // Local counters continue in the renderer; the pane never opens usage or history RPCs.
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- read the local history periodically only while Traffic is visible
  useEffect(() => {
    let cancelled = false;
    let inFlight = false;
    const read = () => {
      setSnapshot(forkTrafficCounter.snapshot());
      setReadAt(Date.now());
      if (!source || inFlight) return;
      inFlight = true;
      setRefreshing(true);
      void source
        .read(windowDays)
        .then(
          (result) => {
            if (!cancelled) {
              setHistory({ days: windowDays, result });
              setHistoryError(false);
            }
          },
          () => {
            if (!cancelled) setHistoryError(true);
          },
        )
        .finally(() => {
          inFlight = false;
          if (!cancelled) setRefreshing(false);
        });
    };
    readNow.current = read;
    read();
    const timerId = window.setInterval(read, 3_000);
    return () => {
      cancelled = true;
      window.clearInterval(timerId);
      readNow.current = () => undefined;
    };
  }, [source, windowDays]);

  const onUsageKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.isComposing ||
      event.keyCode === 229 ||
      isCommandPaletteOpen() ||
      isModelPickerOpen()
    )
      return;
    const command = resolveUsageShortcut(event, keybindings);
    if (command === "usage.open") {
      event.preventDefault();
      event.stopPropagation();
      actionsRef.current?.close();
      return;
    }
    const option = METRIC_OPTIONS.find((candidate) => candidate.command === command);
    const period = WINDOW_OPTIONS.find((candidate) => candidate.command === command);
    if (!option && (!period || fallback)) return;
    event.preventDefault();
    event.stopPropagation();
    if (option) onMetric(option.value);
    if (period && !fallback) selectPeriod(period.days);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- usage route owns keyboard shortcuts while its traffic pane is active
  useEffect(() => {
    window.addEventListener("keydown", onUsageKeyDown, true);
    return () => window.removeEventListener("keydown", onUsageKeyDown, true);
  }, []);

  const environmentLabels = new Map<string, string>();
  for (const [id, entry] of catalog.entries) environmentLabels.set(id, entry.target.label);
  const projectLabels = new Map<string, { project: string; machine: string }>();
  for (const project of projects) {
    const environment = safeId(project.environmentId);
    const id = safeId(project.id);
    if (environment && id)
      projectLabels.set(`${environment}/${id}`, {
        project: project.title,
        machine: environmentLabels.get(environment) ?? environment,
      });
  }
  const shown = history?.days === windowDays ? history.result : null;
  const machines = new Set<string>();
  for (const [id, entry] of catalog.entries)
    if (entry.target._tag !== "PrimaryConnectionTarget" && safeId(id)) machines.add(id);
  for (const bucket of shown?.buckets ?? [])
    for (const row of bucket.rows) if (safeId(row.machine)) machines.add(row.machine);
  if (filters.machine) machines.add(filters.machine);
  const selectedHarness = PROVIDER_ORDER.find((provider) => provider === filters.harness);
  const dataNow = shown?.updatedAt ?? readAt;
  const selectedWindow = makeWindow(
    windowDays,
    new Date(dataNow),
    windowDays === 1 ? "hour" : "day",
  );
  const periodLabel =
    windowDays === 1
      ? gt`${{ start: formatDateTimeTimestamp(new Date(oldestBucket(dataNow, "hour")).toISOString(), timestampFormat) }} to ${{ end: formatDateTimeTimestamp(new Date(dataNow).toISOString(), timestampFormat) }}`
      : gt`${{ start: formatDayShort(selectedWindow.sinceDay, locale) }} to ${{ end: formatDayShort(selectedWindow.untilDay, locale) }}`;
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="@container/usage-header flex min-h-12 shrink-0 flex-wrap items-center gap-1 border-b ps-5 pe-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2 py-2">
          <WorkspaceBreadcrumb ariaLabel={gt`Usage breadcrumb`}>
            <WorkspaceBreadcrumbItem>
              <h1>
                <T>Usage</T>
              </h1>
            </WorkspaceBreadcrumbItem>
            <WorkspaceBreadcrumbSeparator />
            <WorkspaceBreadcrumbItem className="min-w-10 shrink">
              <Select
                value={fallback ? "" : (filters.machine ?? "")}
                disabled={fallback}
                onValueChange={(value) => {
                  setFilters((current) => {
                    const { machine: _old, ...rest } = current;
                    return value ? { ...rest, machine: value } : rest;
                  });
                }}
              >
                <SelectTrigger
                  aria-label={gt`Traffic environment`}
                  size="compact"
                  variant="ghost"
                  className="w-auto min-w-0 max-w-36"
                >
                  <SelectValue>
                    {!fallback && filters.machine ? (
                      <bdi
                        dir={textDirection(
                          environmentLabels.get(filters.machine) ?? filters.machine,
                        )}
                      >
                        {environmentLabels.get(filters.machine) ?? filters.machine}
                      </bdi>
                    ) : (
                      gt`All environments`
                    )}
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup alignItemWithTrigger={false}>
                  <SelectItem value="">{gt`All environments`}</SelectItem>
                  {[...machines].map((id) => (
                    <SelectItem key={id} value={id}>
                      <bdi dir={textDirection(environmentLabels.get(id) ?? id)}>
                        {environmentLabels.get(id) ?? id}
                      </bdi>
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </WorkspaceBreadcrumbItem>
            <WorkspaceBreadcrumbSeparator />
            <WorkspaceBreadcrumbItem className="min-w-10 shrink" current>
              <Select
                value={fallback ? "" : (filters.harness ?? "")}
                disabled={fallback}
                onValueChange={(value) => {
                  setFilters((current) => {
                    const { harness: _old, ...rest } = current;
                    return value ? { ...rest, harness: value } : rest;
                  });
                }}
              >
                <SelectTrigger
                  aria-label={gt`Traffic harness`}
                  size="compact"
                  variant="ghost"
                  className="w-auto min-w-0 max-w-36"
                >
                  <SelectValue>
                    {!fallback && selectedHarness
                      ? PROVIDER_PRESENTATION[selectedHarness].label
                      : gt`All harnesses`}
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup alignItemWithTrigger={false}>
                  <SelectItem value="">{gt`All harnesses`}</SelectItem>
                  {PROVIDER_ORDER.map((provider) => (
                    <SelectItem key={provider} value={provider}>
                      {PROVIDER_PRESENTATION[provider].label}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <span className="hidden min-w-0 truncate text-xs text-muted-foreground @7xl/usage-header:block">
            {fallback ? gt`Current window only` : periodLabel}
          </span>
          <div className="ms-auto hidden shrink-0 flex-wrap items-center justify-end gap-2 @4xl/usage-header:flex">
            {!fallback ? (
              <ToggleGroup
                aria-label={gt`Usage period`}
                variant="segmented"
                value={[String(windowDays)]}
                onValueChange={(next) => {
                  const option = WINDOW_OPTIONS.find(
                    (candidate) => String(candidate.days) === next[0],
                  );
                  if (option) selectPeriod(option.days);
                }}
              >
                {WINDOW_OPTIONS.map((option) => (
                  <Toggle
                    key={option.days}
                    value={String(option.days)}
                    title={
                      option.days === 1 ? gt`Current and previous 23 hourly buckets` : undefined
                    }
                  >
                    {m(option.label)}
                  </Toggle>
                ))}
              </ToggleGroup>
            ) : null}
            <ToggleGroup
              aria-label={gt`Usage metric`}
              variant="segmented"
              value={["traffic"]}
              onValueChange={(next) => {
                const option = METRIC_OPTIONS.find((candidate) => candidate.value === next[0]);
                if (option) onMetric(option.value);
              }}
            >
              {METRIC_OPTIONS.map((option) => (
                <Toggle key={option.value} value={option.value}>
                  {m(option.label)}
                </Toggle>
              ))}
              <Toggle value="traffic">
                <T>Traffic</T>
              </Toggle>
            </ToggleGroup>
            <Button
              onClick={() => readNow.current()}
              aria-label={gt`Refresh traffic`}
              aria-busy={refreshing}
              disabled={refreshing}
              size="icon-sm"
              variant="ghost"
            >
              <RefreshIcon size="sm" refreshing={refreshing} />
            </Button>
          </div>
          <div className="ms-auto flex shrink-0 items-center gap-1 @4xl/usage-header:hidden">
            {!fallback ? (
              <Select
                value={String(windowDays)}
                onValueChange={(value) => {
                  const option = WINDOW_OPTIONS.find(
                    (candidate) => String(candidate.days) === value,
                  );
                  if (option) selectPeriod(option.days);
                }}
              >
                <SelectTrigger
                  aria-label={gt`Usage period`}
                  size="compact"
                  variant="ghost"
                  className="w-auto min-w-0"
                >
                  <SelectValue>
                    {m(WINDOW_OPTIONS.find((option) => option.days === windowDays)!.label)}
                  </SelectValue>
                </SelectTrigger>
                <SelectPopup align="end" alignItemWithTrigger={false}>
                  {WINDOW_OPTIONS.map((option) => (
                    <SelectItem key={option.days} value={String(option.days)}>
                      {m(option.label)}
                    </SelectItem>
                  ))}
                </SelectPopup>
              </Select>
            ) : null}
            <Select<UsageMetric | "traffic">
              value="traffic"
              onValueChange={(value) => {
                if (value !== null && value !== "traffic") onMetric(value);
              }}
            >
              <SelectTrigger
                aria-label={gt`Usage metric`}
                size="compact"
                variant="ghost"
                className="w-auto min-w-0"
              >
                <SelectValue>{gt`Traffic`}</SelectValue>
              </SelectTrigger>
              <SelectPopup align="end" alignItemWithTrigger={false}>
                {METRIC_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {m(option.label)}
                  </SelectItem>
                ))}
                <SelectItem value="traffic">
                  <T>Traffic</T>
                </SelectItem>
              </SelectPopup>
            </Select>
            <Button
              onClick={() => readNow.current()}
              aria-label={gt`Refresh traffic`}
              aria-busy={refreshing}
              disabled={refreshing}
              size="icon-sm"
              variant="ghost"
            >
              <RefreshIcon size="sm" refreshing={refreshing} />
            </Button>
          </div>
        </div>
        <AppRouteModalClose />
      </header>
      <div className="min-h-0 min-w-0 flex-1">
        <ScrollArea observeContent>
          <WorkspacePageContainer width="wide">
            {fallback ? (
              <p role="status" className="text-sm text-destructive">
                <T>
                  Local traffic history is unavailable. Showing unfiltered current-window counters;
                  historical periods and filters do not apply.
                </T>
              </p>
            ) : null}
            {source && !historyError ? (
              shown ? (
                <>
                  <h2 className="sr-only">
                    <T>Traffic</T>
                  </h2>
                  <ForkTrafficOverview
                    buckets={shown.buckets}
                    days={windowDays}
                    updatedAt={shown.updatedAt}
                    incomplete={shown.incomplete}
                    filters={filters}
                    machineLabels={environmentLabels}
                    projectLabels={projectLabels}
                    timestampFormat={timestampFormat}
                    chartGroup={chartGroup}
                    tableGroup={tableGroup}
                    onChartGroupChange={setChartGroup}
                    onTableGroupChange={setTableGroup}
                  />
                </>
              ) : (
                <>
                  <h2 className="sr-only">
                    <T>Traffic</T>
                  </h2>
                  <p aria-live="polite" className="text-sm text-muted-foreground">
                    <T>Reading local traffic history…</T>
                  </p>
                </>
              )
            ) : (
              <ForkTrafficSummary
                snapshot={snapshot}
                environmentLabels={environmentLabels}
                timestampFormat={timestampFormat}
              />
            )}
          </WorkspacePageContainer>
        </ScrollArea>
      </div>
    </div>
  );
}

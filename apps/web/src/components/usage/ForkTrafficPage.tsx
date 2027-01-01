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
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from "react";

import { isCommandPaletteOpen } from "../../commandPaletteBus";
import { isModelPickerOpen } from "../../modelPickerVisibility";
import { environmentCatalog } from "../../connection/catalog";
import { forkDesktopTrafficAvailable, forkTrafficCounter } from "../../connection/forkTraffic";
import { primaryServerKeybindingsAtom } from "../../state/server";
import { usePrimarySettings } from "../../hooks/useSettings";
import { formatDateTimeTimestamp } from "../../timestampFormat";
import { AppRouteModalClose } from "../AppRouteModal";
import { ScrollArea } from "../ui/scroll-area";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { WorkspacePageContainer } from "../WorkspacePageContainer";
import { METRIC_OPTIONS, resolveUsageShortcut, type UsageMetric } from "./usageShortcuts";
import {
  readUsagePagePreferences,
  saveUsagePagePreferences,
  type UsagePagePreferences,
} from "./usagePagePreferences";

/** Presentation capability; transport measurement remains independently desktop-gated. */
export const ForkTrafficCapability = createContext(forkDesktopTrafficAvailable);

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
  const m = useMessages();
  const keybindings = useAtomValue(primaryServerKeybindingsAtom);
  const catalog = useAtomValue(environmentCatalog.catalogValueAtom);
  const timestampFormat = usePrimarySettings((settings) => settings.timestampFormat);
  const [snapshot, setSnapshot] = useState(forkTrafficCounter.snapshot);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- sample local totals only while this page is mounted, not for each WebSocket frame
  useEffect(() => {
    const timerId = window.setInterval(() => setSnapshot(forkTrafficCounter.snapshot()), 1_000);
    return () => window.clearInterval(timerId);
  }, []);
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
    if (option === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    onMetric(option.value);
  });
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- usage route owns keyboard shortcuts while its traffic pane is active
  useEffect(() => {
    window.addEventListener("keydown", onUsageKeyDown, true);
    return () => window.removeEventListener("keydown", onUsageKeyDown, true);
  }, []);
  const environmentLabels = new Map<string, string>();
  for (const [id, entry] of catalog.entries) environmentLabels.set(id, entry.target.label);
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <header className="flex min-h-12 shrink-0 flex-wrap items-center gap-2 border-b ps-5 pe-2">
        <h1 className="me-auto">
          <T>Usage</T>
        </h1>
        <ToggleGroup
          aria-label={gt`Usage metric`}
          variant="segmented"
          value={["traffic"]}
          onValueChange={(next) => {
            const option = METRIC_OPTIONS.find((candidate) => candidate.value === next[0]);
            if (option !== undefined) onMetric(option.value);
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
        <AppRouteModalClose />
      </header>
      <div className="min-h-0 min-w-0 flex-1">
        <ScrollArea observeContent>
          <WorkspacePageContainer width="wide">
            <ForkTrafficSummary
              snapshot={snapshot}
              environmentLabels={environmentLabels}
              timestampFormat={timestampFormat}
            />
          </WorkspacePageContainer>
        </ScrollArea>
      </div>
    </div>
  );
}

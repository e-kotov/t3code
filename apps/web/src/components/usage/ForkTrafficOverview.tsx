import { formatForkTrafficBytes } from "@t3tools/client-runtime/fork-socket-traffic";
import type { TimestampFormat } from "@t3tools/contracts/settings";
import type { UsageProviderKind } from "@t3tools/contracts/usage";
import { formatPercent } from "@t3tools/shared/usageFormat";
import { T, useGT, useLocale } from "gt-react";
import {
  addCounts,
  bucketStart,
  DAY,
  emptyCounts,
  HOUR,
  matchTrafficRow,
  MIXED,
  oldestBucket,
  OVERFLOW,
  UNKNOWN,
  type Bucket,
  type Counts,
  type Dimension,
  type Filters,
  type Resolution,
} from "../../connection/forkTrafficHistoryModel";
import { textDirection, textDirectionIsolate, POP_DIRECTIONAL_ISOLATE } from "../../textDirection";
import { formatDateTimeTimestamp, formatFullTimestamp } from "../../timestampFormat";
import { Toggle, ToggleGroup } from "../ui/toggle-group";
import { PROVIDER_PRESENTATION } from "./usageProviders";
import { ForkTrafficChart, type TrafficSeries } from "./ForkTrafficChart";
import { UsageShareBar } from "./UsageShareBar";

const ACTIVITY_COLORS = {
  backgroundOnly: "#2457d6",
  onDemand: "#7d91b7",
  prefetch: "#39baca",
  otherRpc: "#a1a1aa",
  unclassified: "#e5a84c",
} as const;
const ACTIVITY_ORDER = [
  "backgroundOnly",
  "onDemand",
  "prefetch",
  "otherRpc",
  "unclassified",
] as const;
const GROUP_COLORS = [
  "#2457d6",
  "#7d91b7",
  "#39baca",
  "#8c7bd1",
  "#d97757",
  "#4d9f8a",
  "#be62bb",
  "#a1a1aa",
];
export type ChartGroup = Dimension | "activity";
export type TableGroup = Dimension | "time";
type GroupRow = { key: string; counts: Counts };

function addRow(map: Map<string, Counts>, key: string, counts: Counts) {
  let dest = map.get(key);
  if (!dest) {
    dest = emptyCounts();
    map.set(key, dest);
  }
  addCounts(dest, counts);
}
function sorted(map: ReadonlyMap<string, Counts>): GroupRow[] {
  return [...map]
    .map(([key, counts]) => ({ key, counts }))
    .sort((a, b) =>
      a.counts.received === b.counts.received
        ? a.key.localeCompare(b.key)
        : a.counts.received > b.counts.received
          ? -1
          : 1,
    );
}
function summarizeTraffic(buckets: readonly Bucket[], filters: Filters) {
  const total = emptyCounts();
  const unattributed = emptyCounts();
  const groups = {
    machine: new Map<string, Counts>(),
    harness: new Map<string, Counts>(),
    project: new Map<string, Counts>(),
    time: new Map<string, Counts>(),
  };
  const perPeriod = new Map<
    number,
    {
      total: Counts;
      machine: Map<string, Counts>;
      harness: Map<string, Counts>;
      project: Map<string, Counts>;
    }
  >();
  for (const bucket of buckets) {
    const period = {
      total: emptyCounts(),
      machine: new Map<string, Counts>(),
      harness: new Map<string, Counts>(),
      project: new Map<string, Counts>(),
    };
    perPeriod.set(bucket.start, period);
    for (const row of bucket.rows) {
      const match = matchTrafficRow(row, filters);
      if (match === "excluded") continue;
      if (match === "unattributed") {
        addCounts(unattributed, row.counts);
        continue;
      }
      addCounts(total, row.counts);
      addCounts(period.total, row.counts);
      addRow(groups.time, String(bucket.start), row.counts);
      for (const group of ["machine", "harness", "project"] as const) {
        const key = row.machine === OVERFLOW ? OVERFLOW : row[group];
        addRow(groups[group], key, row.counts);
        addRow(period[group], key, row.counts);
      }
    }
  }
  return { total, unattributed, groups, perPeriod };
}
function bytesShare(value: bigint, total: bigint) {
  return total === 0n ? 0 : Number(value) / Number(total);
}
const isHarness = (key: string): key is UsageProviderKind =>
  Object.hasOwn(PROVIDER_PRESENTATION, key);

export function ForkTrafficOverview({
  buckets,
  days,
  updatedAt,
  incomplete,
  filters,
  machineLabels,
  projectLabels,
  timestampFormat,
  chartGroup,
  tableGroup,
  onChartGroupChange,
  onTableGroupChange,
}: {
  readonly buckets: readonly Bucket[];
  readonly days: 1 | 7 | 30 | 90;
  readonly updatedAt: number;
  readonly incomplete: boolean;
  readonly filters: Filters;
  readonly machineLabels: ReadonlyMap<string, string>;
  readonly projectLabels: ReadonlyMap<string, { project: string; machine: string }>;
  readonly timestampFormat: TimestampFormat;
  readonly chartGroup: ChartGroup;
  readonly tableGroup: TableGroup;
  readonly onChartGroupChange: (group: ChartGroup) => void;
  readonly onTableGroupChange: (group: TableGroup) => void;
}) {
  const gt = useGT();
  const locale = useLocale();
  const activityLabels = {
    backgroundOnly: gt`Background-only live updates`,
    onDemand: gt`Thread data on demand / shared`,
    prefetch: gt`Other thread prefetch`,
    otherRpc: gt`Other RPC`,
    unclassified: gt`Mixed / unclassified`,
  };
  const bytes = (value: bigint) => formatForkTrafficBytes(value, locale);
  const numberBytes = (value: number) => bytes(BigInt(Math.round(value)));
  const percentage = (value: bigint, total: bigint) =>
    formatPercent(bytesShare(value, total), 0, locale);
  const isolate = (name: string) =>
    `${textDirectionIsolate(name)}${name}${POP_DIRECTIONAL_ISOLATE}`;
  const label = (group: Dimension, key: string): string => {
    if (key === OVERFLOW) return gt`Other / overflow`;
    if (key === UNKNOWN) return gt`Unattributed / shared`;
    if (key === MIXED) return gt`Mixed harnesses`;
    if (group === "machine") return isolate(machineLabels.get(key) ?? key);
    if (group === "project") {
      const known = projectLabels.get(key);
      if (known) return `${isolate(known.project)} · ${isolate(known.machine)}`;
      return gt`Unavailable project ${{ id: isolate(key.split("/").at(-1)?.slice(-8) ?? key) }} · ${{ machine: isolate(machineLabels.get(key.split("/")[0] ?? "") ?? key.split("/")[0] ?? "") }}`;
    }
    return isHarness(key) ? PROVIDER_PRESENTATION[key].label : gt`Unattributed harness`;
  };
  const renderLabel = (group: Dimension, key: string) => {
    const known = group === "project" ? projectLabels.get(key) : undefined;
    if (known)
      return (
        <>
          <bdi dir={textDirection(known.project)}>{known.project}</bdi> ·{" "}
          <bdi dir={textDirection(known.machine)}>{known.machine}</bdi>
        </>
      );
    if (group === "machine" && key !== UNKNOWN && key !== OVERFLOW && key !== MIXED)
      return (
        <bdi dir={textDirection(machineLabels.get(key) ?? key)}>
          {machineLabels.get(key) ?? key}
        </bdi>
      );
    return label(group, key);
  };
  const color = (group: Dimension, key: string, index: number) =>
    key === UNKNOWN || key === OVERFLOW || key === MIXED
      ? "#a1a1aa"
      : group === "harness" && isHarness(key)
        ? PROVIDER_PRESENTATION[key].color
        : GROUP_COLORS[index % GROUP_COLORS.length]!;
  const resolution: Resolution = days === 1 ? "hour" : "day";
  const first = oldestBucket(updatedAt, resolution, days);
  const last = bucketStart(updatedAt, resolution);
  const step = resolution === "hour" ? HOUR : DAY;
  const starts = Array.from(
    { length: Math.floor((last - first) / step) + 1 },
    (_, i) => first + step * i,
  );
  const periodLabel = (start: number) => {
    const date = new Date(start);
    if (resolution === "hour") {
      // Preserve the zone abbreviation so repeated wall-clock hours remain distinct.
      const zone = new Intl.DateTimeFormat(undefined, { timeZoneName: "short" })
        .formatToParts(date)
        .find((part) => part.type === "timeZoneName")?.value;
      return `${formatDateTimeTimestamp(date.toISOString(), timestampFormat)} ${zone ?? ""}`.trim();
    }
    return new Intl.DateTimeFormat(locale, {
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    }).format(date);
  };
  const labels = starts.map(periodLabel);
  const { total, unattributed, groups, perPeriod } = summarizeTraffic(buckets, filters);
  const active = sorted(groups[chartGroup === "activity" ? "machine" : chartGroup]);
  const special = (row: GroupRow) =>
    row.key === UNKNOWN || row.key === OVERFLOW || row.key === MIXED;
  const top = [...active.filter((row) => !special(row)).slice(0, 8), ...active.filter(special)];
  const remaining = active.filter((row) => !top.includes(row));
  const series: TrafficSeries[] =
    chartGroup === "activity"
      ? ACTIVITY_ORDER.map((key) => ({
          key,
          label: activityLabels[key],
          color: ACTIVITY_COLORS[key],
          values: starts.map((start) =>
            perPeriod.has(start) ? perPeriod.get(start)!.total[key] : null,
          ),
        }))
      : top.map(({ key }, i) => ({
          key,
          label: label(chartGroup, key),
          color: color(chartGroup, key, i),
          values: starts.map((start) =>
            perPeriod.has(start)
              ? (perPeriod.get(start)?.[chartGroup].get(key)?.received ?? 0n)
              : null,
          ),
        }));
  if (chartGroup !== "activity" && remaining.length > 0)
    series.push({
      key: "chart-other",
      label: gt`Other groups`,
      color: "#a1a1aa",
      values: starts.map((start) =>
        perPeriod.has(start)
          ? remaining.reduce(
              (sum, row) => sum + (perPeriod.get(start)?.[chartGroup].get(row.key)?.received ?? 0n),
              0n,
            )
          : null,
      ),
    });
  const rows =
    tableGroup === "time"
      ? [...groups.time]
          .map(([key, counts]) => ({ key, counts }))
          .sort((a, b) => Number(b.key) - Number(a.key))
      : sorted(groups[tableGroup]);
  const peak = rows.reduce(
    (max, row) => (row.counts.received > max ? row.counts.received : max),
    0n,
  );
  const byHarness = sorted(groups.harness).filter((row) => row.counts.backgroundOnly > 0n);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <p>
          <T>Remote payload traffic recorded on this desktop. Only recorded data is shown.</T>
        </p>
        <p>{gt`Updated ${{ time: formatFullTimestamp(new Date(updatedAt).toISOString(), timestampFormat) }}`}</p>
      </div>
      {incomplete ? (
        <p role="status" className="text-sm text-destructive">
          <T>Some local traffic history could not be saved. Recent totals may be incomplete.</T>
        </p>
      ) : null}
      {unattributed.received + unattributed.sent > 0n ? (
        <p className="text-sm text-muted-foreground">{gt`${{ traffic: bytes(unattributed.received + unattributed.sent) }} of traffic may belong to your selected filters but cannot be attributed and is not included in the filtered chart and totals.`}</p>
      ) : null}
      <section className="grid gap-6 lg:grid-cols-[minmax(0,18rem)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h2 className="text-4xl font-semibold tabular-nums">{bytes(total.received)}</h2>
            <p className="text-xs text-muted-foreground">{gt`Received · ${{ sent: bytes(total.sent) }} sent`}</p>
          </div>
          {ACTIVITY_ORDER.map((key) => (
            <div key={key} className="flex min-w-0 flex-col gap-1">
              <dl className="flex items-baseline justify-between gap-3">
                <dt className="flex min-w-0 items-center gap-2 text-sm">
                  <span
                    aria-hidden
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: ACTIVITY_COLORS[key] }}
                  />
                  {activityLabels[key]}
                </dt>
                <dd className="shrink-0 text-sm font-medium tabular-nums">{bytes(total[key])}</dd>
              </dl>
              <p className="text-xs text-muted-foreground">{gt`${{ share: percentage(total[key], total.received) }} of received`}</p>
            </div>
          ))}
        </div>
        <div className="flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-medium">
              {resolution === "hour" ? gt`Hourly received traffic` : gt`Daily received traffic`}
            </h2>
            <ToggleGroup
              aria-label={gt`Traffic chart grouping`}
              variant="segmented"
              value={[chartGroup]}
              onValueChange={(next) => {
                const value = next[0];
                if (
                  value === "activity" ||
                  value === "machine" ||
                  value === "harness" ||
                  value === "project"
                )
                  onChartGroupChange(value);
              }}
            >
              <Toggle value="activity">
                <T>Activity</T>
              </Toggle>
              <Toggle value="machine">
                <T>Machine</T>
              </Toggle>
              <Toggle value="harness">
                <T>Harness</T>
              </Toggle>
              <Toggle value="project">
                <T>Project</T>
              </Toggle>
            </ToggleGroup>
          </div>
          {resolution === "hour" ? (
            <p className="text-xs text-muted-foreground">
              <T>Current partial hour and previous 23 hourly buckets.</T>
            </p>
          ) : null}
          <ForkTrafficChart
            title={gt`Received traffic over time`}
            labels={labels}
            series={series}
          />
          {chartGroup !== "activity" ? (
            <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
              {series.map((s) => (
                <span key={s.key} className="flex items-center gap-1.5">
                  <i className="size-2 rounded-full" style={{ backgroundColor: s.color }} />
                  {s.key === "chart-other" ? s.label : renderLabel(chartGroup, s.key)}
                </span>
              ))}
            </div>
          ) : null}
          {buckets.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              <T>No traffic has been recorded in this period yet.</T>
            </p>
          ) : null}
        </div>
      </section>
      <section className="flex flex-col gap-2">
        <h2 className="text-sm font-medium">
          <T>Totals</T>
        </h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 py-1 md:grid-cols-5">
          {(
            [
              [gt`Received`, total.received],
              [gt`Sent (unclassified)`, total.sent],
              [gt`Total traffic`, total.received + total.sent],
              [gt`Background sync`, total.backgroundOnly],
              [gt`Of received: HTTP`, total.http],
            ] as const
          ).map(([name, value]) => (
            <div key={name} className="flex min-w-0 flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{name}</dt>
              <dd className="text-base font-medium tabular-nums">{bytes(value)}</dd>
            </div>
          ))}
        </dl>
      </section>
      {total.received > 0n ? (
        <section className="grid gap-x-12 gap-y-8 lg:grid-cols-2">
          <UsageShareBar
            label={gt`Received by type`}
            segments={ACTIVITY_ORDER.map((key) => ({
              label: activityLabels[key],
              value: Number(total[key]),
              color: ACTIVITY_COLORS[key],
            }))}
            format={numberBytes}
          />
          <UsageShareBar
            label={gt`Background sync by harness`}
            segments={byHarness.map((row, i) => ({
              label: label("harness", row.key),
              value: Number(row.counts.backgroundOnly),
              color: color("harness", row.key, i),
            }))}
            format={numberBytes}
          />
        </section>
      ) : null}
      <section className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">
            <T>Breakdown</T>
          </h2>
          <ToggleGroup
            aria-label={gt`Traffic breakdown grouping`}
            variant="segmented"
            value={[tableGroup]}
            onValueChange={(next) => {
              const value = next[0];
              if (
                value === "machine" ||
                value === "harness" ||
                value === "project" ||
                value === "time"
              )
                onTableGroupChange(value);
            }}
          >
            <Toggle value="machine">
              <T>Machine</T>
            </Toggle>
            <Toggle value="harness">
              <T>Harness</T>
            </Toggle>
            <Toggle value="project">
              <T>Project</T>
            </Toggle>
            <Toggle value="time">{resolution === "hour" ? gt`Hour` : gt`Day`}</Toggle>
          </ToggleGroup>
        </div>
        <div className="overflow-x-auto">
          <table aria-label={gt`Traffic breakdown`} className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-right text-xs text-muted-foreground">
                <th className="py-2 pe-3 ps-2 text-start font-normal">#</th>
                <th className="w-full py-2 text-start font-normal">
                  {tableGroup === "time"
                    ? resolution === "hour"
                      ? gt`Hour`
                      : gt`Day`
                    : tableGroup === "machine"
                      ? gt`Machine`
                      : tableGroup === "harness"
                        ? gt`Harness`
                        : gt`Project`}
                </th>
                <th className="py-2 ps-6 font-normal whitespace-nowrap">
                  <T>Background sync</T>
                </th>
                <th className="py-2 ps-6 font-normal whitespace-nowrap">
                  <T>Received share</T>
                </th>
                <th className="py-2 ps-6 font-normal">
                  <T>Received</T>
                </th>
                {tableGroup === "machine" || tableGroup === "time" ? (
                  <th className="py-2 ps-6 pe-2 font-normal">
                    <T>Sent</T>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr
                  key={row.key}
                  className="border-b border-border/50 text-right text-muted-foreground tabular-nums"
                >
                  <td className="py-2.5 pe-3 ps-2 text-start text-xs">{i + 1}</td>
                  <th scope="row" className="py-2.5 text-start font-normal text-foreground">
                    {tableGroup === "time"
                      ? periodLabel(Number(row.key))
                      : renderLabel(tableGroup, row.key)}
                    {row.counts.received > 0n && peak > 0n ? (
                      <div className="mt-1.5 h-0.5 max-w-48">
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `max(0.5rem, ${bytesShare(row.counts.received, peak) * 100}%)`,
                            backgroundColor:
                              tableGroup === "time"
                                ? ACTIVITY_COLORS.backgroundOnly
                                : color(tableGroup, row.key, i),
                          }}
                        />
                      </div>
                    ) : null}
                  </th>
                  <td className="py-2.5 ps-6 text-foreground whitespace-nowrap">
                    {bytes(row.counts.backgroundOnly)}
                  </td>
                  <td className="py-2.5 ps-6 whitespace-nowrap">
                    {percentage(row.counts.received, total.received)}
                  </td>
                  <td className="py-2.5 ps-6 text-foreground whitespace-nowrap">
                    {bytes(row.counts.received)}
                  </td>
                  {tableGroup === "machine" || tableGroup === "time" ? (
                    <td className="py-2.5 ps-6 pe-2 whitespace-nowrap">{bytes(row.counts.sent)}</td>
                  ) : null}
                </tr>
              ))}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-muted-foreground">
                    <T>No recorded traffic for this selection.</T>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs text-muted-foreground">
        <T>
          Counts remote RPC payload bytes before compression and after decompression, and completed
          consumed thread HTTP bodies. HTTP is included in received, not additional. TLS, network
          and OS overhead, other HTTP and media are excluded. Sent traffic is unclassified by
          harness and project. Harness and project are associated with the last observed live thread
          projection when available, not an estimate of actual provider network use. Hourly history
          includes the current partial hour plus the previous 23 hourly buckets, not an exact
          rolling 24-hour total; daily history uses the recorded desktop calendar date. Changing
          time zones does not rebin old dates. Unrecorded periods appear empty.
        </T>
      </p>
    </div>
  );
}

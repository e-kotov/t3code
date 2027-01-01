import { useId, useState } from "react";
import { cn } from "../../lib/utils";
import { formatForkTrafficBytes } from "@t3tools/client-runtime/fork-socket-traffic";
import { useLocale, useGT } from "gt-react";

export type TrafficSeries = Readonly<{
  key: string;
  label: string;
  color: string;
  values: readonly (bigint | null)[];
}>;
type Point = { x: number; y: number };
const VIEW_WIDTH = 960;
const VIEW_HEIGHT = 260;
const PLOT_TOP = 8;

// Same monotone, independently layered area geometry as the Usage provider chart.
// Keep plotting values separate from the exact integer counters.
function curve(points: readonly Point[]): string {
  if (points.length === 0) return "";
  const first = points[0]!;
  if (points.length === 1) return `M${first.x},${first.y}`;
  const slopes = points.slice(1).map((p, i) => (p.y - points[i]!.y) / (p.x - points[i]!.x));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0]!;
    if (i === points.length - 1) return slopes[i - 1]!;
    const a = slopes[i - 1]!;
    const b = slopes[i]!;
    return a * b <= 0 ? 0 : (a + b) / 2;
  });
  for (let i = 0; i < slopes.length; i++) {
    const slope = slopes[i]!;
    if (slope === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      continue;
    }
    const a = tangents[i]! / slope;
    const b = tangents[i + 1]! / slope;
    const magnitude = a * a + b * b;
    if (magnitude > 9) {
      const scale = 3 / Math.sqrt(magnitude);
      tangents[i] = scale * a * slope;
      tangents[i + 1] = scale * b * slope;
    }
  }
  let path = `M${first.x},${first.y}`;
  for (let i = 0; i < points.length - 1; i++) {
    const from = points[i]!;
    const to = points[i + 1]!;
    const dx = (to.x - from.x) / 3;
    path += ` C${from.x + dx},${from.y + tangents[i]! * dx} ${to.x - dx},${to.y - tangents[i + 1]! * dx} ${to.x},${to.y}`;
  }
  return path;
}
export function ForkTrafficChart({
  series,
  labels,
  title,
}: {
  readonly series: readonly TrafficSeries[];
  readonly labels: readonly string[];
  readonly title: string;
}) {
  const locale = useLocale();
  const gt = useGT();
  const [focused, setFocused] = useState(false);
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const peak = Math.max(0, ...series.flatMap((s) => s.values.map(Number)));
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(1, peak / 4)));
  const step = Math.max(1, Math.ceil(peak / 4 / magnitude) * magnitude);
  const max = step * 4;
  const toY = (value: number) => VIEW_HEIGHT - (value / max) * (VIEW_HEIGHT - PLOT_TOP);
  const stepX = labels.length > 1 ? VIEW_WIDTH / (labels.length - 1) : 0;
  const hovered = hover === null ? null : Math.min(Math.max(0, hover), labels.length - 1);
  const paths = series.flatMap((s) => {
    const runs: Point[][] = [];
    let run: Point[] = [];
    for (const [i, value] of s.values.entries()) {
      if (value === null) {
        if (run.length) runs.push(run);
        run = [];
      } else {
        run.push({ x: i * stepX, y: toY(Number(value)) });
      }
    }
    if (run.length) runs.push(run);
    return runs.map((points, index) => {
      const first = points[0]!;
      const last = points.at(-1)!;
      const path = curve(points);
      return {
        key: `${s.key}:${index}`,
        color: s.color,
        path,
        area:
          points.length > 1 ? `${path} L${last.x},${VIEW_HEIGHT} L${first.x},${VIEW_HEIGHT} Z` : "",
        point: points.length === 1 ? first : null,
      };
    });
  });
  function handleMove(event: React.MouseEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    if (labels.length && bounds.width)
      setHover(Math.round(((event.clientX - bounds.left) / bounds.width) * (labels.length - 1)));
  }
  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-2">
        <div aria-hidden className="relative h-56 w-14 shrink-0">
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className="absolute right-0 -translate-y-1/2 text-3xs text-muted-foreground tabular-nums"
              style={{ top: `${(toY(step * i) / VIEW_HEIGHT) * 100}%` }}
            >
              {i === 0 ? "0" : formatForkTrafficBytes(BigInt(Math.round(i * step)), locale)}
            </span>
          ))}
        </div>
        <div
          className="relative h-56 min-w-0 flex-1 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          role="region"
          aria-label={gt`Inspect traffic chart with arrow keys`}
          tabIndex={0}
          onMouseMove={handleMove}
          onMouseLeave={() => {
            if (!focused) setHover(null);
          }}
          onFocus={() => {
            setFocused(true);
            setHover((value) => value ?? 0);
          }}
          onBlur={() => {
            setFocused(false);
            setHover(null);
          }}
          onKeyDown={(event) => {
            if (
              event.key !== "ArrowLeft" &&
              event.key !== "ArrowRight" &&
              event.key !== "Home" &&
              event.key !== "End"
            )
              return;
            event.preventDefault();
            setHover((value) =>
              event.key === "Home"
                ? 0
                : event.key === "End"
                  ? labels.length - 1
                  : Math.max(
                      0,
                      Math.min(
                        labels.length - 1,
                        (value ?? 0) + (event.key === "ArrowRight" ? 1 : -1),
                      ),
                    ),
            );
          }}
        >
          <svg
            className="h-full w-full"
            viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
            preserveAspectRatio="none"
            role="img"
            aria-labelledby={id}
          >
            <title id={id}>{title}</title>
            {[0, 1, 2, 3, 4].map((i) => (
              <line
                key={i}
                x1={0}
                x2={VIEW_WIDTH}
                y1={toY(step * i)}
                y2={toY(step * i)}
                className="text-border"
                stroke="currentColor"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            {paths.map(
              (s) => s.area && <path key={s.key} d={s.area} fill={s.color} fillOpacity={0.12} />,
            )}
            {paths.map((s) =>
              s.point ? (
                <circle key={s.key} cx={s.point.x} cy={s.point.y} r={3} fill={s.color} />
              ) : (
                <path
                  key={s.key}
                  d={s.path}
                  stroke={s.color}
                  strokeWidth={2}
                  fill="none"
                  vectorEffect="non-scaling-stroke"
                />
              ),
            )}
            {hovered === null || hovered < 0 ? null : (
              <line
                x1={hovered * stepX}
                x2={hovered * stepX}
                y1={PLOT_TOP}
                y2={VIEW_HEIGHT}
                stroke="currentColor"
                className="text-muted-foreground"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
          {hovered === null || hovered < 0 ? null : (
            <div
              aria-live={focused ? "polite" : "off"}
              className={cn(
                "surface-glass pointer-events-none absolute top-2 z-10 max-w-full rounded-xl border border-border/50 px-2.5 py-2 text-xs shadow-lg",
                hovered >= labels.length / 2 ? "left-2" : "right-2",
              )}
            >
              <p className="mb-1 text-muted-foreground">{labels[hovered]}</p>
              {series.map((s) => (
                <div key={s.key} className="flex items-center justify-between gap-3">
                  <span className="truncate text-muted-foreground">
                    <bdi>{s.label}</bdi>
                  </span>
                  <span className="shrink-0 tabular-nums">
                    {s.values[hovered] === null || s.values[hovered] === undefined
                      ? gt`Not recorded`
                      : formatForkTrafficBytes(s.values[hovered], locale)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
      <div
        aria-hidden
        className="flex justify-between pl-16 text-3xs text-muted-foreground uppercase"
      >
        <span>{labels[0]}</span>
        <span>{labels[Math.floor(labels.length / 2)]}</span>
        <span>{labels.at(-1)}</span>
      </div>
    </div>
  );
}

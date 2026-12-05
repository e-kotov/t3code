import { cn } from "../lib/utils";

export function CompactPaceMark({
  timeLeft,
  remaining,
}: {
  readonly timeLeft: number | null;
  readonly remaining: number;
}) {
  if (timeLeft === null) return null;
  return (
    <span
      aria-hidden
      data-pace-marker={timeLeft}
      className={cn(
        "pointer-events-none absolute -inset-y-px w-px -translate-x-1/2 rounded-full",
        timeLeft <= remaining ? "bg-background/45" : "bg-foreground/30",
      )}
      style={{ left: `clamp(0.5px, ${timeLeft}%, calc(100% - 0.5px))` }}
    />
  );
}

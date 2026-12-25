export function CompactPaceMark({ timeLeft }: { readonly timeLeft: number | null }) {
  if (timeLeft === null) return null;
  return (
    <span
      aria-hidden
      data-pace-marker={timeLeft}
      className="pointer-events-none absolute -inset-y-0.5 z-10 w-0.5 -translate-x-1/2 rounded-full bg-foreground ring-1 ring-popover"
      style={{ left: `clamp(1px, ${timeLeft}%, calc(100% - 1px))` }}
    />
  );
}

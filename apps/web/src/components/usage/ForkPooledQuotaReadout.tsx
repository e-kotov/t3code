import type { LimitPoolWindow } from "@t3tools/shared/usageLimits";
import { useGT } from "gt-react";
import { LockKeyholeIcon } from "lucide-react";

import { cn } from "../../lib/utils";
import {
  allQuotaMembersBlocked,
  positiveQuotaRemainder,
  quotaPercentLabel,
} from "../../usageCompact/quotaDisplay";

export function ForkAccountQuotaPercent({
  remaining,
  window,
  blockedBy,
  showUsed,
}: {
  readonly remaining: number;
  readonly window: Parameters<typeof positiveQuotaRemainder>[0];
  readonly blockedBy?: string | undefined;
  readonly showUsed: boolean;
}) {
  return (
    <span
      className={cn(
        "shrink-0 font-semibold tabular-nums",
        blockedBy ? "text-muted-foreground" : "text-foreground",
      )}
    >
      {quotaPercentLabel(remaining, positiveQuotaRemainder(window), showUsed)}
    </span>
  );
}

export function ForkBlockedQuotaCaption({
  variant,
  blockedBy,
  shortReadingExpired,
}: {
  readonly variant: "bar" | "legend";
  readonly blockedBy: string;
  readonly shortReadingExpired?: true | undefined;
}) {
  const gt = useGT();
  return variant === "bar" ? (
    <span className="flex min-w-0 items-center gap-1 text-muted-foreground">
      <LockKeyholeIcon className="size-3 shrink-0" aria-hidden />
      <span className="truncate">
        {gt`Unavailable`} · {blockedBy}
        {shortReadingExpired ? ` · ${gt`Outdated`}` : ""}
      </span>
    </span>
  ) : (
    <>
      <LockKeyholeIcon className="size-3" aria-hidden />
      {[gt`Unavailable`, blockedBy, shortReadingExpired ? gt`Outdated` : null]
        .filter(Boolean)
        .join(" · ")}
    </>
  );
}

export function ForkPoolQuotaPercent({
  pool,
  showUsed,
}: {
  readonly pool: Pick<
    LimitPoolWindow,
    "reportedUsedPercent" | "reportedPositiveRemainder" | "remainingPercent" | "positiveRemainder"
  > &
    Parameters<typeof allQuotaMembersBlocked>[0];
  readonly showUsed: boolean;
}) {
  const unavailable = !showUsed && allQuotaMembersBlocked(pool);
  return (
    <span
      className={cn(
        "text-3xl font-semibold tabular-nums",
        unavailable ? "text-muted-foreground" : "text-foreground",
      )}
    >
      {unavailable ? <LockKeyholeIcon className="inline size-4 me-1" aria-hidden /> : null}
      {showUsed
        ? quotaPercentLabel(100 - pool.reportedUsedPercent, pool.reportedPositiveRemainder, true)
        : quotaPercentLabel(pool.remainingPercent, pool.positiveRemainder)}
    </span>
  );
}

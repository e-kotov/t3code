import { useGT, useMessages } from "gt-react";
import { LockKeyholeIcon } from "lucide-react";
import { quotaPercentLabel, quotaPercentValue } from "./quotaDisplay";
import { describeAccountQuotaPlan, formatQuotaWeight } from "@t3tools/shared/forkQuotaPlan";
import type { LimitAccount, LimitPoolWindow } from "@t3tools/shared/usageLimits";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../components/ui/tooltip";
import { usePrimarySettings } from "../hooks/useSettings";
import { cn } from "../lib/utils";
import { resolveHour12 } from "../timestampFormat";
import { CompactPaceMark } from "./CompactPaceMark";
import {
  accountBarGridColumns,
  accountColors,
  accountInitials,
  accountSegments,
  accountSplitDetail,
  earlierResetSegment,
  formatResetWeekdayTime,
  lowestSegment,
  soonestResetIndex,
  type AccountSegment,
} from "./accountSplit.logic";

function AccountChip({ account, position }: { account: LimitAccount; position: number }) {
  const gt = useGT();
  const colors = accountColors(account);
  const initials = accountInitials(account, position);
  return (
    <span
      role="img"
      aria-label={gt`Account ${{ initials }}`}
      className="inline-flex size-3.5 shrink-0 items-center justify-center rounded-full text-5xs leading-none font-semibold"
      style={{ backgroundColor: colors.chip, color: colors.chipForeground }}
    >
      {initials}
    </span>
  );
}

/** Names each pooled account once so the split bars below can be read by colour and position. */
export function AccountLegend({ accounts }: { accounts: readonly LimitAccount[] }) {
  const gt = useGT();
  const customPlanLabel = gt({ context: "custom subscription plan weight" })`Custom`;
  if (accounts.length < 2) return null;
  const named = accounts.length <= 3 && accounts.some((account) => account.displayName);
  return (
    <p className="mt-1 flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-0.5 text-3xs text-muted-foreground">
      {accounts.map((account, position) => {
        const plan = describeAccountQuotaPlan(account);
        const colors = accountColors(account);
        const initials = accountInitials(account, position);
        const name = account.displayName ?? initials;
        const planLabel = plan?.label === "Custom" ? customPlanLabel : plan?.label;
        const planSummary = planLabel
          ? plan?.weight !== null && plan?.weight !== undefined
            ? `${planLabel} (${formatQuotaWeight(plan.weight)})`
            : planLabel
          : null;
        const content = named ? (
          <>
            <span
              role="img"
              aria-label={gt`Account ${{ initials }}`}
              className="size-1.5 shrink-0 rounded-full"
              style={{ backgroundColor: colors.fill }}
            />
            <span className="truncate">{name}</span>
            {planSummary ? (
              <span className="truncate text-muted-foreground/80">{`· ${planSummary}`}</span>
            ) : null}
          </>
        ) : (
          <AccountChip account={account} position={position} />
        );
        if (!planSummary) {
          return (
            <span key={account.key} className="flex min-w-0 items-center gap-1">
              {content}
            </span>
          );
        }
        return (
          <Tooltip key={account.key}>
            <TooltipTrigger render={<span className="flex min-w-0 items-center gap-1" />}>
              {content}
            </TooltipTrigger>
            <TooltipPopup>{`${name} · ${planSummary}`}</TooltipPopup>
          </Tooltip>
        );
      })}
      {named ? null : (
        <span className="truncate">{gt`${{ count: accounts.length }} accounts · pooled`}</span>
      )}
    </p>
  );
}

function AccountRow({
  segment,
  position,
  now,
  hour12,
  isSoonest,
}: {
  segment: AccountSegment;
  position: number;
  now: number;
  hour12: boolean;
  isSoonest: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const colors = accountColors(segment.account);
  const initials = accountInitials(segment.account, position);
  const resetTone = isSoonest ? "text-foreground" : "text-muted-foreground";
  const blocked = segment.blockedBy !== undefined;
  const rawRemaining = segment.reportedRemaining ?? segment.remaining;
  const rawPositive =
    segment.reportedRemaining === undefined
      ? segment.positiveRemainder
      : segment.reportedPositiveRemainder;
  const pctTone =
    blocked || segment.remaining === null
      ? "text-muted-foreground"
      : segment.remaining <= 10
        ? "text-destructive-foreground"
        : segment.remaining <= 25
          ? "text-warning-foreground"
          : "text-foreground";
  return (
    <div
      className="grid grid-cols-[auto_2rem_minmax(0,1fr)_auto] items-center gap-x-1 text-3xs leading-tight"
      data-quota-blocked={blocked || undefined}
      data-quota-stale={segment.shortReadingExpired || undefined}
    >
      <span
        className="inline-flex h-3.5 min-w-4.5 shrink-0 items-center justify-center rounded-sm px-1 text-4xs leading-none font-bold"
        style={
          blocked
            ? { backgroundColor: "var(--muted)", color: "var(--muted-foreground)" }
            : { backgroundColor: colors.chip, color: colors.chipForeground }
        }
      >
        {initials}
      </span>
      {segment.remaining === null ? (
        <span className="col-span-3 truncate text-muted-foreground">{gt`Unavailable`}</span>
      ) : (
        <>
          <span className={cn("text-right font-mono font-semibold tabular-nums", pctTone)}>
            {quotaPercentLabel(rawRemaining, rawPositive)}
          </span>
          {blocked ? (
            <Tooltip>
              <TooltipTrigger
                render={<span className="col-span-2 text-right text-muted-foreground" />}
              >
                <LockKeyholeIcon className="inline size-2.5 me-0.5" aria-hidden />
                <span>{gt`Unavailable`}</span>
                {` · ${segment.blockedBy}`}
                {segment.blockedUntil && segment.blockedUntil > now
                  ? ` · ↻ ${formatResetWeekdayTime(segment.blockedUntil, { hour12 })}`
                  : ""}
                {segment.shortReadingExpired ? ` · ${gt`Outdated`}` : ""}
              </TooltipTrigger>
              <TooltipPopup>
                {segment.shortReadingExpired
                  ? `${segment.blockedBy} · ${gt`Outdated`}`
                  : segment.blockedBy}
              </TooltipPopup>
            </Tooltip>
          ) : segment.resetAt !== null ? (
            <>
              <span
                className={cn("text-right font-mono whitespace-nowrap tabular-nums", resetTone)}
              >
                {`↻ ${formatDuration(segment.resetAt - now, m)}`}
              </span>
              <span
                className={cn(
                  "pl-1 text-right font-mono whitespace-nowrap tabular-nums",
                  resetTone,
                )}
              >
                {formatResetWeekdayTime(segment.resetAt, { hour12 })}
              </span>
            </>
          ) : (
            <span aria-hidden className="col-span-2 text-right font-mono text-muted-foreground">
              –
            </span>
          )}
        </>
      )}
    </div>
  );
}

/** A pooled window split into plan-weighted bars with each account's own reset time. */
export function AccountSplitBar({ window, now }: { window: LimitPoolWindow; now: number }) {
  const gt = useGT();
  const timestampFormat = usePrimarySettings((settings) => settings.timestampFormat);
  const hour12 = resolveHour12(timestampFormat);
  const segments = accountSegments(window, now);
  const detail = accountSplitDetail(segments);
  const lowest = detail === "lowest" ? lowestSegment(segments) : null;
  const earlierReset = earlierResetSegment(segments, lowest);
  const soonestIdx = soonestResetIndex(segments);
  const barColumns = { gridTemplateColumns: accountBarGridColumns(segments) };
  const unavailable = gt`Unavailable`;
  return (
    <>
      <div className="mt-1 grid gap-1" style={barColumns}>
        {segments.map((segment, position) => {
          const name = segment.account.displayName ?? accountInitials(segment.account, position);
          if (segment.remaining === null) {
            // Keep the slot so columns stay aligned, but never draw it like an empty quota.
            return (
              <span
                key={segment.account.key}
                role="img"
                aria-label={`${name}: ${unavailable}`}
                className="h-1.5 rounded-full border border-dashed border-muted-foreground/60"
              />
            );
          }
          return (
            <span
              key={segment.account.key}
              role="img"
              aria-label={
                segment.blockedBy
                  ? `${gt`${{ name }}: ${{ remaining: quotaPercentValue(segment.reportedRemaining ?? 0, segment.reportedPositiveRemainder) }}% left`} · ${unavailable} (${segment.blockedBy})${segment.shortReadingExpired ? ` · ${gt`Outdated`}` : ""}`
                  : gt`${{ name }}: ${{ remaining: quotaPercentValue(segment.remaining, segment.positiveRemainder) }}% left`
              }
              data-quota-blocked={segment.blockedBy !== undefined || undefined}
              data-quota-stale={segment.shortReadingExpired || undefined}
              className="relative h-1.5 rounded-full bg-muted"
            >
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${segment.reportedRemaining ?? segment.remaining}%`,
                  backgroundColor: segment.blockedBy
                    ? "var(--muted-foreground)"
                    : accountColors(segment.account).fill,
                  opacity: segment.blockedBy ? 0.35 : 1,
                }}
              />
              <CompactPaceMark timeLeft={segment.blockedBy ? null : segment.timeLeft} />
            </span>
          );
        })}
      </div>
      {detail === "full" ? (
        <div className="mt-1.5 flex flex-col gap-1">
          {segments.map((segment, position) => (
            <AccountRow
              key={segment.account.key}
              segment={segment}
              position={position}
              now={now}
              hour12={hour12}
              isSoonest={position === soonestIdx}
            />
          ))}
        </div>
      ) : null}
      {lowest ? (
        <div className="mt-1.5 flex flex-col gap-1">
          <AccountRow
            segment={lowest}
            position={segments.indexOf(lowest)}
            now={now}
            hour12={hour12}
            isSoonest={earlierReset === null && lowest.resetAt !== null}
          />
          {earlierReset ? (
            <AccountRow
              segment={earlierReset}
              position={segments.indexOf(earlierReset)}
              now={now}
              hour12={hour12}
              isSoonest
            />
          ) : null}
        </div>
      ) : null}
    </>
  );
}

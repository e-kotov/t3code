import { useGT } from "gt-react";
import { describeAccountQuotaPlan, formatQuotaWeight } from "@t3tools/shared/forkQuotaPlan";
import type { LimitAccount, LimitPoolWindow } from "@t3tools/shared/usageLimits";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../components/ui/tooltip";
import { usePrimarySettings } from "../hooks/useSettings";
import { resolveHour12 } from "../timestampFormat";
import { CompactPaceMark } from "./CompactPaceMark";
import {
  accountColors,
  accountInitials,
  accountResetLabels,
  accountSegments,
  accountSplitDetail,
  lowestSegment,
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
    <p className="flex min-w-0 items-center gap-1 text-3xs text-muted-foreground">
      {accounts.map((account, position) => {
        const plan = describeAccountQuotaPlan(account);
        const name = account.displayName ?? accountInitials(account, position);
        const planLabel = plan?.label === "Custom" ? customPlanLabel : plan?.label;
        const planSummary = planLabel
          ? plan?.weight !== null && plan?.weight !== undefined
            ? `${planLabel} (${formatQuotaWeight(plan.weight)})`
            : planLabel
          : null;
        const content = (
          <>
            <AccountChip account={account} position={position} />
            {named && account.displayName ? (
              <span className="truncate">{account.displayName}</span>
            ) : null}
          </>
        );
        if (!planSummary) {
          return (
            <span key={account.key} className="flex min-w-0 items-center gap-0.5">
              {content}
            </span>
          );
        }
        return (
          <Tooltip key={account.key}>
            <TooltipTrigger render={<span className="flex min-w-0 items-center gap-0.5" />}>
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

function SegmentLabel({ segment, reset }: { segment: AccountSegment; reset: string | null }) {
  const gt = useGT();
  if (segment.remaining === null) {
    return <span className="truncate">{gt`Unavailable`}</span>;
  }
  return (
    <span className="truncate">
      <span className="font-mono font-semibold text-foreground tabular-nums">
        {`${segment.remaining}%`}
      </span>
      {reset === null ? null : ` ${reset}`}
    </span>
  );
}

/** A pooled window split into one bar per account, with each account's reset where they differ. */
export function AccountSplitBar({ window, now }: { window: LimitPoolWindow; now: number }) {
  const gt = useGT();
  const timestampFormat = usePrimarySettings((settings) => settings.timestampFormat);
  const hour12 = resolveHour12(timestampFormat);
  const segments = accountSegments(window, now);
  const detail = accountSplitDetail(segments);
  const lowest = detail === "lowest" ? lowestSegment(segments) : null;
  const resets = accountResetLabels(segments, now, detail === "short", { hour12 });
  const columns = { gridTemplateColumns: `repeat(${segments.length}, minmax(0, 1fr))` };
  const unavailable = gt`Unavailable`;
  return (
    <>
      <div className="mt-0.5 grid gap-0.5" style={columns}>
        {segments.map((segment, position) => {
          const name = segment.account.displayName ?? accountInitials(segment.account, position);
          if (segment.remaining === null) {
            // Keep the slot so columns stay aligned, but never draw it like an empty quota.
            return (
              <span
                key={segment.account.key}
                role="img"
                aria-label={`${name}: ${unavailable}`}
                className="h-1 rounded-full border border-dashed border-muted-foreground/60"
              />
            );
          }
          return (
            <span
              key={segment.account.key}
              role="img"
              aria-label={gt`${{ name }}: ${{ remaining: segment.remaining }}% left`}
              className="relative h-1 rounded-full bg-muted"
            >
              <span
                className="block h-full rounded-full"
                style={{
                  width: `${segment.remaining}%`,
                  backgroundColor: accountColors(segment.account).fill,
                }}
              />
              <CompactPaceMark timeLeft={segment.timeLeft} remaining={segment.remaining} />
            </span>
          );
        })}
      </div>
      {detail === "full" || detail === "short" ? (
        <div className="grid gap-0.5 text-3xs text-muted-foreground" style={columns}>
          {segments.map((segment, position) => (
            <SegmentLabel
              key={segment.account.key}
              segment={segment}
              reset={resets[position] ?? null}
            />
          ))}
        </div>
      ) : null}
      {lowest ? (
        <div className="flex items-center gap-1 text-3xs text-muted-foreground">
          <AccountChip account={lowest.account} position={segments.indexOf(lowest)} />
          <SegmentLabel segment={lowest} reset={resets[segments.indexOf(lowest)] ?? null} />
        </div>
      ) : null}
    </>
  );
}

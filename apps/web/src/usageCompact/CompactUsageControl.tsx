import {
  select as gtSelect,
  part as gtPart,
  plural as gtPlural,
  useGT,
  useLocale,
  useMessages,
  T,
} from "gt-react";
import { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import { GaugeIcon, LockKeyholeIcon } from "lucide-react";
import { type CSSProperties, useState } from "react";
import { useClientSettings, usePrimarySettings } from "../hooks/useSettings";
import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../components/ui/popover";
import { Tooltip, TooltipPopup, TooltipTrigger } from "../components/ui/tooltip";
import { useNowMinute } from "../hooks/useNowMinute";
import { observeResize } from "../lib/observeResize";
import { cn } from "../lib/utils";
import { resolveHour12 } from "../timestampFormat";
import {
  compactCountLabel,
  compactHttpQuotas,
  compactUsage,
  groupUsageWindows,
  quotaFillClass,
  type CompactHttpQuotaSource,
} from "./usageCompact";
import { ResetAvailability } from "./ResetAvailability";
import { AccountLegend, AccountSplitBar } from "./AccountSplitBar";
import { formatResetWeekdayTime } from "./accountSplit.logic";
import { CompactPaceMark } from "./CompactPaceMark";
import { allQuotaMembersBlocked, quotaPercentLabel } from "./quotaDisplay";

/**
 * The chat header reserves room for this control, which sits in fixed titlebar controls outside
 * its flow. Its width varies with the providers and quota sources shown, so keep the reserve
 * equal to it (plus the gap before the panel toggles) instead of a fixed guess.
 */
function reserveHeaderSpace(element: HTMLElement | null) {
  const workspace = element?.closest<HTMLElement>("[data-chat-workspace]");
  if (!element || !workspace) return;
  const stop = observeResize(element, () => {
    const width = Math.ceil(element.getBoundingClientRect().width);
    workspace.style.setProperty("--header-usage-reserve", `${width + 8}px`);
  });
  return () => {
    stop();
    workspace.style.removeProperty("--header-usage-reserve");
  };
}

export function CompactUsageControl({
  accounts,
  quotaSources = [],
  drivers,
  notices = [],
  authNotices = [],
  disconnected = [],
  activeModel,
  activeDriver,
  now: explicitNow,
  popupEnabled: explicitPopupEnabled,
  hoverDelayMs: explicitHoverDelayMs,
  onOpenFullView,
}: {
  accounts: Parameters<typeof compactUsage>[0];
  quotaSources?: readonly CompactHttpQuotaSource[];
  drivers?: Parameters<typeof compactUsage>[2];
  notices?: readonly string[];
  authNotices?: readonly string[];
  disconnected?: readonly string[];
  activeModel?: string | null | undefined;
  activeDriver?: string | null | undefined;
  now?: number;
  popupEnabled?: boolean;
  hoverDelayMs?: number;
  onOpenFullView: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const clientPopupEnabled = useClientSettings((s) => s.usagePopupEnabled);
  const clientHoverDelayMs = useClientSettings((s) => s.usagePopupHoverDelayMs);
  const timestampFormat = usePrimarySettings((s) => s.timestampFormat);
  const popupEnabled = explicitPopupEnabled ?? clientPopupEnabled;
  const hoverDelayMs = explicitHoverDelayMs ?? clientHoverDelayMs;

  const [prevPopupEnabled, setPrevPopupEnabled] = useState(popupEnabled);
  if (prevPopupEnabled !== popupEnabled) {
    setPrevPopupEnabled(popupEnabled);
    if (!popupEnabled) {
      setOpen(false);
    }
  }
  const nowMinute = useNowMinute();
  const hour12 = resolveHour12(timestampFormat);
  const now = explicitNow ?? Date.parse(`${nowMinute}:00Z`);
  const providers = compactUsage(accounts, now, drivers, activeModel, activeDriver);
  const customQuotas = compactHttpQuotas(quotaSources, now);
  const totalSections = providers.length + customQuotas.length;
  if (totalSections === 0) return null;
  const sectionPooled = [
    ...providers.map((provider) => provider.accounts.length > 1),
    ...customQuotas.map(() => false),
  ];
  const maxCols = Math.min(totalSections, 4);
  const desktopTracks = Array.from({ length: maxCols }, (_, col) =>
    sectionPooled.some((pooled, index) => index % maxCols === col && pooled)
      ? "minmax(0, 1.5fr)"
      : "minmax(0, 1fr)",
  );
  const pooledCols = desktopTracks.filter((track) => track.includes("1.5fr")).length;
  const popupWidthClass =
    totalSections >= 4
      ? pooledCols >= 2
        ? "w-208"
        : "w-192"
      : totalSections === 3
        ? pooledCols >= 2
          ? "w-176"
          : pooledCols === 1
            ? "w-156"
            : "w-144"
        : totalSections === 2
          ? pooledCols >= 2
            ? "w-120"
            : pooledCols === 1
              ? "w-112"
              : "w-96"
          : "w-64";
  const gridStyle = { "--usage-desktop-cols": desktopTracks.join(" ") } as CSSProperties;
  const gridLayoutClass =
    totalSections >= 4
      ? "sm:grid-cols-2 sm:gap-x-4 lg:[grid-template-columns:var(--usage-desktop-cols)] lg:gap-x-0 lg:gap-y-3 lg:[&>*:not(:nth-child(4n))]:pr-3 lg:[&>*:not(:nth-child(4n+1))]:border-l lg:[&>*:not(:nth-child(4n+1))]:border-border/60 lg:[&>*:not(:nth-child(4n+1))]:pl-3 lg:[&>*:nth-child(n+5)]:border-t lg:[&>*:nth-child(n+5)]:border-border/60 lg:[&>*:nth-child(n+5)]:pt-3"
      : totalSections >= 2
        ? "sm:[grid-template-columns:var(--usage-desktop-cols)] sm:gap-y-0 sm:[&>*:not(:last-child)]:pr-3 sm:[&>*+*]:border-l sm:[&>*+*]:border-border/60 sm:[&>*+*]:pl-3"
        : "";
  const summary = [
    ...providers.map(
      (provider) =>
        `${provider.label} ${quotaPercentLabel(provider.remaining, provider.positiveRemainder)}`,
    ),
    ...customQuotas.map(
      (quota) => `${quota.label} ${quotaPercentLabel(quota.remaining, quota.positiveRemainder)}`,
    ),
  ].join(", ");
  return (
    <Popover
      open={popupEnabled ? open : false}
      onOpenChange={(nextOpen, details) => {
        if (!popupEnabled) return;
        // Pressing the trigger opens the full usage page; only hover and focus show details.
        if (details.reason === "trigger-press") details.cancel();
        if (!details.isCanceled) setOpen(nextOpen);
      }}
    >
      <span ref={reserveHeaderSpace} className="flex shrink-0">
        <PopoverTrigger
          openOnHover={popupEnabled}
          delay={hoverDelayMs}
          closeDelay={150}
          render={
            <button
              type="button"
              aria-label={gt`Usage remaining: ${{ summary }}${gtSelect({ partial: notices.length > 0 ? "yes" : "no" }, { yes: ". Partial report", other: "" })}${gtSelect({ disconnected: disconnected.length > 0 ? "yes" : "no" }, { yes: gtPart`. ${{ names: new Intl.ListFormat(locale, { type: "conjunction" }).format(disconnected) }} ${gtPlural({ count: disconnected.length }, { one: "is", other: "are" })} not connected`, other: "" })}${gtSelect({ auth: authNotices.length > 0 ? "yes" : "no" }, { yes: ". Session sign-in unconfirmed", other: "" })}. Open full usage`}
              data-header-usage
              className="relative flex h-8 shrink-0 items-center gap-1.5 rounded-md px-1 text-(--contrast-toolbar-foreground) outline-hidden [-webkit-app-region:no-drag] hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-popup-open:bg-accent"
              onClick={() => {
                setOpen(false);
                onOpenFullView();
              }}
              onFocus={(event) => {
                if (popupEnabled && event.currentTarget.matches(":focus-visible")) setOpen(true);
              }}
            />
          }
        >
          {providers.map((provider) => (
            <span key={provider.driver} aria-hidden className="flex items-center gap-1">
              <ProviderInstanceIcon
                driverKind={ProviderDriverKind.make(provider.driver)}
                displayName={provider.label}
                iconClassName="size-3"
                showBadge={false}
              />
              {provider.bars.length > 0 ? (
                <span className="flex flex-col justify-center gap-0.5 py-0.5">
                  {provider.bars.map((bar) => (
                    <span
                      key={bar.label}
                      className="flex items-center gap-0.5"
                      data-quota-blocked={bar.blocked || undefined}
                    >
                      <span className="w-2.5 text-right font-mono text-4xs font-semibold uppercase text-muted-foreground">
                        {bar.label}
                      </span>
                      <span className="h-0.5 w-3 overflow-hidden rounded-full bg-muted">
                        <span
                          className={cn(
                            "block h-full rounded-full",
                            bar.blocked ? "bg-muted-foreground/50" : quotaFillClass(bar.remaining),
                          )}
                          style={{ width: `${bar.remaining}%` }}
                        />
                      </span>
                      <span
                        className={cn(
                          "font-mono text-4xs whitespace-nowrap tabular-nums font-medium",
                          bar.blocked ? "text-muted-foreground" : quotaColor(bar.remaining),
                        )}
                      >
                        {bar.blocked ? (
                          <LockKeyholeIcon className="inline size-2 me-0.5" aria-hidden />
                        ) : null}
                        {quotaPercentLabel(bar.remaining, bar.positiveRemainder)}
                      </span>
                    </span>
                  ))}
                </span>
              ) : null}
              {provider.bars.length === 0 ||
              (provider.remaining !== null &&
                provider.bars.length > 0 &&
                provider.remaining < Math.min(...provider.bars.map((b) => b.remaining))) ? (
                <span
                  className={`font-mono text-2xs whitespace-nowrap tabular-nums ${quotaColor(provider.remaining)}`}
                >
                  {quotaPercentLabel(provider.remaining, provider.positiveRemainder)}
                </span>
              ) : null}
            </span>
          ))}
          {customQuotas.map((quota) => (
            <span key={quota.key} aria-hidden className="flex items-center gap-1">
              <span className="max-w-14 truncate font-mono text-3xs font-semibold text-muted-foreground">
                {quota.label}
              </span>
              {quota.bars.length > 0 ? (
                <span className="flex flex-col justify-center gap-0.5 py-0.5">
                  {quota.bars.map((bar) => (
                    <span
                      key={bar.label}
                      className="flex items-center gap-0.5"
                      data-quota-blocked={bar.blocked || undefined}
                    >
                      <span className="w-2.5 text-right font-mono text-4xs font-semibold uppercase text-muted-foreground">
                        {bar.label}
                      </span>
                      <span className="h-0.5 w-3 overflow-hidden rounded-full bg-muted">
                        <span
                          className={cn(
                            "block h-full rounded-full",
                            bar.blocked ? "bg-muted-foreground/50" : quotaFillClass(bar.remaining),
                          )}
                          style={{ width: `${bar.remaining}%` }}
                        />
                      </span>
                      <span
                        className={cn(
                          "font-mono text-4xs whitespace-nowrap tabular-nums font-medium",
                          bar.blocked ? "text-muted-foreground" : quotaColor(bar.remaining),
                        )}
                      >
                        {bar.blocked ? (
                          <LockKeyholeIcon className="inline size-2 me-0.5" aria-hidden />
                        ) : null}
                        {quotaPercentLabel(bar.remaining, bar.positiveRemainder)}
                      </span>
                    </span>
                  ))}
                </span>
              ) : (
                <span
                  className={`font-mono text-2xs whitespace-nowrap tabular-nums ${quotaColor(quota.remaining)}`}
                >
                  {quotaPercentLabel(quota.remaining, quota.positiveRemainder)}
                </span>
              )}
            </span>
          ))}
          {notices.length > 0 || disconnected.length > 0 || authNotices.length > 0 ? (
            <span aria-hidden className="absolute top-1 right-0.5 size-1 rounded-full bg-warning" />
          ) : null}
        </PopoverTrigger>
      </span>
      {popupEnabled ? (
        <PopoverPopup
          side="bottom"
          align="end"
          padding="default"
          className={cn("overflow-x-hidden max-w-[calc(100vw-2rem)]", popupWidthClass)}
          initialFocus={false}
          finalFocus={false}
        >
          <div className="flex items-baseline gap-2">
            <PopoverTitle>
              <T>Quota remaining</T>
            </PopoverTitle>
            <span className="ms-auto text-3xs text-muted-foreground">
              <T>All authenticated harnesses · click opens Usage</T>
            </span>
          </div>
          {authNotices.length > 0 ? (
            <ul className="mt-1 text-3xs text-muted-foreground">
              {[...new Set(authNotices)].map((notice) => (
                <li key={notice}>{notice}</li>
              ))}
            </ul>
          ) : null}
          {notices.length > 0 ? (
            <div className="mt-1 text-3xs text-warning-foreground">
              <p>
                <T>Partial report. Some account limits are unavailable.</T>
              </p>
              <ul className="max-h-16 overflow-x-hidden overflow-y-auto wrap-anywhere">
                {[...new Set(notices)].map((notice) => (
                  <li key={notice}>{notice}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {disconnected.length > 0 ? (
            <p className="mt-1 text-3xs text-warning-foreground">
              {gt`${{ names: new Intl.ListFormat(locale, { type: "conjunction" }).format(disconnected) }} ${gtPlural({ count: disconnected.length }, { one: "is not connected; its", other: "are not connected; their" })} values may be out of date.`}
            </p>
          ) : null}
          <div
            className={cn(
              "mt-3 grid max-h-[min(32rem,calc(var(--available-height)-4rem))] grid-cols-1 gap-y-4 overflow-x-hidden overflow-y-auto",
              gridLayoutClass,
            )}
            style={gridStyle}
          >
            {providers.map((provider) => (
              <section
                key={provider.driver}
                aria-label={provider.label}
                className="flex min-w-0 flex-col"
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <ProviderInstanceIcon
                    driverKind={ProviderDriverKind.make(provider.driver)}
                    displayName={provider.label}
                    iconClassName="size-3.5"
                    showBadge={false}
                  />
                  <span>{provider.label}</span>
                  <span
                    className={cn(
                      "ms-auto font-mono text-2xs font-semibold tabular-nums",
                      quotaColor(provider.remaining),
                    )}
                  >
                    {quotaPercentLabel(provider.remaining, provider.positiveRemainder)}
                  </span>
                </div>
                <AccountLegend accounts={provider.accounts} />
                <ResetAvailability accounts={provider.accounts} />
                {provider.windows.length === 0 ? (
                  <p className="mt-1 text-3xs text-muted-foreground">
                    <T>Limits unavailable</T>
                  </p>
                ) : (
                  groupUsageWindows(provider.windows).map((group, groupIndex) => (
                    <div
                      key={`${group.rows[0]?.window.kind}:${group.rows[0]?.window.id}`}
                      className={cn("mt-2.5", groupIndex > 0 && "border-t border-border/60 pt-2")}
                    >
                      {group.title ? (
                        <p className="mb-1.5 text-3xs font-medium text-muted-foreground">
                          {group.title}
                        </p>
                      ) : null}
                      <div className="flex flex-col gap-2.5">
                        {group.rows.map(({ label, window }) => {
                          const reset = window.resets.find((reset) => reset.at > now);
                          const remaining = Math.max(0, Math.min(100, window.remainingPercent));
                          return (
                            <div key={`${window.kind}:${window.id}`}>
                              <div className="flex items-baseline justify-between gap-2 text-3xs">
                                <Tooltip>
                                  <TooltipTrigger
                                    render={
                                      <span className="truncate font-medium text-foreground" />
                                    }
                                  >
                                    {label}
                                  </TooltipTrigger>
                                  <TooltipPopup>{window.label}</TooltipPopup>
                                </Tooltip>
                                <span
                                  className={cn(
                                    "shrink-0 font-mono font-semibold tabular-nums",
                                    allQuotaMembersBlocked(window)
                                      ? "text-muted-foreground"
                                      : quotaColor(window.remainingPercent),
                                  )}
                                >
                                  {allQuotaMembersBlocked(window) ? (
                                    <LockKeyholeIcon
                                      className="inline size-2.5 me-0.5"
                                      aria-hidden
                                    />
                                  ) : null}
                                  {quotaPercentLabel(
                                    window.remainingPercent,
                                    window.positiveRemainder,
                                  )}
                                </span>
                              </div>
                              {provider.accounts.length > 1 ||
                              window.members.some((member) => member.blockedBy) ? (
                                <AccountSplitBar window={window} now={now} />
                              ) : (
                                <>
                                  <div className="relative mt-1 h-1.5 rounded-full bg-muted">
                                    <div
                                      className="h-full rounded-full bg-muted-foreground"
                                      style={{ width: `${remaining}%` }}
                                    />
                                    <CompactPaceMark
                                      timeLeft={reset ? window.paceRemainingPercent : null}
                                    />
                                  </div>
                                  {reset ? (
                                    <div className="mt-1 flex items-baseline justify-between gap-2 font-mono text-3xs tabular-nums text-muted-foreground">
                                      <span className="whitespace-nowrap text-foreground/85">
                                        {`↻ ${formatDuration(reset.at - now, m)}`}
                                      </span>
                                      <span className="whitespace-nowrap">
                                        {formatResetWeekdayTime(reset.at, { hour12 })}
                                      </span>
                                    </div>
                                  ) : null}
                                </>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
                {provider.accounts.length > 0 ? (
                  <p className="mt-auto pt-2.5 text-3xs text-muted-foreground">
                    {gt`Checked ${{
                      time: new Date(
                        Math.min(
                          ...provider.accounts.map((account) =>
                            Date.parse(account.limits.checkedAt),
                          ),
                        ),
                      ).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12 }),
                    }}`}
                  </p>
                ) : null}
              </section>
            ))}
            {customQuotas.map((quota) => (
              <section key={quota.key} aria-label={quota.label} className="flex min-w-0 flex-col">
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <GaugeIcon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="truncate">{quota.label}</span>
                  <span
                    className={cn(
                      "ms-auto font-mono text-2xs font-semibold tabular-nums",
                      quotaColor(quota.remaining),
                    )}
                  >
                    {quotaPercentLabel(quota.remaining, quota.positiveRemainder)}
                  </span>
                </div>
                {quota.windows.length === 0 ? (
                  <p className="mt-1 text-3xs text-muted-foreground">
                    <T>Limits unavailable</T>
                  </p>
                ) : (
                  groupUsageWindows(quota.windows).map((group, groupIndex) => (
                    <div
                      key={`${group.rows[0]?.window.kind}:${group.rows[0]?.window.id}`}
                      className={cn("mt-2.5", groupIndex > 0 && "border-t border-border/60 pt-2")}
                    >
                      {group.title ? (
                        <p className="mb-1.5 text-3xs font-medium text-muted-foreground">
                          {group.title}
                        </p>
                      ) : null}
                      <div className="flex flex-col gap-2.5">
                        {group.rows.map(({ label, window }) => {
                          const resetAt =
                            window.resetAt !== null && window.resetAt > now ? window.resetAt : null;
                          const remaining = Math.max(0, Math.min(100, window.remainingPercent));
                          return (
                            <div key={`${window.kind}:${window.id}`}>
                              <div className="flex items-baseline justify-between gap-2 text-3xs">
                                <Tooltip>
                                  <TooltipTrigger
                                    render={
                                      <span className="truncate font-medium text-foreground" />
                                    }
                                  >
                                    {compactCountLabel(label)}
                                  </TooltipTrigger>
                                  <TooltipPopup>
                                    {window.blockedBy
                                      ? `${window.label} · ${gt`Unavailable`} (${window.blockedBy})`
                                      : window.label}
                                  </TooltipPopup>
                                </Tooltip>
                                <span
                                  className={cn(
                                    "shrink-0 font-mono font-semibold tabular-nums",
                                    window.blockedBy
                                      ? "text-muted-foreground"
                                      : quotaColor(window.remainingPercent),
                                  )}
                                >
                                  {quotaPercentLabel(
                                    window.remainingPercent,
                                    window.positiveRemainder,
                                  )}
                                </span>
                              </div>
                              <div
                                className="relative mt-1 h-1.5 rounded-full bg-muted"
                                data-quota-blocked={window.blockedBy !== undefined || undefined}
                              >
                                <div
                                  className={cn(
                                    "h-full rounded-full bg-muted-foreground",
                                    window.blockedBy && "opacity-35",
                                  )}
                                  style={{ width: `${remaining}%` }}
                                />
                              </div>
                              {window.blockedBy ? (
                                <div className="mt-1 text-right text-3xs text-muted-foreground">
                                  <LockKeyholeIcon className="inline size-2.5 me-0.5" aria-hidden />
                                  {gt`Unavailable`} · {window.blockedBy}
                                  {window.shortReadingExpired ? ` · ${gt`Outdated`}` : ""}
                                  {window.blockedUntil
                                    ? ` · ↻ ${formatResetWeekdayTime(window.blockedUntil, { hour12 })}`
                                    : ""}
                                </div>
                              ) : resetAt !== null ? (
                                <div className="mt-1 flex items-baseline justify-between gap-2 font-mono text-3xs tabular-nums text-muted-foreground">
                                  <span className="whitespace-nowrap text-foreground/85">
                                    {`↻ ${formatDuration(resetAt - now, m)}`}
                                  </span>
                                  <span className="whitespace-nowrap">
                                    {formatResetWeekdayTime(resetAt, { hour12 })}
                                  </span>
                                </div>
                              ) : null}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
                {Number.isFinite(Date.parse(quota.checkedAt)) ? (
                  <p className="mt-auto pt-2.5 text-3xs text-muted-foreground">
                    {gt`Checked ${{
                      time: new Date(Date.parse(quota.checkedAt)).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12,
                      }),
                    }}`}
                  </p>
                ) : null}
              </section>
            ))}
          </div>
        </PopoverPopup>
      ) : null}
    </Popover>
  );
}

function quotaColor(remaining: number | null) {
  return remaining === null
    ? "text-muted-foreground"
    : remaining <= 10
      ? "text-destructive-foreground"
      : remaining <= 25
        ? "text-warning-foreground"
        : "";
}

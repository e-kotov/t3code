import { describeAccountQuotaPlan, formatQuotaWeight } from "@t3tools/shared/forkQuotaPlan";
import type { LimitAccount } from "@t3tools/shared/usageLimits";
import { useGT } from "gt-react";

export function hasAccountPlanDisplay(account: LimitAccount): boolean {
  return describeAccountQuotaPlan(account) !== null;
}

export function ForkAccountPlanValue({
  account,
  wrapped,
}: {
  readonly account: LimitAccount;
  readonly wrapped?: boolean;
}) {
  const gt = useGT();
  const customLabel = gt({ context: "custom subscription plan weight" })`Custom`;
  const planSummary = describeAccountQuotaPlan(account);
  if (!planSummary) return null;
  const planName = planSummary.label === "Custom" ? customLabel : planSummary.label;
  const text =
    planSummary.isManual && planSummary.weight !== null
      ? gt`${{ plan: planName }} (${{ weight: formatQuotaWeight(planSummary.weight) }} · manual)`
      : planName;
  return wrapped ? <span>{text}</span> : text;
}

import { describeAccountQuotaPlan, formatQuotaWeight } from "@t3tools/shared/forkQuotaPlan";
import type { LimitAccount } from "@t3tools/shared/usageLimits";
import { useGT } from "gt-react";

export function hasAccountPlanDisplay(account: LimitAccount): boolean {
  return describeAccountQuotaPlan(account) !== null;
}

export function ForkAccountPlanValue({ account }: { readonly account: LimitAccount }) {
  const gt = useGT();
  const customLabel = gt({ context: "custom subscription plan weight" })`Custom`;
  const planSummary = describeAccountQuotaPlan(account);
  if (!planSummary) return null;
  const planName = planSummary.label === "Custom" ? customLabel : planSummary.label;
  if (planSummary.isManual && planSummary.weight !== null) {
    const weight = formatQuotaWeight(planSummary.weight);
    return gt`${{ plan: planName }} (${{ weight }} · manual)`;
  }
  return planName;
}

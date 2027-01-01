import type { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { LimitAccount, LimitPresentations, LimitReading } from "./usageLimits.ts";

/** Retain the newest reading from each reporting machine without summing a shared account. */
export function createForkLimitReadings(presentations: LimitPresentations) {
  const readings = new Map<string, Map<EnvironmentId, LimitReading>>();
  const record = (key: string, next: LimitAccount, environmentId: EnvironmentId) => {
    if (presentations.size > 1) {
      const machines = readings.get(key) ?? new Map<EnvironmentId, LimitReading>();
      const last = machines.get(environmentId);
      const { checkedAt, windows } = next.limits;
      if (!last || Date.parse(checkedAt) > Date.parse(last.checkedAt)) {
        machines.set(environmentId, {
          environmentId,
          label: presentations.get(environmentId)!.entry.target.label,
          checkedAt,
          windows,
        });
      }
      readings.set(key, machines);
    }
  };
  const apply = (accounts: Map<string, LimitAccount>) => {
    for (const [key, machines] of readings) {
      if (machines.size < 2) continue;
      const account = accounts.get(key)!;
      accounts.set(key, {
        ...account,
        // The merge keeps its first reading on a tie, even if a hub later updates another machine.
        readings: [...machines.values()].sort(
          (a, b) =>
            Date.parse(b.checkedAt) - Date.parse(a.checkedAt) ||
            Number(b.windows === account.limits.windows) -
              Number(a.windows === account.limits.windows),
        ),
      });
    }
  };
  return { record, apply };
}

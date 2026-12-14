import type { LimitPool } from "@t3tools/shared/usageLimits";
import { ledgerTotal, usageLimitLedger } from "@t3tools/shared/usageLimitLedger";
import { useGT, useMessages } from "gt-react";

export function ForkPoolQuotaSummary({
  pool,
  now,
  used,
}: {
  readonly pool: LimitPool;
  readonly now: number;
  readonly used: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  if (pool.accounts.length < 2) return null;
  const { columns } = usageLimitLedger(pool, now);
  return (
    <details className="mb-4 text-xs text-muted-foreground">
      <summary className="cursor-pointer">{gt`Pool average`}</summary>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1">
        {columns.map((field) => {
          const total = ledgerTotal(field, pool.accounts.length, used, m);
          return (
            <li key={JSON.stringify([field.window.kind, field.window.id])}>
              {[field.window.label, total.label, total.detail].filter(Boolean).join(" · ")}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

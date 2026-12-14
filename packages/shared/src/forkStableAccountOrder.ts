import { filterLedgerRows } from "./usageLimitLedger.ts";
import { collectLimitPools, type LimitAccount, type LimitPool } from "./usageLimits.ts";

// Upstream orders a pool's accounts by whichever resets first, so they swap places as clocks
// move. The fork keeps each account in one place: alphabetical by shown name, then by key.
function compareAccounts(left: LimitAccount, right: LimitAccount): number {
  const name = (account: LimitAccount) =>
    (account.displayName ?? account.email ?? account.key).toLowerCase();
  return (
    name(left).localeCompare(name(right), undefined, { numeric: true }) ||
    left.key.localeCompare(right.key) ||
    // Collation can treat distinct keys as equal; never fall back to reset order.
    (left.key < right.key ? -1 : left.key > right.key ? 1 : 0)
  );
}

export function compareStableLimitRows(
  left: { readonly account: LimitAccount },
  right: { readonly account: LimitAccount },
) {
  return compareAccounts(left.account, right.account);
}

function byAccount<T extends { readonly account: LimitAccount }>(items: readonly T[]): T[] {
  return [...items].sort((left, right) => compareAccounts(left.account, right.account));
}

/** `collectLimitPools` with account columns in a fixed order that does not follow reset times. */
export function collectStableLimitPools(
  accounts: readonly LimitAccount[],
  now: number,
): readonly LimitPool[] {
  return collectLimitPools(accounts, now).map((pool) => ({
    ...pool,
    accounts: [...pool.accounts].sort(compareAccounts),
    windows: pool.windows.map((window) => ({
      ...window,
      members: byAccount(window.members),
      columns: byAccount(window.columns),
    })),
  }));
}

export function filterStableLedgerRows(...args: Parameters<typeof filterLedgerRows>) {
  return [...filterLedgerRows(...args)].sort(compareStableLimitRows);
}

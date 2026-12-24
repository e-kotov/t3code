/** `order` with `key` moved to where `target` is, or `order` itself when either is missing. */
export function moveKey(
  order: ReadonlyArray<string>,
  key: string,
  target: string,
): ReadonlyArray<string> {
  const from = order.indexOf(key);
  const to = order.indexOf(target);
  if (from < 0 || to < 0 || from === to) return order;
  const next = [...order];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

/** `items` in `order`. The ones it doesn't name follow, as they were. */
export function sortByKeys<T>(
  items: ReadonlyArray<T>,
  keyOf: (item: T) => string,
  order: ReadonlyArray<string>,
): ReadonlyArray<T> {
  if (order.length === 0) return items;
  const ranks = new Map(order.map((key, index) => [key, index] as const));
  const rank = (item: T) => ranks.get(keyOf(item)) ?? order.length;
  return items.toSorted((left, right) => rank(left) - rank(right));
}

/**
 * `saved` with the keys in `arranged` put into the places they hold in it, in their new order.
 * Keys only `saved` names, such as hidden models, stay where they are; new ones go last.
 */
export function mergeArrangedKeys(
  saved: ReadonlyArray<string>,
  arranged: ReadonlyArray<string>,
): ReadonlyArray<string> {
  const moved = new Set(arranged);
  const remaining = [...arranged];
  const placed = [...new Set(saved)].map((key) =>
    moved.has(key) ? (remaining.shift() ?? key) : key,
  );
  return [...placed, ...remaining];
}

/** The nearest row of the same group above or below `key`, or null at the group's end. */
export function neighborInGroup(
  order: ReadonlyArray<string>,
  groups: ReadonlyMap<string, string>,
  key: string,
  direction: -1 | 1,
): string | null {
  const group = groups.get(key);
  for (let index = order.indexOf(key) + direction; index >= 0; index += direction) {
    const candidate = order[index];
    if (candidate === undefined) return null;
    if (groups.get(candidate) === group) return candidate;
  }
  return null;
}

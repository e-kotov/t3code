import type { Step } from "./check-changed.ts";

const BROWSER_BATCH_SIZE = 20;
const UNIT_BATCH_SIZE = 160;
const LARGE_UNIT_BATCH_WORKERS = 2;

/**
 * Keep the existing selection, but bound the lifetime of browser contexts and mock routes.
 * Vitest isolates browser files in new iframes, not fresh browser processes. Each serial
 * command below starts a new process; a failed batch remains failed and is never retried.
 */
export function forkVitestSteps<R>(
  tests: ReadonlyArray<string>,
  command: (name: string, args: ReadonlyArray<string>) => Step<R>,
): Array<Step<R>> {
  // Mirrors apps/web/vite.config.ts's browser include, not every file named "browser".
  // Render-metrics scenarios are a separate opt-in project, not check:changed tests.
  const isBrowser = (file: string) =>
    /^apps\/web\/src\/.*\.browser\.test\.tsx?$/.test(file.replaceAll("\\", "/"));
  const selected = [...new Set(tests)];
  const browser = selected.filter(isBrowser).toSorted();
  // Vitest CLI paths are case-insensitive substring filters, not exact selectors.
  // Check the whole input. Keep overlapping non-browser filters in the same
  // command (Vitest dedupes files there); reject overlap across browser commands.
  const filters = selected.map((file) => file.replaceAll("\\", "/").toLowerCase());
  const parents = selected.map((_, index) => index);
  const groupOf = (index: number): number => {
    while (parents[index] !== index) index = parents[index]!;
    return index;
  };
  const browserFlags = selected.map(isBrowser);
  for (const [index, filter] of filters.entries()) {
    for (let other = 0; other < index; other++) {
      const candidate = filters[other]!;
      if (!candidate.includes(filter) && !filter.includes(candidate)) continue;
      if (browserFlags[index] || browserFlags[other]) {
        throw new Error(`Cannot batch overlapping test filters: ${selected[index]}`);
      }
      parents[groupOf(index)] = groupOf(other);
    }
  }
  const other = selected.filter((_, index) => !browserFlags[index]);
  const steps: Array<Step<R>> = [];
  const add = (name: string, files: ReadonlyArray<string>, workers?: number) => {
    steps.push({
      ...command(name, [
        "test",
        "run",
        "--passWithNoTests",
        ...(workers ? [`--maxWorkers=${workers}`] : []),
        ...files,
      ]),
      serial: true,
      ...(workers ? { weight: workers } : {}),
    });
  };
  if (other.length <= UNIT_BATCH_SIZE) {
    if (other.length > 0) add(`test (${other.length} non-browser files)`, other);
  } else {
    // Large upstream syncs touch many independent test files. Give them fresh
    // processes and keep browser and ordinary small-PR worker counts unchanged.
    const groups = new Map<number, Array<string>>();
    for (const [index, file] of selected.entries()) {
      if (browserFlags[index]) continue;
      const root = groupOf(index);
      const group = groups.get(root);
      if (group) group.push(file);
      else groups.set(root, [file]);
    }
    const batches: Array<Array<string>> = [];
    let batch: Array<string> = [];
    for (const group of groups.values()) {
      if (batch.length > 0 && batch.length + group.length > UNIT_BATCH_SIZE) {
        batches.push(batch);
        batch = [];
      }
      batch.push(...group);
    }
    if (batch.length > 0) batches.push(batch);
    for (const [index, files] of batches.entries()) {
      add(
        `test (non-browser batch ${index + 1}/${batches.length}; ${files.length} files)`,
        files,
        LARGE_UNIT_BATCH_WORKERS,
      );
    }
  }
  const count = Math.ceil(browser.length / BROWSER_BATCH_SIZE);
  for (let offset = 0; offset < browser.length; offset += BROWSER_BATCH_SIZE) {
    const files = browser.slice(offset, offset + BROWSER_BATCH_SIZE);
    add(
      `test (browser batch ${offset / BROWSER_BATCH_SIZE + 1}/${count}; ${files.length} files)`,
      files,
    );
  }
  return steps;
}

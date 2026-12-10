/** Completed slash commands cannot deliver the failure note. Keep stopped/failed runs as barriers. */
export function failureNoteRuns<
  T extends { readonly userMessageId: string; readonly status: string },
>(runs: ReadonlyArray<T>, slashMessageIds: ReadonlySet<string>): ReadonlyArray<T> {
  return runs.filter(
    (run) => run.status !== "completed" || !slashMessageIds.has(run.userMessageId),
  );
}

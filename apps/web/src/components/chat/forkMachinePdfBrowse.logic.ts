import type { ProjectEntry } from "@t3tools/contracts";

/** Only picker results from the selected project, never a path from the chat. */
export function selectedProjectPdfs(
  entries: ReadonlyArray<ProjectEntry>,
  unavailable: boolean,
): string[] {
  if (unavailable) return [];
  return entries
    .filter(
      ({ kind, path }) =>
        kind === "file" &&
        /\.pdf$/i.test(path) &&
        !/^(?:[/\\]|~[/\\]|[a-z]:)/i.test(path) &&
        !path.includes("\0") &&
        !path.split(/[/\\]/).some((part) => part === ".." || part === "." || part === ""),
    )
    .map(({ path }) => path);
}

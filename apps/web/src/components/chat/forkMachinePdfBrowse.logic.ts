import type { ProjectEntry } from "@t3tools/contracts/project";
import { fileBasename } from "@t3tools/shared/path";

/** A bounded basename suggestion only; never supply the authored directory or truncate the name. */
export function suggestedPdfSearchName(referencePath: string): string | null {
  const name = fileBasename(referencePath);
  return name.length <= 256 &&
    name === name.trim() &&
    /\.pdf$/i.test(name) &&
    !/[/\\:\p{Cc}\p{Cf}]/u.test(name)
    ? name
    : null;
}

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

import type { ProjectEntry } from "@t3tools/contracts/project";
import { filePreviewKind, hostPreviewMimeTypeFromExtension } from "@t3tools/shared/filePreview";
import { fileBasename } from "@t3tools/shared/path";

export function isFolderReference(path: string): boolean {
  return /[/\\]$/.test(path);
}

/** A bounded basename suggestion only; never supply the authored directory or truncate the name. */
export function suggestedFileSearchName(referencePath: string): string | null {
  if (isFolderReference(referencePath)) return null;
  const name = fileBasename(referencePath);
  return name.length > 0 &&
    name.length <= 256 &&
    name === name.trim() &&
    name !== "." &&
    name !== ".." &&
    !/[/\\:\p{Cc}\p{Cf}]/u.test(name)
    ? name
    : null;
}

/** Only picker results from the selected project, never a path from the chat. */
export function selectedProjectFiles(
  entries: ReadonlyArray<ProjectEntry>,
  unavailable: boolean,
): string[] {
  if (unavailable) return [];
  return entries
    .filter(
      ({ kind, path }) =>
        kind === "file" &&
        path.length <= 4096 &&
        path === path.trim() &&
        !/^(?:[/\\]|~[/\\]|[a-z]:)/i.test(path) &&
        !/[:\p{Cc}\p{Cf}]/u.test(path) &&
        !path.split(/[/\\]/).some((part) => part === ".." || part === "." || part === ""),
    )
    .map(({ path }) => path);
}

export function selectedFilePreview(path: string) {
  const name = fileBasename(path);
  const extension = name.slice(name.lastIndexOf("."));
  const mimeType = hostPreviewMimeTypeFromExtension(extension);
  const kind = filePreviewKind({ name, mimeType: mimeType ?? "" });
  // Render HTML, Markdown and Mermaid as source. Never execute or resolve their authored links.
  return {
    name,
    mimeType,
    kind:
      mimeType === null || kind === "html" || kind === "markdown" || kind === "mermaid"
        ? ("text" as const)
        : kind,
  };
}

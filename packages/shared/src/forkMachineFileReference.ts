import { type FilePathPosition, splitFilePathPosition } from "./fileLinks.ts";
import { isNetworkPath, isPosixAbsolutePath } from "./path.ts";

const PREFIX = "t3-file://v1/";
const CONTROL = /[\p{Cc}\p{Cf}]/u;
const DRIVE = /^[a-zA-Z]:[\\/]/;
const POSITION =
  /^(?::[1-9]\d*(?::[1-9]\d*|-[1-9]\d*)?|#L[1-9]\d*(?:C[1-9]\d*)?(?:-L?[1-9]\d*(?:C[1-9]\d*)?)?)$/i;
const encodeSegment = (text: string) =>
  encodeURIComponent(text).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

/** A location quoted by untrusted message text, not an access grant or a route. */
export interface MachineFileReference extends FilePathPosition {
  readonly environmentId: string;
}

function isReferencePath(path: string): boolean {
  return (
    !CONTROL.test(path) && !isNetworkPath(path) && (isPosixAbsolutePath(path) || DRIVE.test(path))
  );
}

function isEnvironmentId(id: string): boolean {
  return id.length > 0 && id === id.trim() && !CONTROL.test(id);
}

/** Encode the whole path so literal percent signs, hashes and colons cannot become position suffixes. */
export function formatMachineFileReference(reference: MachineFileReference): string | null {
  const { environmentId, path, line, column, endLine } = reference;
  if (!isEnvironmentId(environmentId) || !isReferencePath(path)) return null;
  if (
    [line, column, endLine].some(
      (value) => value !== undefined && (!Number.isSafeInteger(value) || value <= 0),
    )
  )
    return null;
  if ((column !== undefined || endLine !== undefined) && line === undefined) return null;
  if (endLine !== undefined && (line === undefined || endLine <= line)) return null;
  const position =
    line === undefined
      ? ""
      : endLine !== undefined && column !== undefined
        ? `#L${line}C${column}-L${endLine}`
        : `:${line}${column !== undefined ? `:${column}` : endLine !== undefined ? `-${endLine}` : ""}`;
  try {
    return `${PREFIX}${encodeSegment(environmentId)}/${encodeSegment(path)}${position}`;
  } catch {
    return null;
  }
}

/** Parse only the explicit reference. Do not feed it into a path-only resolver. */
export function parseMachineFileReference(value: string): MachineFileReference | null {
  if (!value.startsWith(PREFIX)) return null;
  const remainder = value.slice(PREFIX.length);
  const slash = remainder.indexOf("/");
  if (slash <= 0) return null;
  const writtenId = remainder.slice(0, slash);
  const written = remainder.slice(slash + 1);
  const suffixIndex = written.search(/[:#]/);
  const encoded = suffixIndex < 0 ? written : written.slice(0, suffixIndex);
  const suffix = suffixIndex < 0 ? "" : written.slice(suffixIndex);
  if (suffix && !POSITION.test(suffix)) return null;
  try {
    const environmentId = decodeURIComponent(writtenId);
    const path = decodeURIComponent(encoded);
    if (!isEnvironmentId(environmentId) || !isReferencePath(path)) return null;
    if (encodeSegment(environmentId) !== writtenId || encodeSegment(path) !== encoded) return null;
    // Parse the separately encoded position, never the literal path's tail.
    const { path: _ignored, ...position } = suffix.startsWith("#")
      ? splitFilePathPosition("reference", suffix)
      : splitFilePathPosition(`reference${suffix}`);
    if (suffix && position.line === undefined) return null;
    if (suffix.includes("-") && position.endLine === undefined) return null;
    if (Object.values(position).some((value) => !Number.isSafeInteger(value))) return null;
    return { environmentId, path, ...position };
  } catch {
    return null;
  }
}

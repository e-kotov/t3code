// @effect-diagnostics nodeBuiltinImport:off -- A plain Node adapter, so its copy rules run in unit tests without the desktop runtime.
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

/**
 * Local copies of remote PDFs, one folder per file and content:
 * `<root>/<path hash>-<content hash>/<file name>`. The content hash in the folder name lets a
 * reopen of unchanged bytes reuse the copy, notes and all, and lets a new revision land beside
 * it. A copy is never written over.
 */
const COPY_FOLDER = /^([0-9a-f]{16})-([0-9a-f]{16})$/;

/** Copies left this long since their last open are removed even if the reader changed them. */
export const PDF_COPY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function sha256(value: string | Uint8Array): string {
  return NodeCrypto.createHash("sha256").update(value).digest("hex");
}

/** The PDF's own name, so the app's window title matches the file in T3. */
export function copyFileName(path: string): string {
  const base = [...(path.split(/[\\/]/).at(-1) ?? "")]
    .filter((char) => char.charCodeAt(0) > 0x1f && char !== "\u007f")
    .join("")
    .trim()
    .slice(0, 200);
  if (base === "" || base === "." || base === "..") return "document.pdf";
  return /\.pdf$/i.test(base) ? base : `${base}.pdf`;
}

function copyFolderName(environmentId: string, path: string, bytes: Uint8Array): string {
  return `${sha256(`${environmentId}\0${path}`).slice(0, 16)}-${sha256(bytes).slice(0, 16)}`;
}

async function exists(path: string): Promise<boolean> {
  return NodeFSP.stat(path).then(
    () => true,
    () => false,
  );
}

/** Returns the copy to open: the existing one for these bytes, or a new one written beside it. */
export async function placePdfCopy(input: {
  readonly root: string;
  readonly environmentId: string;
  readonly path: string;
  readonly bytes: Uint8Array;
  /** Milliseconds since the epoch. */
  readonly now: number;
}): Promise<string> {
  const folder = NodePath.join(
    input.root,
    copyFolderName(input.environmentId, input.path, input.bytes),
  );
  const file = NodePath.join(folder, copyFileName(input.path));
  if (!(await exists(file))) {
    await NodeFSP.mkdir(folder, { recursive: true, mode: 0o700 });
    const partial = `${file}.part`;
    await NodeFSP.writeFile(partial, input.bytes, { mode: 0o600 });
    await NodeFSP.rename(partial, file);
  }
  // The folder's time records the last open, which the age limit counts from.
  await NodeFSP.utimes(folder, input.now / 1000, input.now / 1000);
  return file;
}

async function isUnchanged(folder: string, contentHash: string): Promise<boolean> {
  const names = await NodeFSP.readdir(folder).catch(() => []);
  const pdfs = names.filter((name) => /\.pdf$/i.test(name));
  if (pdfs.length !== 1) return pdfs.length === 0;
  const bytes = await NodeFSP.readFile(NodePath.join(folder, pdfs[0]!)).catch(() => null);
  return bytes !== null && sha256(bytes).slice(0, 16) === contentHash;
}

/**
 * Removes copies whose bytes still match what was downloaded, and any copy not opened for a
 * week. A copy the reader saved changes into stays until then. Only folders named like copies,
 * directly under the root, are touched.
 */
export async function sweepPdfCopies(input: {
  readonly root: string;
  /** Milliseconds since the epoch. */
  readonly now: number;
}): Promise<void> {
  const entries = await NodeFSP.readdir(input.root, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const match = COPY_FOLDER.exec(entry.name);
    if (!entry.isDirectory() || match === null) continue;
    const folder = NodePath.join(input.root, entry.name);
    const stat = await NodeFSP.stat(folder).catch(() => null);
    if (stat === null) continue;
    const stale = input.now - stat.mtimeMs > PDF_COPY_MAX_AGE_MS;
    if (stale || (await isUnchanged(folder, match[2]!))) {
      await NodeFSP.rm(folder, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

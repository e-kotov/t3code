// @effect-diagnostics nodeBuiltinImport:off -- A plain Node adapter, so its copy rules run in unit tests without the desktop runtime.
import * as NodeChildProcess from "node:child_process";
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

/**
 * Local copies of remote PDFs, one folder per file and content:
 * `<root>/<path hash>-<content hash>/<file name>`. The content hash in the folder name lets a
 * reopen of unchanged bytes reuse the copy, notes and all, and lets a new revision land beside
 * it. A copy is never written over, and one the reader changed is never removed.
 */
const COPY_FOLDER = /^([0-9a-f]{16})-([0-9a-f]{16})$/;

/** An unchanged copy with no activity this long is removed; a changed one never is. */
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

// Attributes macOS adds by itself; any other, such as Skim's notes or Finder tags, is the reader's.
const SYSTEM_ATTRIBUTES = new Set([
  "com.apple.provenance",
  "com.apple.quarantine",
  "com.apple.lastuseddate#PS",
  "com.apple.macl",
]);

/** Whether the reader stored anything in the file's extended attributes. */
export function hasReaderAttributes(file: string): Promise<boolean> {
  return new Promise((resolve) => {
    NodeChildProcess.execFile("/usr/bin/xattr", [file], { timeout: 5_000 }, (error, stdout) => {
      // When macOS cannot say, keep the copy.
      if (error) return resolve(true);
      const names = stdout.split("\n").filter((name) => name !== "");
      resolve(names.some((name) => !SYSTEM_ATTRIBUTES.has(name)));
    });
  });
}

type CopyState =
  | { readonly changed: true }
  | { readonly changed: false; readonly lastActive: number };

async function copyState(
  folder: string,
  contentHash: string,
  readerAttributes: (file: string) => Promise<boolean>,
): Promise<CopyState | null> {
  const folderStat = await NodeFSP.stat(folder).catch(() => null);
  if (folderStat === null) return null;
  const names = await NodeFSP.readdir(folder).catch(() => null);
  if (names === null) return null;
  const pdfs = names.filter((name) => /\.pdf$/i.test(name));
  // An interrupted write leaves no PDF; two PDFs mean the reader saved another file here.
  if (pdfs.length === 0) return { changed: false, lastActive: folderStat.mtimeMs };
  if (pdfs.length > 1) return { changed: true };
  const file = NodePath.join(folder, pdfs[0]!);
  const [bytes, fileStat] = await Promise.all([
    NodeFSP.readFile(file).catch(() => null),
    NodeFSP.stat(file).catch(() => null),
  ]);
  if (bytes === null || fileStat === null) return null;
  if (sha256(bytes).slice(0, 16) !== contentHash || (await readerAttributes(file))) {
    return { changed: true };
  }
  // Opening a file through macOS updates its change time, so a copy in use stays active.
  return {
    changed: false,
    lastActive: Math.max(folderStat.mtimeMs, fileStat.mtimeMs, fileStat.ctimeMs),
  };
}

/**
 * Removes unchanged copies with no activity for a week. A copy whose bytes or attributes the
 * reader changed is theirs and stays until they delete it. Only folders named like copies,
 * directly under the root, are touched. This runs when the app starts, never while it quits,
 * when an app may still have a copy open.
 */
export async function sweepPdfCopies(input: {
  readonly root: string;
  /** Milliseconds since the epoch. */
  readonly now: number;
  readonly readerAttributes?: (file: string) => Promise<boolean>;
}): Promise<void> {
  const readerAttributes = input.readerAttributes ?? hasReaderAttributes;
  const entries = await NodeFSP.readdir(input.root, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    const match = COPY_FOLDER.exec(entry.name);
    if (!entry.isDirectory() || match === null) continue;
    const folder = NodePath.join(input.root, entry.name);
    const state = await copyState(folder, match[2]!, readerAttributes);
    if (state === null || state.changed) continue;
    if (input.now - state.lastActive > PDF_COPY_MAX_AGE_MS) {
      await NodeFSP.rm(folder, { recursive: true, force: true }).catch(() => undefined);
    }
  }
}

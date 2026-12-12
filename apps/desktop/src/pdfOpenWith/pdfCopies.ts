// oxlint-disable effecttsgo/node-builtin-import -- A plain Node adapter, so its copy rules run in unit tests without the desktop runtime.
import * as NodeCrypto from "node:crypto";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

// Copies live at `<root>/<path hash>-<content hash>/<file name>`: unchanged bytes reuse a copy and
// its notes, and a new revision lands beside it. The app never writes over or removes a copy.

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

/**
 * Returns the copy to open: the existing one for these bytes, or a new one written beside it.
 * Each open writes its own temporary file and publishes it with a link, which fails rather than
 * replace a copy, so simultaneous opens share one copy and never overwrite notes.
 */
export async function placePdfCopy(input: {
  readonly root: string;
  readonly environmentId: string;
  readonly path: string;
  readonly bytes: Uint8Array;
}): Promise<string> {
  const folder = NodePath.join(
    input.root,
    copyFolderName(input.environmentId, input.path, input.bytes),
  );
  const file = NodePath.join(folder, copyFileName(input.path));
  if (await exists(file)) return file;
  await NodeFSP.mkdir(folder, { recursive: true, mode: 0o700 });
  const partial = NodePath.join(folder, `.${NodeCrypto.randomUUID()}.part`);
  try {
    await NodeFSP.writeFile(partial, input.bytes, { mode: 0o600, flag: "wx" });
    await NodeFSP.link(partial, file).catch((error: NodeJS.ErrnoException) => {
      // Another open published the same bytes first.
      if (error.code !== "EEXIST") throw error;
    });
  } finally {
    await NodeFSP.rm(partial, { force: true });
  }
  return file;
}

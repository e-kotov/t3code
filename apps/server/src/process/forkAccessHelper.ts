// oxlint-disable effecttsgo/node-builtin-import -- isolated CLI helper; never runs in the server process.
import * as NodeFS from "node:fs";

// Keep the kernel's interpreter path as bytes. Do not follow a potentially blocking
// FIFO read if the executable is replaced between stat and open.
function scriptInterpreter(path: string | Buffer): Buffer | undefined {
  let fd: number | undefined;
  try {
    fd = NodeFS.openSync(path, NodeFS.constants.O_RDONLY | NodeFS.constants.O_NONBLOCK);
    if (!NodeFS.fstatSync(fd).isFile()) return undefined;
    const buffer = Buffer.alloc(256);
    const length = NodeFS.readSync(fd, buffer, 0, buffer.length, 0);
    if (length < 2 || buffer[0] !== 0x23 || buffer[1] !== 0x21) return undefined;
    const blank = (byte: number | undefined) => byte === 0x20 || byte === 0x09;
    let start = 2;
    while (start < length && blank(buffer[start])) start++;
    let end = start;
    while (end < length && !blank(buffer[end]) && buffer[end] !== 0x0a) end++;
    if (end === buffer.length) return undefined;
    return end > start ? buffer.subarray(start, end) : undefined;
  } catch {
    return undefined;
  } finally {
    if (fd !== undefined) NodeFS.closeSync(fd);
  }
}

function executableStats(path: string | Buffer) {
  const stats = NodeFS.statSync(path);
  if (stats.isDirectory()) {
    throw Object.assign(new Error(`access '${String(path)}'`), {
      code: "EACCES",
      syscall: "access",
      path: String(path),
    });
  }
  return stats;
}

export function runAccessHelper(): void {
  process.on("disconnect", () => process.exit(0));
  process.on("message", (message: { path: string; mode: number; cwd?: string }) => {
    let error = null;
    try {
      for (let depth = 0, target: string | Buffer = message.path; ; depth++) {
        NodeFS.accessSync(target, message.mode);
        if (message.mode !== NodeFS.constants.X_OK || !executableStats(target).isFile()) break;
        if (depth > 5) {
          throw Object.assign(new Error(`access '${String(target)}'`), {
            code: "ELOOP",
            syscall: "access",
            path: String(target),
          });
        }
        const interpreter = scriptInterpreter(target);
        if (interpreter === undefined) break;
        target =
          message.cwd === undefined || interpreter[0] === 0x2f
            ? interpreter
            : Buffer.concat([Buffer.from(`${message.cwd}/`), interpreter]);
      }
    } catch (cause) {
      const failure = cause as NodeJS.ErrnoException;
      error = {
        message: failure.message,
        code: failure.code,
        errno: failure.errno,
        syscall: failure.syscall,
        path: failure.path,
      };
    }
    process.send?.({ error }, (failure) => {
      if (failure) process.exit(0);
    });
  });
}

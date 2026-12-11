// oxlint-disable effecttsgo/node-builtin-import -- Runs macOS's own osascript and open without a shell; a plain adapter keeps the parsing testable.
import * as NodeChildProcess from "node:child_process";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";

/**
 * Asks macOS which apps open a PDF, the same list Finder's Open With shows, plus the default.
 * JavaScript for Automation reaches NSWorkspace without a compiled helper; the query takes a
 * sample file, because NSWorkspace answers for a URL.
 */
const DISCOVER_SCRIPT = `
ObjC.import("AppKit");
function run(argv) {
  const workspace = $.NSWorkspace.sharedWorkspace;
  const url = $.NSURL.fileURLWithPath(argv[0]);
  const found = workspace.URLsForApplicationsToOpenURL(url);
  const apps = [];
  for (let i = 0; i < found.count; i++) apps.push(found.objectAtIndex(i).path.js);
  const preferred = workspace.URLForApplicationToOpenURL(url);
  return JSON.stringify({ defaultPath: preferred.isNil() ? null : preferred.path.js, apps });
}
`;

// The smallest file macOS still types as a PDF from its extension.
const SAMPLE_PDF = "%PDF-1.4\n%%EOF\n";

interface DiscoveredApps {
  readonly defaultPath: string | null;
  readonly apps: ReadonlyArray<{ readonly path: string; readonly name: string }>;
}

// Safari and other cryptex apps live on the Preboot volume but show as /System/Applications.
const CRYPTEX_PREFIX = "/System/Volumes/Preboot/Cryptexes/App";

/**
 * Keeps apps installed where people install apps. Test browsers in caches and tool folders also
 * claim PDFs, but nobody picks them from a menu.
 */
function isInstalledApp(path: string, home: string): boolean {
  if (!path.endsWith(".app")) return false;
  const visible = path.startsWith(`${CRYPTEX_PREFIX}/`) ? path.slice(CRYPTEX_PREFIX.length) : path;
  const roots = ["/Applications/", "/System/Applications/", `${home}/Applications/`];
  return roots.some((root) => visible.startsWith(root));
}

function appName(path: string): string {
  return NodePath.basename(path, ".app");
}

/** Parses the script's answer: the default app first, then the rest by name, one per name. */
export function parseDiscoveredApps(output: string, home: string): DiscoveredApps {
  const value: unknown = JSON.parse(output);
  if (typeof value !== "object" || value === null) return { defaultPath: null, apps: [] };
  const record = value as { defaultPath?: unknown; apps?: unknown };
  const paths = Array.isArray(record.apps)
    ? record.apps.filter((path): path is string => typeof path === "string")
    : [];
  // The default is the reader's own choice, so it is listed wherever it lives.
  const defaultPath =
    typeof record.defaultPath === "string" && record.defaultPath.endsWith(".app")
      ? record.defaultPath
      : null;
  const installed = paths.filter((path) => isInstalledApp(path, home));
  const ordered = [
    ...(defaultPath === null ? [] : [defaultPath]),
    ...installed
      .filter((path) => path !== defaultPath)
      .toSorted((a, b) => appName(a).localeCompare(appName(b))),
  ];
  const seen = new Set<string>();
  const apps = ordered.flatMap((path) => {
    const name = appName(path);
    if (seen.has(name)) return [];
    seen.add(name);
    return [{ path, name }];
  });
  return { defaultPath, apps };
}

function runScript(samplePath: string): Promise<string> {
  return new Promise((resolve, reject) => {
    NodeChildProcess.execFile(
      "/usr/bin/osascript",
      ["-l", "JavaScript", "-e", DISCOVER_SCRIPT, samplePath],
      { timeout: 5_000, maxBuffer: 1024 * 1024 },
      (error, stdout) => (error ? reject(error) : resolve(stdout)),
    );
  });
}

export async function discoverPdfApps(input: {
  readonly workDirectory: string;
  readonly home: string;
}): Promise<DiscoveredApps> {
  await NodeFSP.mkdir(input.workDirectory, { recursive: true, mode: 0o700 });
  const samplePath = NodePath.join(input.workDirectory, "sample.pdf");
  await NodeFSP.writeFile(samplePath, SAMPLE_PDF, { mode: 0o600 });
  return parseDiscoveredApps(await runScript(samplePath), input.home);
}

/** Opens a file with one app, or with the default app when none is named. No shell is involved. */
export function openWithApp(filePath: string, appPath: string | null): Promise<void> {
  const args = appPath === null ? [filePath] : ["-a", appPath, filePath];
  return new Promise((resolve, reject) => {
    NodeChildProcess.execFile("/usr/bin/open", args, { timeout: 15_000 }, (error) =>
      error ? reject(error) : resolve(),
    );
  });
}

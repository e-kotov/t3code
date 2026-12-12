import * as NodeChildProcess from "node:child_process";
import * as NodeFS from "node:fs";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";
import * as NodeUtil from "node:util";

// oxlint-disable-next-line t3code/no-global-process-runtime -- Standalone build script defaults to the actual compiler host.
const { arch: hostArch, platform } = process;
const { values } = NodeUtil.parseArgs({
  options: { arch: { type: "string", default: hostArch }, output: { type: "string" } },
});

if (platform === "darwin") {
  const architectures = { arm64: ["arm64"], x64: ["x86_64"], universal: ["arm64", "x86_64"] };
  const slices = Object.hasOwn(architectures, values.arch) ? architectures[values.arch] : undefined;
  if (slices === undefined) throw new Error(`Unsupported macOS architecture: ${values.arch}`);
  const root = NodeURL.fileURLToPath(
    new URL("../../../native/fork-history-swipe/", import.meta.url),
  );
  const output =
    values.output ?? NodePath.join(root, "build", values.arch, "libt3-history-swipe.dylib");
  const temporary = `${output}.${process.pid}.tmp`;
  NodeFS.mkdirSync(NodePath.dirname(output), { recursive: true });
  try {
    NodeChildProcess.execFileSync(
      "xcrun",
      [
        "clang",
        ...slices.flatMap((slice) => ["-arch", slice]),
        "-mmacosx-version-min=12.0",
        "-dynamiclib",
        "-fobjc-arc",
        "-framework",
        "AppKit",
        "-framework",
        "CoreGraphics",
        "-Werror",
        NodePath.join(root, "HistorySwipeMonitor.m"),
        "-o",
        temporary,
      ],
      { stdio: "inherit" },
    );
    NodeFS.renameSync(temporary, output);
  } catch (cause) {
    if (values.output !== undefined) throw cause;
    console.warn("Native history swipes require the macOS SDK. Using the default swipe handler.");
  } finally {
    NodeFS.rmSync(temporary, { force: true });
  }
} else if (values.output !== undefined) {
  throw new Error("The native history swipe monitor must be built on macOS.");
}

// Actions bootstrap: no workspace install on the planner.
const { execFileSync } = require("node:child_process");
const { appendFileSync } = require("node:fs");
const { decide, readWorkspace } = require("./ci-changes.cjs");

function plan(mode, files) {
  if (!["affected", "sync", "full"].includes(mode)) throw new Error("Unknown observation mode");
  const full = mode === "full";
  // These workspaces have a Vite test task but are missing from the upstream task list.
  const packages = readWorkspace().map((pkg) =>
    ["@t3tools/mobile-nitro", "@t3tools/provider-copilot"].includes(pkg.name)
      ? { ...pkg, hasTest: true }
      : pkg,
  );
  const { outputs } = decide(files, packages, full);
  const lanes = [];
  const add = (suite, count = 1) => {
    for (let n = 1; n <= count; n++) {
      lanes.push({ suite, shard: count === 1 ? "" : `${n}/${count}` });
    }
  };
  // Offer long suites first so packages needn't wait behind two waves of server shards.
  if (outputs.test) add("packages");
  if (outputs.test_web) add("web", 2);
  if (full) add("native");
  if (outputs.mobile_native || full) add("mobile-static");
  if (outputs.test_server) add("server", 8);
  if (outputs.build || mode === "sync") add("desktop");
  if (full) add("lint");
  if (outputs.rust) add("rust");
  if (outputs.release_smoke || mode === "sync") add("smoke");
  return { lanes, packages: outputs.test_packages };
}

function changedFiles() {
  // On pull_request HEAD is GitHub's combined tree and HEAD^1 is its exact base.
  try {
    return execFileSync("git", ["diff", "--no-renames", "--name-only", "-z", "HEAD^1", "HEAD"], {
      encoding: "utf8",
    })
      .split("\0")
      .filter(Boolean);
  } catch {
    console.warn("::warning::Cannot resolve PR diff; expanding to all packages");
    return null;
  }
}

if (require.main === module) {
  const mode = process.env.MODE;
  const { lanes, packages } = plan(mode, mode === "full" ? null : changedFiles());
  if (!/^[\w@./ -]*$/.test(packages)) throw new Error("Unexpected package filter");
  appendFileSync(
    process.env.GITHUB_OUTPUT,
    `lanes=${JSON.stringify(lanes)}\npackages=${packages}\n`,
  );
  const names = lanes.map(({ suite, shard }) => `${suite} ${shard}`.trim());
  appendFileSync(
    process.env.GITHUB_STEP_SUMMARY,
    `### Advisory ${mode} checks on ${process.env.GITHUB_SHA}\n\n` +
      (names.join(", ") || "No affected suites") +
      (packages ? `\n\nPackages: ${packages}` : "") +
      "\n",
  );
}

module.exports = { plan };

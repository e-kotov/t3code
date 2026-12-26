const assert = require("node:assert/strict");
const { test } = require("node:test");
const { plan } = require("./fork-ci-plan.cjs");

const suites = (result) => new Set(result.lanes.map((lane) => lane.suite));

test("ordinary changes follow dependency edges, not just filenames", () => {
  assert.deepEqual(plan("affected", ["docs/example.md"]).lanes, []);
  const web = plan("affected", ["apps/web/src/components/Sidebar.tsx"]);
  assert.deepEqual(suites(web), new Set(["web", "packages", "desktop"]));
  assert.ok(web.packages.includes("@t3tools/scripts"));
  const shared = plan("affected", ["packages/contracts/src/settings.ts"]);
  assert.ok(suites(shared).has("web") && suites(shared).has("server"));
  for (const [dir, name] of [
    ["apps/mobile-nitro", "mobile-nitro"],
    ["packages/provider-copilot", "provider-copilot"],
  ]) {
    assert.ok(
      plan("affected", [`${dir}/src/index.ts`])
        .packages.split(" ")
        .includes(`@t3tools/${name}`),
    );
  }
});

test("broad runs offer packages and both web shards in the first four slots", () => {
  for (const mode of ["affected", "sync", "full"]) {
    const { lanes } = plan(mode, null);
    const first = lanes.slice(0, 4);
    assert.equal(first[0].suite, "packages");
    assert.equal(first.filter((lane) => lane.suite === "web").length, 2);
    assert.equal(lanes.length, mode === "full" ? 17 : 15);
  }
});

test("sync always exercises the built client and release fixtures", () => {
  const rust = plan("sync", ["native/resource-monitor/src/main.rs"]);
  for (const lane of ["rust", "desktop", "smoke"]) assert.ok(suites(rust).has(lane));
  assert.ok(!suites(plan("sync", ["apps/web/src/AppRoot.tsx"])).has("rust"));
});

test("unresolved diffs expand; full runs keep every shard and platform even for inert changes", () => {
  for (const result of [plan("affected", null), plan("full", ["README.md"])]) {
    assert.equal(result.packages, "");
    for (const [suite, total] of [
      ["server", 8],
      ["web", 2],
    ]) {
      assert.deepEqual(
        result.lanes.filter((lane) => lane.suite === suite).map((lane) => lane.shard),
        Array.from({ length: total }, (_, i) => `${i + 1}/${total}`),
      );
    }
  }
  assert.deepEqual(
    suites(plan("full", null)),
    new Set([
      "server",
      "web",
      "packages",
      "desktop",
      "rust",
      "smoke",
      "mobile-static",
      "lint",
      "native",
    ]),
  );
  assert.throws(() => plan("typo", []));
});

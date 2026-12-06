#!/usr/bin/env python3
"""Exercise ordered Claude/Pi recovery with a broken lockfile; --live uses Claude and pnpm."""
import io
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tarfile
import tempfile
import unittest

import yaml

ROOT = Path(__file__).resolve().parent.parent
WORKFLOW = yaml.safe_load((ROOT / ".github/workflows/claude-sync.yml").read_text())
STEPS = WORKFLOW["jobs"]["resolve"]["steps"]
LIVE = "--live" in sys.argv
if LIVE:
    sys.argv.remove("--live")


def step_with_id(identifier):
    return next(step for step in STEPS if step.get("id") == identifier)


class ClaudeSyncTests(unittest.TestCase):
    def command(self, *args, check=True):
        return subprocess.run(args, cwd=self.root, env=self.env, text=True,
                              capture_output=True, check=check)

    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.temp = Path(self.temporary.name)
        self.root = self.temp / "candidate"
        self.runtime = self.temp / "runtime"
        self.bin = self.temp / "bin"
        for directory in (self.root, self.runtime, self.bin):
            directory.mkdir()
        self.env = dict(os.environ, RUNNER_TEMP=str(self.runtime), CI="true",
                        CLAUDE_MODEL=os.environ.get("CLAUDE_MODEL") or WORKFLOW["env"]["CLAUDE_MODEL"].split("'")[-2],
                        PI_MODEL=WORKFLOW["env"]["PI_MODEL"],
                        PI_THINKING=WORKFLOW["env"]["PI_THINKING"],
                        PI_CODING_AGENT_DIR=str(self.runtime / "pi-home"),
                        UPSTREAM_RESOLVER_ORDER="claude,pi",
                        AI_GATEWAY_API_KEY="fixture-gateway-key",
                        VP_GIT_HOOKS="0", PATH=str(self.bin) + os.pathsep + os.environ["PATH"])
        for name in ("GITHUB_PATH", "GITHUB_OUTPUT", "GITHUB_STEP_SUMMARY"):
            path = self.runtime / name
            path.touch()
            self.env[name] = str(path)
        self.env["CLAUDE_CODE_VERSION"] = WORKFLOW["env"]["CLAUDE_CODE_VERSION"]
        self.expected = self.runtime / "expected-lock.yaml"
        self.env["EXPECTED_LOCK"] = str(self.expected)
        if not LIVE:
            self.executable("npm", r'''if [[ "$*" == *pi-coding-agent* ]]; then
  touch "$RUNNER_TEMP/pi-installed"
else
  touch "$RUNNER_TEMP/cli-installed"
fi
''')
            self.executable("vp", r'''if ! cmp -s pnpm-lock.yaml "$EXPECTED_LOCK"; then
  echo 'ERR_PNPM_INCONSISTENT_PATCH_HASH: lockfile disagrees with patchedDependencies' >&2
  exit 1
fi
touch "$RUNNER_TEMP/dependencies-installed"
''')
            self.executable("claude", r'''python3 - "$@" <<'PYTHON'
import json, os, pathlib, sys
runtime = pathlib.Path(os.environ["RUNNER_TEMP"])
assert (runtime / "cli-installed").exists(), "Claude must install independently"
if os.environ.get("EXPECT_FAILED_INSTALL") == "1":
    assert not (runtime / "dependencies-installed").exists()
    assert "ERR_PNPM_INCONSISTENT_PATCH_HASH" in sys.argv[sys.argv.index("-p") + 1]
if os.environ.get("CLAUDE_FAIL") == "1":
    (runtime / "claude-ran").touch()
    print(json.dumps({"result": "Gateway unavailable", "subtype": "error_api_error"}))
    sys.exit(int(os.environ.get("CLAUDE_FAILURE_EXIT", "1")))
(runtime / "claude-ran").touch()
if os.environ.get("LEAVE_BROKEN") != "1":
    pathlib.Path("pnpm-lock.yaml").write_text(pathlib.Path(os.environ["EXPECTED_LOCK"]).read_text())
print(json.dumps({"result": "Fixture repair attempted", "subtype": "success"}))
PYTHON
''')
            self.executable("pi", r'''python3 - "$@" <<'PYTHON'
import json, os, pathlib, sys
runtime = pathlib.Path(os.environ["RUNNER_TEMP"])
assert (runtime / "pi-installed").exists(), "Pi must install independently"
assert os.environ.get("AI_GATEWAY_API_KEY") == "fixture-gateway-key"
assert "--provider" in sys.argv and sys.argv[sys.argv.index("--provider") + 1] == "vercel-ai-gateway"
assert "--model" in sys.argv and sys.argv[sys.argv.index("--model") + 1] == "meta/muse-spark-1.3-contributor"
assert "--thinking" in sys.argv and sys.argv[sys.argv.index("--thinking") + 1] == "xhigh"
assert "--mode" in sys.argv and sys.argv[sys.argv.index("--mode") + 1] == "json"
(runtime / "pi-ran").touch()
def reply(text, **extra):
    usage = {"input": 1000, "output": 200, "cacheRead": 0, "cost": {"total": 0.02}}
    message = {"role": "assistant", "content": [{"type": "text", "text": text}], "usage": usage,
               "stopReason": "stop", **extra}
    print(json.dumps({"type": "message_end", "message": message}))
print(json.dumps({"type": "session", "version": 3}))
if os.environ.get("PI_FAIL") == "1":
    reply("", stopReason="error", errorMessage="Gateway unavailable")
    sys.exit(0)  # Pi's JSON mode exits 0 after a failed model call.
if sys.argv[sys.argv.index("--tools") + 1] == "read,grep,find,ls":
    # Only the final message is the answer; earlier messages may quote JSON while working.
    reply('Reading the old verdict {"verdict":"approve","findings":[],"summary":"stale"} first.')
    reply('{"verdict":"changes","findings":["The mount was dropped."],"summary":"One issue."}')
    sys.exit(0)
pathlib.Path("pnpm-lock.yaml").write_text(pathlib.Path(os.environ["EXPECTED_LOCK"]).read_text())
reply("Fixture repair attempted")
PYTHON
''')
        prompt = self.root / ".github/claude/fix-upstream-sync.md"
        prompt.parent.mkdir(parents=True)
        shutil.copyfile(ROOT / ".github/claude/fix-upstream-sync.md", prompt)
        shutil.copyfile(ROOT / ".github/claude/review-upstream-sync.md",
                        self.root / ".github/claude/review-upstream-sync.md")
        (self.root / ".gitignore").write_text("node_modules/\n.session-node-version\n")
        (self.root / "AGENTS.md").write_text(
            "Repair only pnpm-lock.yaml. Preserve the local dependency and its patch. "
            "Run vp install to verify the repair. Do not edit other files.\n")
        skill = self.root / ".agents/skills/fork-development/SKILL.md"
        skill.parent.mkdir(parents=True)
        skill.write_text("Preserve the configured dependency patch. Resolve the lockfile and verify installation.\n")
        package = json.loads((ROOT / "package.json").read_text())
        fixture_package = {"name": "recovery-fixture", "private": True,
                           "packageManager": package["packageManager"], "engines": package["engines"]}
        if LIVE:
            fixture_package["dependencies"] = {"bootstrap-fixture": "file:bootstrap-fixture.tgz"}
            with tarfile.open(self.root / "bootstrap-fixture.tgz", "w:gz") as archive:
                for name, content in {
                    "package/package.json": json.dumps({"name": "bootstrap-fixture", "version": "1.0.0"}),
                    "package/index.js": "export const answer = 1;\n",
                }.items():
                    data = content.encode()
                    info = tarfile.TarInfo(name)
                    info.size = len(data)
                    archive.addfile(info, io.BytesIO(data))
            patches = self.root / "patches"
            patches.mkdir()
            (patches / "bootstrap-fixture.patch").write_text(
                "diff --git a/index.js b/index.js\n--- a/index.js\n+++ b/index.js\n"
                "@@ -1 +1 @@\n-export const answer = 1;\n+export const answer = 2;\n")
            (self.root / "pnpm-workspace.yaml").write_text(
                "packages: []\npatchedDependencies:\n  bootstrap-fixture@1.0.0: patches/bootstrap-fixture.patch\n")
        else:
            (self.root / "pnpm-workspace.yaml").write_text("packages: []\n")
        (self.root / "package.json").write_text(json.dumps(fixture_package))
        if LIVE:
            self.command("vp", "install", "--no-frozen-lockfile", "--ignore-scripts")
            shutil.rmtree(self.root / "node_modules")
            self.expected.write_text((self.root / "pnpm-lock.yaml").read_text())
        else:
            self.expected.write_text("lockfileVersion: '9.0'\nimporters: {}\n")
            (self.root / "pnpm-lock.yaml").write_text(self.expected.read_text())
        self.command("git", "init", "-q", "-b", "main")
        self.command("git", "config", "user.name", "Recovery test")
        self.command("git", "config", "user.email", "recovery@example.invalid")
        self.command("git", "config", "core.hooksPath", "/dev/null")
        self.command("git", "add", ".")
        self.command("git", "commit", "-qm", "clean base")
        self.command("git", "update-ref", "refs/remotes/origin/main", "HEAD")
        (self.runtime / "context.md").write_text(
            "\n## This run\nRepair the dependency lockfile; preserve its configured patch.\n"
            "This isolated fixture has no application test scripts or footprint budget. "
            "Verify the repair with vp install --frozen-lockfile.\n")

    def executable(self, name, body):
        path = self.bin / name
        path.write_text("#!/usr/bin/env bash\nset -euo pipefail\n" + body + "\n")
        path.chmod(0o755)

    def run_step(self, step):
        directory = self.runtime if step.get("working-directory") == "${{ runner.temp }}" else self.root
        result = subprocess.run(["bash", "-e", "-o", "pipefail", "-c", step["run"]],
                                cwd=directory, env=self.env, text=True, capture_output=True)
        for line in Path(self.env["GITHUB_PATH"]).read_text().splitlines():
            if line not in self.env["PATH"].split(os.pathsep):
                self.env["PATH"] = line + os.pathsep + self.env["PATH"]
        return result

    def install_then_fix(self):
        first = next(i for i, step in enumerate(STEPS) if "npm install" in step.get("run", ""))
        fix = next(i for i, step in enumerate(STEPS) if step.get("id") == "fix")
        for step in STEPS[first:fix]:
            if "run" not in step:
                continue
            result = self.run_step(step)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        result = self.command("bash", str(ROOT / "scripts/claude-sync.sh"), "fix", "2", check=False)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        if LIVE:
            reply = json.loads((self.runtime / "fix-result").read_text())
            report = "Claude recovery smoke: " + json.dumps({
                "agent": "claude", "model": self.env["CLAUDE_MODEL"], "result": reply.get("subtype"),
                "cost_usd": reply.get("total_cost_usd"), "budget_usd": 2,
            })
            print(report, flush=True)
            summary = os.environ.get("GITHUB_STEP_SUMMARY")
            if summary:
                with open(summary, "a") as output:
                    output.write(report + "\n")
        else:
            order = self.env["UPSTREAM_RESOLVER_ORDER"].split(",")
            expected = order[0]
            if expected == "claude" and self.env.get("CLAUDE_FAIL") == "1":
                expected = order[1]
            self.assertTrue((self.runtime / f"{expected}-ran").exists())
        return self.run_step(step_with_id("verify-dependencies"))

    def break_lockfile(self):
        lock = self.expected.read_text()
        if LIVE:
            lock, count = re.subn(r"patch_hash=[a-f0-9]+", "patch_hash=" + "0" * 64, lock)
            self.assertGreater(count, 0, "Fixture must contain patched dependency references")
        else:
            lock = "broken patch hash\n"
        (self.root / "pnpm-lock.yaml").write_text(lock)
        self.command("git", "commit", "-qam", "inconsistent merge lockfile")
        self.env["EXPECT_FAILED_INSTALL"] = "1"

    def test_broken_lockfile_reaches_claude_and_must_pass_frozen_install(self):
        self.break_lockfile()
        failed = self.command("vp", "install", check=False)
        self.assertNotEqual(failed.returncode, 0)
        self.assertIn("ERR_PNPM_INCONSISTENT_PATCH_HASH", failed.stdout + failed.stderr)
        result = self.install_then_fix()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue((self.root / "pnpm-lock.yaml").exists())
        if LIVE:
            patched = self.root / "node_modules/bootstrap-fixture/index.js"
            self.assertEqual(patched.read_text(), "export const answer = 2;\n")

    @unittest.skipIf(LIVE, "The live smoke exercises one bounded repair only")
    def test_unrepaired_lockfile_blocks_validation(self):
        self.break_lockfile()
        self.env["LEAVE_BROKEN"] = "1"
        result = self.install_then_fix()
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("ERR_PNPM_INCONSISTENT_PATCH_HASH", result.stdout + result.stderr)

    @unittest.skipIf(LIVE, "The live smoke exercises one bounded repair only")
    def test_already_installable_candidate_still_reaches_claude(self):
        result = self.install_then_fix()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)

    @unittest.skipIf(LIVE, "The live smoke exercises one bounded Claude repair only")
    def test_pi_falls_back_when_claude_api_call_fails(self):
        self.break_lockfile()
        self.env["CLAUDE_FAIL"] = "1"
        self.env["CLAUDE_FAILURE_EXIT"] = "0"
        result = self.install_then_fix()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue((self.runtime / "claude-ran").exists())
        self.assertTrue((self.runtime / "pi-ran").exists())
        self.assertIn("agent=pi", Path(self.env["GITHUB_OUTPUT"]).read_text())

    @unittest.skipIf(LIVE, "The live smoke exercises one bounded Claude repair only")
    def test_pi_can_be_selected_as_first_resolver(self):
        self.env["UPSTREAM_RESOLVER_ORDER"] = "pi,claude"
        result = self.install_then_fix()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue((self.runtime / "pi-ran").exists())
        self.assertFalse((self.runtime / "claude-ran").exists())

    @unittest.skipIf(LIVE, "The live smoke exercises one bounded Claude repair only")
    def test_pi_review_returns_structured_findings(self):
        self.env["UPSTREAM_RESOLVER_ORDER"] = "pi,claude"
        (self.runtime / "pi-installed").touch()
        (self.runtime / "fix-base").write_text("HEAD\n")
        result = self.command("bash", str(ROOT / "scripts/claude-sync.sh"), "review", "4", check=False)
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertIn("agent=pi", Path(self.env["GITHUB_OUTPUT"]).read_text())
        self.assertIn("verdict=changes", Path(self.env["GITHUB_OUTPUT"]).read_text())
        self.assertEqual((self.runtime / "findings.md").read_text(), "- The mount was dropped.\n")
        self.assertIn("meta/muse-spark-1.3-contributor, xhigh, $0.04)",
                      Path(self.env["GITHUB_STEP_SUMMARY"]).read_text())

    @unittest.skipIf(LIVE, "The live smoke exercises one bounded Claude repair only")
    def test_claude_falls_back_when_pi_model_call_fails(self):
        self.break_lockfile()
        self.env["UPSTREAM_RESOLVER_ORDER"] = "pi,claude"
        self.env["PI_FAIL"] = "1"
        result = self.install_then_fix()
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        self.assertTrue((self.runtime / "pi-ran").exists())
        self.assertTrue((self.runtime / "claude-ran").exists())
        output = Path(self.env["GITHUB_OUTPUT"]).read_text()
        self.assertNotIn("agent=pi", output)
        self.assertIn("agent=claude", output)

    @unittest.skipIf(LIVE, "Covered locally without a model call")
    def test_toolchain_uses_clean_main_when_candidate_manifest_is_conflicted(self):
        (self.root / "package.json").write_text("<<<<<<< ours\ninvalid manifest\n>>>>>>> theirs\n")
        result = self.run_step(step_with_id("bootstrap"))
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        bootstrap = self.runtime / "claude-bootstrap"
        self.assertEqual(json.loads((bootstrap / "package.json").read_text())["name"], "recovery-fixture")
        setup = next(step for step in STEPS if step.get("uses", "").startswith("voidzero-dev/setup-vp@"))
        self.assertEqual(setup["with"]["working-directory"], "${{ runner.temp }}/claude-bootstrap")
        self.assertFalse(setup["with"]["run-install"])
        self.assertFalse(setup["with"]["cache"])

    @unittest.skipIf(LIVE, "Covered locally without a model call")
    def test_credential_names_are_masked_before_step_headers(self):
        names = {"ANTHROPIC_API_KEY", "AI_GATEWAY_API_KEY", "VERCEL_AI_GATEWAY_API_KEY"}
        expected = {f"::add-mask::{name}" for name in names}
        self.assertTrue(names.isdisjoint(WORKFLOW.get("env", {})))
        for job_id in ("bootstrap-tests", "resolve"):
            with self.subTest(job=job_id):
                job = WORKFLOW["jobs"][job_id]
                self.assertTrue(names.isdisjoint(job.get("env", {})))
                steps = job["steps"]
                mask = next((step for step in steps if step.get("id") == "mask-log-names"), None)
                self.assertIsNotNone(mask, "Register names in a preceding step, before env headers")
                mask_index = steps.index(mask)
                for step in steps[:mask_index + 1]:
                    for name in names:
                        self.assertNotIn(name, json.dumps(step))
                credential_steps = [index for index, step in enumerate(steps)
                                    if not names.isdisjoint(step.get("env", {}))]
                self.assertTrue(credential_steps)
                self.assertTrue(all(index > mask_index for index in credential_steps))
                self.assertNotIn("continue-on-error", mask)
                if job_id == "bootstrap-tests":
                    self.assertNotIn("if", mask)
                    result = subprocess.run(["bash", "-e", "-o", "pipefail", "-c", mask["run"]],
                                            cwd=ROOT, env={}, text=True, capture_output=True)
                else:
                    self.assertEqual(mask["if"], "steps.prepare.outputs.branch != ''")
                    self.assertEqual(mask.get("shell"), "bash", "The git show pipeline must fail closed")
                    helper = self.root / ".github/claude/mask-log-names.sh"
                    shutil.copyfile(ROOT / ".github/claude/mask-log-names.sh", helper)
                    self.command("git", "add", str(helper))
                    self.command("git", "commit", "-qm", "clean masking helper")
                    self.command("git", "update-ref", "refs/remotes/origin/main", "HEAD")
                    helper.unlink()  # A handed-off candidate can predate the helper.
                    result = self.run_step(mask)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertEqual(set(result.stdout.splitlines()), expected)
                self.assertEqual(result.stderr, "")
                if job_id == "resolve":
                    self.command("git", "commit", "-qam", "missing masking helper")
                    self.command("git", "update-ref", "refs/remotes/origin/main", "HEAD")
                    missing = self.run_step(mask)
                    self.assertNotEqual(missing.returncode, 0)
                    self.assertEqual(missing.stdout, "")

    @unittest.skipIf(LIVE, "Covered locally without a model call")
    def test_prepare_distinguishes_stale_and_active_repair_branches(self):
        base = self.command("git", "rev-parse", "HEAD").stdout.strip()
        self.command("git", "checkout", "-qb", "upstream")
        (self.root / "pnpm-lock.yaml").write_text("upstream\n")
        self.command("git", "commit", "-qam", "upstream changes lockfile")
        upstream = self.command("git", "rev-parse", "HEAD").stdout.strip()
        self.command("git", "checkout", "-q", "main")
        (self.root / "pnpm-lock.yaml").write_text("fork\n")
        self.command("git", "commit", "-qam", "fork changes lockfile")
        fork = self.command("git", "rev-parse", "HEAD").stdout.strip()
        conflict = self.command("git", "merge", "--no-edit", upstream, check=False)
        self.assertNotEqual(conflict.returncode, 0)
        self.assertIn("<<<<<<<", (self.root / "pnpm-lock.yaml").read_text())
        self.command("git", "add", "pnpm-lock.yaml")
        self.command("git", "commit", "-qm", "handoff", "-m", "Unresolved: pnpm-lock.yaml")
        merge = self.command("git", "rev-parse", "HEAD").stdout.strip()
        (self.root / "scripts").mkdir()
        (self.root / "scripts/fork-sync-excerpt.py").write_text(
            "import pathlib, sys\nprint(pathlib.Path(sys.argv[1]).read_text())\n")
        self.command("git", "add", "scripts")
        self.command("git", "commit", "-qm", "fixture log excerpt")
        (self.root / "pnpm-lock.yaml").write_text("resolved\n")
        self.command("git", "add", "pnpm-lock.yaml")
        clean_tree = self.command("git", "write-tree").stdout.strip()
        clean = self.command("git", "commit-tree", clean_tree, "-p", fork, "-p", upstream,
                             "-m", "clean candidate").stdout.strip()
        repository = "fixture/t3code"
        remote = self.temp / (repository + ".git")
        remote.parent.mkdir()
        self.command("git", "clone", "-q", "--bare", ".", str(remote))
        self.command("git", "--git-dir", str(remote), "update-ref", "refs/heads/main", fork)
        handoff = self.runtime / "handoff"
        handoff.mkdir()
        self.executable("gh", r'''
case "$1 $2" in
  'run view') printf '%s\n' "$MOCK_FAILURE" ;;
  'run download') test "$*" = "run download 42 -R fixture/t3code -n upstream-handoff-$SOURCE_ATTEMPT -D $RUNNER_TEMP/handoff" ;;
  'api --method')
    test "$*" = "api --method GET repos/fixture/t3code/pulls -f state=open -f head=fixture:sync/claude-old --jq length"
    test "$MOCK_PRS" != error
    printf '%s\n' "$MOCK_PRS"
    ;;
  *) exit 2 ;;
esac
''')
        self.env.update(GITHUB_REPOSITORY=repository, GITHUB_SERVER_URL=self.temp.as_uri(),
                        SOURCE_ATTEMPT="1", RUN_ID="42", RUN_URL="https://example.test/42")
        for label, candidate, tip, prs, attempt, failure, expected in (
            ("conflict, no repair branch", merge, None, "error", "1", "", ""),
            ("clean merge, failed check", clean, base, "0", "1", "FAIL fork test", ""),
            ("conflict takes precedence", merge, base, "0", "1", "ERR_PNPM_FETCH_429", ""),
            ("unmerged", merge, upstream, "error", "1", "", "has commits not on main"),
            ("open PR", merge, base, "1", "1", "", "has an open PR"),
            ("PR lookup error", merge, base, "error", "1", "", None),
            ("registry retry", clean, base, "0", "1", "ERR_PNPM_FETCH_429", "retry"),
            ("registry retry exhausted", clean, base, "0", "2", "ERR_PNPM_FETCH_429", None),
        ):
            with self.subTest(case=label):
                if tip:
                    self.command("git", "--git-dir", str(remote), "update-ref",
                                 "refs/heads/sync/claude-old", tip)
                output = Path(self.env["GITHUB_OUTPUT"])
                summary = Path(self.env["GITHUB_STEP_SUMMARY"])
                output.write_text("")
                summary.write_text("")
                bundle = handoff / "handoff.bundle"
                bundle.unlink(missing_ok=True)
                self.command("git", "update-ref", "refs/heads/main", candidate)
                self.command("git", "bundle", "create", str(bundle), fork + "..main")
                self.env.update(MOCK_PRS=prs, SOURCE_ATTEMPT=attempt, MOCK_FAILURE=failure)
                with tempfile.TemporaryDirectory(dir=self.temp) as checkout:
                    result = subprocess.run(["bash", "-c", step_with_id("prepare")["run"]],
                                            cwd=checkout, env=self.env, text=True, capture_output=True)
                if expected is None:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertEqual(output.read_text(), "")
                else:
                    self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                    if expected == "retry":
                        self.assertEqual(output.read_text(), "retry=true\n")
                    elif expected:
                        self.assertIn(expected, summary.read_text())
                        self.assertEqual(output.read_text(), "")
                    else:
                        self.assertIn("\nmode=fix\n", output.read_text())
                        self.assertIn("merge=" + candidate + "\n", output.read_text())
                        context = (self.runtime / "context.md").read_text()
                        if candidate == clean:
                            self.assertIn("FAIL fork test", context)
                        else:
                            self.assertIn("Conflict markers remain in: pnpm-lock.yaml", context)
                if tip:
                    actual = self.command("git", "--git-dir", str(remote), "rev-parse",
                                          "refs/heads/sync/claude-old").stdout.strip()
                    self.assertEqual(actual, tip)

    @unittest.skipIf(LIVE, "Covered locally without a model call")
    def test_submit_pushes_only_a_draft_branch_and_checks_exact_head(self):
        main = self.command("git", "rev-parse", "HEAD").stdout.strip()
        tree = self.command("git", "rev-parse", "HEAD^{tree}").stdout.strip()
        head = self.command("git", "commit-tree", tree, "-p", main, "-m", "repair").stdout.strip()
        branch = "sync/claude-20261206-1000-42-1"
        repository = "fixture/t3code"
        remote = self.temp / (repository + ".git")
        remote.parent.mkdir()
        self.command("git", "clone", "-q", "--bare", ".", str(remote))
        self.command("git", "update-ref", "refs/heads/resolved", head)
        self.command("git", "bundle", "create", str(self.runtime / "resolved.bundle"),
                     main + "..resolved")
        self.env.update(GITHUB_REPOSITORY=repository, GITHUB_SERVER_URL=self.temp.as_uri(),
                        BRANCH=branch, SOURCE_URL="https://example.test/42", SYNC_TOKEN="fixture",
                        REAL_GIT=shutil.which("git"), LOCAL_REMOTE=str(remote))
        self.executable("git", r'''
if [ "$1" = push ]; then
  test "$#" = 4
  test "$2" = -q
  test "$4" = "refs/heads/resolved:refs/heads/$BRANCH"
  exec "$REAL_GIT" push -q "$LOCAL_REMOTE" "$4"
fi
exec "$REAL_GIT" "$@"
''')
        self.executable("gh", r'''
printf '%s\n' "$*" >> "$RUNNER_TEMP/gh-calls"
case "$1 $2" in
  'pr create') test "$MOCK_PR" = ok; echo "https://example.test/pull/42" ;;
  'workflow run') test -e "$RUNNER_TEMP/gh-calls" ;;
  *) exit 2 ;;
esac
''')
        submit = WORKFLOW["jobs"]["submit"]["steps"][-1]
        for pr_result in ("missing-permission", "ok"):
            with self.subTest(pr_result=pr_result):
                self.env["MOCK_PR"] = pr_result
                calls = self.runtime / "gh-calls"
                calls.unlink(missing_ok=True)
                with tempfile.TemporaryDirectory(dir=self.temp) as checkout:
                    result = subprocess.run(["bash", "-c", submit["run"]], cwd=checkout,
                                            env=self.env, text=True, capture_output=True)
                actual = self.command("git", "--git-dir", str(remote), "rev-parse",
                                      "refs/heads/main", "refs/heads/" + branch).stdout.splitlines()
                self.assertEqual(actual, [main, head])
                self.assertIn(f"--base main --head {branch} --draft", calls.read_text())
                if pr_result == "ok":
                    self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                    self.assertIn(f"--ref main -f branch={branch} -f promote_only=true "
                                  f"-f expected_sha={head}", calls.read_text())
                else:
                    self.assertNotEqual(result.returncode, 0)
                    self.assertNotIn("workflow run", calls.read_text())

        validation = yaml.safe_load((ROOT / ".github/workflows/upstream-sync.yml").read_text())
        self.assertIn("!startsWith(inputs.branch, 'sync/claude-')", validation["jobs"]["push"]["if"])
        self.assertIn("inputs.expected_sha == ''", validation["jobs"]["push"]["if"])
        self.assertEqual(validation["jobs"]["repair-status"]["permissions"], {"statuses": "write"})

    @unittest.skipIf(LIVE, "Covered locally without a model call")
    def test_decision_request_is_logged_and_saved_without_rebuilding(self):
        question = "Choose upstream ACP 1.4.1 or keep the fork pin.\n"
        (self.root / ".claude-needs-decision.md").write_text(question)
        self.env.update(MERGE="HEAD", VERDICT="approve", FOLLOW_UP="unused", MODE="fix")
        step = next(step for step in STEPS if step.get("name") == "Rebuild one merge commit")
        result = self.run_step(step)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn(question, result.stdout)
        self.assertIn(question, Path(self.env["GITHUB_STEP_SUMMARY"]).read_text())
        self.assertFalse((self.runtime / "resolved.bundle").exists())
        decision_artifact = next(step for step in STEPS
                                 if step.get("with", {}).get("name") == "claude-decision")
        self.assertIn("always()", decision_artifact["if"])
        self.assertEqual(decision_artifact["with"]["path"],
                         ".claude-needs-decision.md")
        self.assertTrue(decision_artifact["with"]["include-hidden-files"])
        self.assertEqual((self.root / decision_artifact["with"]["path"]).read_text(), question)


if __name__ == "__main__":
    unittest.main()

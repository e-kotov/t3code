"""Check nightly selection against real annotated tags and independent upstream history."""
from datetime import date
import importlib.util
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

import yaml

sys.dont_write_bytecode = True

spec = importlib.util.spec_from_file_location("nightly", Path(__file__).with_name("fork-nightly-release.py"))
nightly = importlib.util.module_from_spec(spec)
spec.loader.exec_module(nightly)


class NightlyReleaseTest(unittest.TestCase):
    def test_release_ledger_and_unmerged_nightly_tags(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)

            def git(*args):
                return subprocess.check_output(["git", "-c", "user.name=Test", "-c",
                                               "user.email=test@example.invalid", *args],
                                              cwd=root, text=True).strip()

            def commit(text):
                (root / "source").write_text(text)
                git("add", ".")
                git("-c", "core.hooksPath=/dev/null", "commit", "-qm", text)
                return git("rev-parse", "HEAD")

            git("init", "-q")
            base = commit("upstream")
            git("tag", "v0.1.1-nightly.20261020.3411")
            git("tag", "-a", "v0.1.1-ek.1", "-m", "published checkpoint")
            head = commit("fork changes")
            git("tag", "-a", "v0.1.1-ek.7", "-m", "failed build still reserves a version")
            git("checkout", "-q", "--detach", base)
            commit("new unmerged upstream")
            git("tag", "v0.2.0-nightly.20261021.1")
            git("checkout", "-q", "--detach", head)
            releases = [{"tag_name": "v0.1.1-ek.1", "draft": False}]

            def plan():
                return nightly.plan(head, git("tag", "--merged", "HEAD", "--sort=-v:refname").splitlines(),
                                    git("tag").splitlines(), releases,
                                    lambda tag: git("rev-parse", f"{tag}^{{commit}}"), today=date(2026, 10, 26))

            self.assertEqual(plan()["version"], "0.1.1-ek.202610260001")
            git("tag", "-a", "v0.1.1-ek.202610260001", "-m", "draft")
            releases.append({"tag_name": "v0.1.1-ek.202610260001", "draft": True})
            self.assertEqual(plan()["version"], "0.1.1-ek.202610260002")
            releases[-1]["draft"] = False
            self.assertFalse(plan()["changed"])
            with self.assertRaisesRegex(ValueError, "No incorporated upstream nightly"):
                nightly.plan(head, [], [], [], lambda tag: "")

    def test_repair_only_a_published_core_with_no_mac_assets(self):
        version = "0.1.3-ek.202610260001"
        termux = f"t3-{version}-termux-arm64.tar.gz"
        release = {
            "tag_name": "v" + version, "draft": False, "prerelease": True,
            "assets": [{"name": name, "state": "uploaded"} for name in (
                "SHA256SUMS", f"T3-Code-EK-{version}-arm64.apk",
                f"t3-{version}-linux-x64.tar.gz", termux, termux + ".sha256")],
        }

        def plan():
            return nightly.plan("head", ["v0.1.3-nightly.20261026.1"], [], [release],
                                lambda _: "head", today=date(2026, 10, 26))

        self.assertFalse(plan()["changed"])
        self.assertEqual(plan()["mac_retry_version"], version)
        release["immutable"] = True
        self.assertNotIn("mac_retry_version", plan())
        release["immutable"] = False
        for name in (f"T3-Code-{version}-arm64.dmg", f"T3-Code-{version}-arm64.zip", "SHA256SUMS-mac"):
            release["assets"].append({"name": name, "state": "starter"})
            self.assertNotIn("mac_retry_version", plan())
            release["assets"].pop()
        release["assets"].pop()
        self.assertNotIn("mac_retry_version", plan())

    def test_nightly_triggers_and_final_check(self):
        path = Path(__file__).resolve().parents[1] / ".github/workflows/nightly-fork.yml"
        workflow = yaml.load(path.read_text(), Loader=yaml.BaseLoader)
        for event in ("pull_request", "push"):
            with self.subTest(event=event):
                self.assertIn("scripts/fork-nightly-release*.py", workflow["on"][event]["paths"])
        jobs = workflow["jobs"]
        gate = jobs["check"]
        self.assertCountEqual(gate["needs"], ["plan", "validate"])
        self.assertIn("always()", gate["if"])
        self.assertIn("check", jobs["publish"]["needs"])
        self.assertCountEqual(jobs["retry_mac"]["needs"], ["plan", "check"])
        self.assertIn("needs.plan.outputs.changed == 'false'", jobs["retry_mac"]["if"])
        self.assertIn("inputs.publish == true", jobs["retry_mac"]["if"])
        repair = jobs["retry_mac"]["steps"][0]["run"]
        self.assertIn("gh workflow run release-fork-mac.yml", repair)
        self.assertIn('-f version="$RELEASE_VERSION" -f commit="$CHECKED_SHA"', repair)
        self.assertNotIn("mac_only=true", repair)
        self.assertNotIn("git push", repair)
        for plan, changed, validation, passed in [
            ("success", "true", "success", True),
            ("success", "false", "skipped", True),
            ("failure", "false", "skipped", False),
            ("success", "true", "failure", False),
            ("success", "true", "cancelled", False),
            ("success", "true", "skipped", False),
            ("success", "", "skipped", False),
        ]:
            with self.subTest(plan=plan, changed=changed, validation=validation):
                env = dict(os.environ, PLAN_RESULT=plan, CHANGED=changed, VALIDATION_RESULT=validation)
                result = subprocess.run(["bash", "-eo", "pipefail", "-c", gate["steps"][0]["run"]],
                                        env=env, capture_output=True)
                self.assertEqual(result.returncode == 0, passed, result.stderr)

    def test_validation_matrix_covers_the_selected_packages_and_propagates_failures(self):
        root = Path(__file__).resolve().parents[1]
        with tempfile.TemporaryDirectory() as directory:
            # Record the real dispatcher commands without running a nested test suite.
            stub = Path(directory) / "record.sh"
            stub.write_text('vp() { echo "vp ${PWD##*/} ${FORK_VITEST_SHARD:-none} $*"; }\n')
            env = dict(os.environ, BASH_ENV=str(stub), RUNNER_TEMP=directory, UPSTREAM_SHA="HEAD",
                       FORK_CHANGED_CHECKS_BASE="HEAD", FORK_VITEST_SHARD="")

            def run(suite):
                return subprocess.run(["bash", "scripts/fork-upstream-sync.sh", "checks", suite],
                                      cwd=root, env=env, text=True, capture_output=True)

            def commands(files):
                lines = []
                for suite in nightly.validation_suites(files):
                    result = run(suite)
                    self.assertEqual(result.returncode, 0, result.stderr)
                    lines.extend(line for line in result.stdout.splitlines() if line.startswith("vp "))
                return lines

            release = commands(None)
            self.assertEqual(sum(" exec effect-tsgo " in line for line in release), 8)
            self.assertEqual(sum(" run check:changed " in line for line in release), 0)
            self.assertEqual(sum("Sidebar.logic.test.ts" in line for line in release), 1)
            self.assertEqual(sum("reactCompilerCoverage.test.ts" in line for line in release), 1)
            server = [line.split("--shard ")[1].split() for line in release if "src/ws.test.ts" in line]
            self.assertCountEqual([row[0] for row in server], ["1/4", "2/4", "3/4", "4/4"])
            self.assertEqual(len({tuple(row[1:]) for row in server}), 1)
            for files, count in [(2, 1), (250, 4)]:
                pr = commands(files)
                self.assertCountEqual([line for line in pr if " run check:changed " not in line], release)
                self.assertCountEqual([line.split()[2] for line in pr if " run check:changed " in line],
                                      [f"{i}/{count}" for i in range(1, count + 1)])
            stub.write_text("vp() { return 1; }\n")
            self.assertNotEqual(run("server-1/4").returncode, 0)
            self.assertNotEqual(run("unknown").returncode, 0)

    def test_date_counter_reserves_failed_tags_and_rolls_over_at_utc_midnight(self):
        def version(tags, day=date(2026, 10, 26)):
            return nightly.plan("head", ["v0.1.3-nightly.20261026.1"], tags, [],
                                lambda _: "", today=day)["version"]

        self.assertEqual(version(["v0.1.3-ek.12"]), "0.1.3-ek.202610260001")
        tags = ["v0.1.3-ek.202610260009", "v0.1.3-ek.202610260010",
                "v0.1.4-ek.202610260099"]
        self.assertEqual(version(tags), "0.1.3-ek.202610260011")
        self.assertEqual(version(tags, date(2026, 10, 27)), "0.1.3-ek.202610270001")
        with self.assertRaisesRegex(ValueError, "date counter"):
            version(["v0.1.3-ek.202610269999"])
        with self.assertRaisesRegex(ValueError, "date counter"):
            version(["v0.1.3-ek.202610270001"])
        versions = [version([]), version(["v0.1.3-ek.202610260008"]),
                    version(["v0.1.3-ek.202610260009"]), version(tags)]
        self.assertEqual(sorted(versions), versions)


if __name__ == "__main__":
    unittest.main()

"""Exercise the footprint gate against real Git histories, without project dependencies."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

SCRIPT = Path(__file__).with_name("fork-footprint-budget.py").resolve()


class FootprintBudgetTest(unittest.TestCase):
    def test_growth_shrinkage_new_mounts_and_unmerged_upstream(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)

            def git(*args):
                return subprocess.check_output(["git", *args], cwd=root, text=True).strip()

            def commit():
                git("add", ".")
                git("-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                    "-c", "core.hooksPath=/dev/null", "commit", "-qm", "fixture")

            git("init", "-q")
            (root / "mount.ts").write_text("upstream\n")
            (root / "untouched.ts").write_text("upstream\n")
            (root / "another.ts").write_text("upstream\n")
            (root / "README.md").write_text("upstream installation\n")
            commit()
            upstream = git("rev-parse", "HEAD")
            git("update-ref", "refs/remotes/upstream/main", upstream)
            (root / "mount.ts").write_text("upstream\nfork mount\n")
            (root / "scripts").mkdir()
            shutil.copyfile(SCRIPT, root / "scripts/fork-footprint-budget.py")
            (root / "fork-owned.ts").write_text("independent fork implementation\n")
            (root / "README.md").write_text("fork installation\n")
            commit()
            env = {k: v for k, v in os.environ.items() if k != "UPSTREAM_SHA"}

            def gate(*args, success=True):
                result = subprocess.run(["python3", "scripts/fork-footprint-budget.py", *args],
                                        cwd=root, env=env, capture_output=True, text=True)
                self.assertEqual(result.returncode, 0 if success else 1, result.stdout + result.stderr)
                return result.stdout

            gate("--write")
            self.assertEqual(json.loads((root / "scripts/fork-footprint-budget.json").read_text()),
                             {"files": {"mount.ts": 1}})
            gate()
            # README is deliberately fork-owned; source mounts remain budgeted below.
            (root / "README.md").write_text("fork guide\n" * 100)
            commit()
            gate()
            # A fetched upstream-only change must not consume the fork's budget.
            tree = git("rev-parse", upstream + "^{tree}")
            other = subprocess.check_output(
                ["git", "-c", "user.name=Test", "-c", "user.email=test@example.invalid",
                 "commit-tree", tree, "-p", upstream, "-m", "unmerged upstream"], cwd=root, text=True).strip()
            git("update-ref", "refs/remotes/upstream/main", other)
            gate()
            # Small growth warns against the fixed snapshot but does not refresh it.
            budget_path = root / "scripts/fork-footprint-budget.json"
            approved = budget_path.read_bytes()
            (root / "mount.ts").write_text("upstream\nfork mount\nmore fork logic\n")
            commit()
            self.assertIn("1 changed lines above its approved total", gate())
            self.assertEqual(budget_path.read_bytes(), approved)
            gate("--write")
            approved = budget_path.read_bytes()

            # Redistributing the same footprint no longer raises a separate size gate.
            (root / "mount.ts").write_text("upstream\nfork mount\n")
            (root / "untouched.ts").write_text("upstream\nmoved fork logic\n")
            commit()
            output = gate()
            self.assertIn("untouched.ts: 1 > 0", output)
            self.assertIn("mount.ts: 1 < 2", output)
            self.assertIn("approved total: 2", output)
            self.assertNotIn("above its approved total", output)
            self.assertEqual(budget_path.read_bytes(), approved)

            # The cap is inclusive and aggregate. Several individually small additions
            # share one allowance; a passing candidate does not grant 40 more lines.
            (root / "untouched.ts").write_text("upstream\n" + "fork logic\n" * 21)
            commit()
            self.assertIn("20 changed lines above its approved total", gate())
            (root / "another.ts").write_text("upstream\n" + "other logic\n" * 20)
            commit()
            self.assertIn("40 changed lines above its approved total", gate())
            self.assertEqual(budget_path.read_bytes(), approved)
            (root / "another.ts").write_text("upstream\n" + "other logic\n" * 21)
            commit()
            self.assertIn("exceeds the approved total by 41 changed lines", gate(success=False))

            # A partial shrink alone passes with a warning; --write still records
            # a baseline explicitly, and normal checks never write one.
            (root / "untouched.ts").write_text("upstream\n")
            (root / "another.ts").write_text("upstream\n")
            commit()
            output = gate()
            self.assertIn("shrank in upstream-owned files (warning)", output)
            self.assertIn("mount.ts: 1 < 2", output)
            gate("--write")
            self.assertEqual(json.loads(budget_path.read_text()), {"files": {"mount.ts": 1}})
            self.assertNotIn("warning", gate())
            # A fully reverted mount leaves no diff row but must still fail as dropped.
            (root / "mount.ts").write_text("upstream\n")
            commit()
            output = gate(success=False)
            self.assertIn("Fork integration was dropped (0 lines)", output)
            self.assertIn("mount.ts: 0 < 1", output)
            self.assertNotIn("untouched.ts", output)
            gate("--write")
            self.assertEqual(json.loads((root / "scripts/fork-footprint-budget.json").read_text()),
                             {"files": {}})
            gate()
            (root / "untouched.ts").unlink()
            commit()
            output = gate(success=False)
            self.assertIn("Upstream file deletions exceeded their approved budget", output)
            self.assertIn("untouched.ts: 1 > 0", output)


if __name__ == "__main__":
    unittest.main()

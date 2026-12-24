#!/usr/bin/env python3
"""Exercise the fork merge policy against real Git merges in isolated repositories."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

HELPER = Path(__file__).with_name("fork-merge-upstream.sh").resolve()


class ForkMergeTests(unittest.TestCase):
    def test_preserves_readme_and_merges_source(self):
        for appended in (False, True):
            with self.subTest(appended=appended), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                def git(*args):
                    return subprocess.run(["git", *args], cwd=root, check=True, capture_output=True, text=True).stdout.strip()
                git("init", "-b", "main")
                git("config", "user.email", "test@example.invalid")
                git("config", "user.name", "Test")
                (root / "README.md").write_text("original\n")
                (root / "source.ts").write_text("original\n")
                git("add", ".")
                git("commit", "-m", "base")
                git("branch", "upstream")
                (root / "README.md").write_text("fork landing\n" if not appended else "original\n")
                (root / "fork.ts").write_text("fork feature\n")
                git("add", ".")
                git("commit", "-m", "fork")
                fork = git("rev-parse", "HEAD")
                git("switch", "upstream")
                (root / "README.md").write_text("upstream installs\n" if not appended else "original\nnew upstream installs\n")
                (root / "source.ts").write_text("upstream change\n")
                git("commit", "-am", "upstream")
                upstream = git("rev-parse", "HEAD")
                git("switch", "main")
                subprocess.run(["bash", str(HELPER), "upstream", "merge"], cwd=root, check=True, capture_output=True)
                self.assertEqual((root / "README.md").read_text(), git("show", f"{fork}:README.md") + "\n")
                self.assertEqual((root / "source.ts").read_text(), "upstream change\n")
                git("merge-base", "--is-ancestor", upstream, "HEAD")

    def test_source_conflicts_still_block(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def git(*args):
                return subprocess.run(["git", *args], cwd=root, check=True, capture_output=True, text=True).stdout.strip()
            git("init", "-b", "main")
            git("config", "user.email", "test@example.invalid")
            git("config", "user.name", "Test")
            for name in ("README.md", "source.ts"):
                (root / name).write_text("original\n")
            git("add", ".")
            git("commit", "-m", "base")
            git("branch", "upstream")
            for branch, content in (("main", "fork\n"), ("upstream", "upstream\n")):
                git("switch", branch)
                for name in ("README.md", "source.ts"):
                    (root / name).write_text(content)
                git("commit", "-am", branch)
            git("switch", "main")
            head = git("rev-parse", "HEAD")
            result = subprocess.run(["bash", str(HELPER), "upstream", "merge"], cwd=root, capture_output=True)
            self.assertEqual(result.returncode, 1)
            self.assertEqual(git("rev-parse", "HEAD"), head)
            self.assertEqual(git("diff", "--name-only", "--diff-filter=U"), "source.ts")
            git("merge", "--abort")
            self.assertEqual(git("status", "--porcelain"), "")


    def diverge(self, root, files, fork, upstream):
        """Commit `files` as the base, then each side's edits on main and on upstream."""
        def git(*args):
            return subprocess.run(["git", *args], cwd=root, check=True, capture_output=True, text=True).stdout.strip()
        git("init", "-b", "main")
        git("config", "user.email", "test@example.invalid")
        git("config", "user.name", "Test")
        git("config", "rerere.enabled", "false")
        for name, content in {"README.md": "original\n", **files}.items():
            (root / name).parent.mkdir(parents=True, exist_ok=True)
            (root / name).write_text(content)
        git("add", ".")
        git("commit", "-m", "base")
        git("branch", "upstream")
        for branch, edits in (("main", fork), ("upstream", upstream)):
            git("switch", branch)
            for name, content in edits.items():
                if content is None:
                    (root / name).unlink()
                else:
                    (root / name).write_text(content)
            git("commit", "-am", branch)
        git("switch", "main")
        return git

    def test_route_tree_takes_upstream_for_regeneration(self):
        tree = "apps/web/src/routeTree.gen.ts"
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            git = self.diverge(root, {tree: "routes\n"}, {tree: "fork routes\n"}, {tree: "upstream routes\n"})
            subprocess.run(["bash", str(HELPER), "upstream", "merge"], cwd=root, check=True, capture_output=True)
            self.assertEqual((root / tree).read_text(), "upstream routes\n")
            self.assertIn("regenerates it", git("log", "-1", "--format=%B"))

    @unittest.skipUnless(shutil.which("mergiraf"), "mergiraf is not installed")
    def test_mergiraf_resolves_adjacent_imports(self):
        base = 'import { a } from "./a";\nimport { b } from "./b";\n\nexport const x = a + b;\n'
        fork = base.replace('"./a";\n', '"./a";\nimport { f } from "./f";\n')
        upstream = base.replace('"./a";\n', '"./a";\nimport { u } from "./u";\n')
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            git = self.diverge(root, {"source.ts": base}, {"source.ts": fork}, {"source.ts": upstream})
            subprocess.run(["bash", str(HELPER), "upstream", "merge"], cwd=root, check=True, capture_output=True)
            merged = (root / "source.ts").read_text()
            self.assertIn('import { f } from "./f";', merged)
            self.assertIn('import { u } from "./u";', merged)
            self.assertNotIn("<<<<<<<", merged)
            self.assertIn("Resolved by mergiraf", git("log", "-1", "--format=%B"))
            self.assertIn("source.ts", git("log", "-1", "--format=%B"))

    def merge(self, root):
        return subprocess.run(["bash", str(HELPER), "upstream", "merge"], cwd=root, capture_output=True, text=True)

    def test_file_only_upstream_deleted_blocks(self):
        """mergiraf finds no markers in such a file and would hand back the fork's copy as solved."""
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            git = self.diverge(root, {"index.ts": "export * from './a';\n"},
                               {"index.ts": "export * from './a';\nexport * from './fork';\n"}, {"index.ts": None})
            result = self.merge(root)
            self.assertEqual(result.returncode, 1, result.stdout)
            self.assertEqual(git("diff", "--name-only", "--diff-filter=U"), "index.ts")
            self.assertIn("index.ts: upstream deleted it", result.stdout)

    def test_file_the_fork_deleted_stays_deleted(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            git = self.diverge(root, {"old.ts": "one\n"}, {"old.ts": None}, {"old.ts": "two\n"})
            result = self.merge(root)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertFalse((root / "old.ts").exists())
            self.assertIn("old.ts", git("log", "-1", "--format=%B"))

    CATALOG = "apps/web/src/i18n/translations/de.json"

    def catalog(self, **entries):
        lines = ",\n".join(f'  "{key}": {json.dumps(value)}' for key, value in entries.items())
        return "{\n" + lines + "\n}\n"

    def test_catalogs_merge_by_entry(self):
        base = self.catalog(a="A", b="B", c="C")
        fork = self.catalog(a="A", f="F", b="B", c="C")
        upstream = self.catalog(a="A", u="U", c="C2")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.diverge(root, {self.CATALOG: base}, {self.CATALOG: fork}, {self.CATALOG: upstream})
            result = self.merge(root)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            merged = json.loads((root / self.CATALOG).read_text())
            self.assertEqual(merged, {"a": "A", "f": "F", "u": "U", "c": "C2"})

    def test_catalog_entry_translated_twice_blocks(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            git = self.diverge(root, {self.CATALOG: self.catalog(a="A")},
                               {self.CATALOG: self.catalog(a="fork")}, {self.CATALOG: self.catalog(a="upstream")})
            self.assertEqual(self.merge(root).returncode, 1)
            self.assertEqual(git("diff", "--name-only", "--diff-filter=U"), self.CATALOG)

    def test_imports_merge_by_name(self):
        """Upstream regroups imports while the fork adds one: nothing disagrees."""
        # Untouched lines between the edits, so only the imports can conflict.
        body = "\nexport const x = [a, b];\n\nexport const y = 1;\n\n"
        base = 'import { a, b, gone } from "pkg";\n' + body
        fork = 'import { a, b, f, gone } from "pkg";\nimport { g } from "./fork.ts";\n' + body + "f(g);\n"
        upstream = 'import { a } from "pkg/a";\nimport { b } from "pkg/b";\n' + body.replace("[a", "[1, a")
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.diverge(root, {"x.ts": base}, {"x.ts": fork}, {"x.ts": upstream})
            result = self.merge(root)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertEqual((root / "x.ts").read_text(),
                             'import { a } from "pkg/a";\nimport { b } from "pkg/b";\n'
                             'import { f } from "pkg";\nimport { g } from "./fork.ts";\n'
                             + body.replace("[a", "[1, a") + "f(g);\n")

    def test_a_name_both_sides_moved_blocks(self):
        body = "\nexport const x = a;\n"
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            git = self.diverge(root, {"x.ts": 'import { a } from "one";\n' + body},
                               {"x.ts": 'import { a } from "./fork.ts";\n' + body},
                               {"x.ts": 'import { a } from "two";\n' + body})
            self.assertEqual(self.merge(root).returncode, 1)
            self.assertEqual(git("diff", "--name-only", "--diff-filter=U"), "x.ts")

    def test_unresolved_import_after_a_clean_merge_is_reported(self):
        package = json.dumps({"name": "@t3tools/lib", "exports": {"./a": "./a.ts"}})
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self.diverge(root, {"lib/package.json": package, "lib/a.ts": "export const a = 1;\nexport const b = 2;\n",
                                "app.ts": "export {};\n"},
                         {"app.ts": 'import { b } from "@t3tools/lib/a";\nexport const c = b;\n'},
                         {"lib/a.ts": "export const a = 1;\n"})
            result = self.merge(root)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertIn('app.ts: "@t3tools/lib/a" does not export b', result.stdout)

    def test_additions_at_one_place_keep_both(self):
        base = "export const x = {\n  a: 1,\n};\n"
        cases = {
            # (fork, upstream, merges)
            "entries": ("  f: one(2),\n", "  u: 3,\n", True),
            "half a statement": ("  f: one(\n", "  u: 3,\n", False),
            "the same line": ("  shared: 9,\n  f: 2,\n", "  shared: 9,\n  u: 3,\n  v: 4,\n", False),
        }
        for name, (fork, upstream, merges) in cases.items():
            with self.subTest(name), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                add = lambda text: base.replace("  a: 1,\n", "  a: 1,\n" + text)
                git = self.diverge(root, {"x.txt": base}, {"x.txt": add(fork)}, {"x.txt": add(upstream)})
                result = self.merge(root)
                self.assertEqual(result.returncode, 0 if merges else 1, result.stdout + result.stderr)
                if merges:
                    self.assertEqual((root / "x.txt").read_text(), add(upstream + fork))
                    self.assertIn("check their order: x.txt", git("log", "-1", "--format=%B"))

if __name__ == "__main__":
    unittest.main()

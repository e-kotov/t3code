#!/usr/bin/env python3
"""Exercise the fork merge policy against real Git merges in isolated repositories."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

HELPER = Path(__file__).with_name("fork-merge-upstream.sh").resolve()
# CI sets FORK_REQUIRE_MERGIRAF where it installs mergiraf, so these tests cannot be skipped there.
needs_mergiraf = unittest.skipUnless(
    shutil.which("mergiraf") or os.environ.get("FORK_REQUIRE_MERGIRAF"), "mergiraf is not installed")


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

    @needs_mergiraf
    def test_mergiraf_resolves_what_no_other_step_covers(self):
        manifest = lambda **names: json.dumps({"dependencies": {"a": "1", **names}, "private": True}, indent=2) + "\n"
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            git = self.diverge(root, {"package.json": manifest()}, {"package.json": manifest(f="1")},
                               {"package.json": manifest(u="1")})
            result = self.merge(root)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
            self.assertEqual(json.loads((root / "package.json").read_text())["dependencies"], {"a": "1", "f": "1", "u": "1"})
            self.assertRegex(git("log", "-1", "--format=%B"), "Resolved by mergiraf [^:]+: package.json")

    @needs_mergiraf
    def test_mergiraf_never_gets_a_refused_file(self):
        """On its own mergiraf keeps both imports of one name and calls the file solved."""
        self.refused_files_stay_in_conflict(os.environ)

    def test_no_later_step_resolves_a_refused_file(self):
        """The same with a stand-in for mergiraf that solves whatever it is given."""
        with tempfile.TemporaryDirectory() as tools:
            stand_in = Path(tools, "mergiraf")
            stand_in.write_text('#!/bin/sh\n[ "$1" = --version ] && echo "mergiraf 0" || echo solved\n')
            stand_in.chmod(0o755)
            self.refused_files_stay_in_conflict({**os.environ, "PATH": f"{tools}:{os.environ['PATH']}"}, "solved\n")

    def refused_files_stay_in_conflict(self, environment, solved=None):
        code = "\nexport const x = 1;\n"
        kept = 'import { k } from "./k.ts";\n'
        cases = {
            "an entry translated twice": (
                self.CATALOG, self.catalog(a="A"), self.catalog(a="fork"), self.catalog(a="upstream")),
            "a catalog that is not one": (self.CATALOG, "{\n}\n", "{\n  fork\n}\n", "{\n  upstream\n}\n"),
            "one new name from two modules": (
                "x.ts", kept + code, kept + 'import { a } from "./fork.ts";\n' + code + "a();\n",
                kept + 'import { a } from "./upstream.ts";\n' + code),
            "an import removed and moved": (
                "x.ts", kept + 'import { a } from "one";\n' + code, kept + 'import { a } from "./fork.ts";\n' + code,
                kept + code),
            "a module loaded for its effects": (
                "x.ts", kept + code, 'import "./effects.ts";\n' + kept + code, 'import { u } from "./u.ts";\n' + kept + code),
        }
        for name, (path, base, fork, upstream) in cases.items():
            with self.subTest(name), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                git = self.diverge(root, {path: base, "other.txt": "one\n"}, {path: fork, "other.txt": "two\n"},
                                   {path: upstream, "other.txt": "three\n"})
                result = subprocess.run(["bash", str(HELPER), "upstream", "merge"], cwd=root, capture_output=True,
                                        text=True, env=environment)
                self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
                self.assertIn(path, git("diff", "--name-only", "--diff-filter=U").splitlines())
                self.assertIn("<<<<<<<", (root / path).read_text())
                self.assertIn(f"not resolved automatically: {path}", result.stdout)
                if solved:
                    # The stand-in did run, on the file nobody refused.
                    self.assertEqual((root / "other.txt").read_text(), solved)

    def test_a_step_that_crashes_resolves_nothing(self):
        """After a crash no later step may solve a file, not even one it would solve on its own."""
        kept, code = 'import { k } from "./k.ts";\n', "\nexport const x = 1;\n"
        # The import and additions steps each solve x.ts; the stand-in for mergiraf solves anything.
        sides = [{"x.ts": kept + added + code, "x.txt": text} for added, text in (
            ("", "one\n"), ('import { f } from "./f.ts";\n', "two\n"), ('import { u } from "./u.ts";\n', "three\n"))]
        for crashing in ("fork-merge-catalogs.py", "fork-merge-imports.py"):
            with self.subTest(crashing), tempfile.TemporaryDirectory() as tools, tempfile.TemporaryDirectory() as tmp:
                for script in HELPER.parent.glob("fork-merge-*"):
                    shutil.copy(script, tools)
                Path(tools, crashing).write_text("raise SystemExit(3)\n")
                stand_in = Path(tools, "mergiraf")
                stand_in.write_text("#!/bin/sh\necho solved\n")
                stand_in.chmod(0o755)
                root = Path(tmp)
                git = self.diverge(root, *sides)
                result = subprocess.run(["bash", str(Path(tools, HELPER.name)), "upstream", "merge"], cwd=root,
                                        capture_output=True, text=True,
                                        env={**os.environ, "PATH": f"{tools}:{os.environ['PATH']}"})
                self.assertEqual(result.returncode, 1, result.stdout + result.stderr)
                self.assertEqual(git("diff", "--name-only", "--diff-filter=U").splitlines(), ["x.ts", "x.txt"])
                for path in ("x.ts", "x.txt"):
                    self.assertIn("<<<<<<<", (root / path).read_text())
                    self.assertIn(f"not resolved automatically: {path}", result.stdout)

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

    def test_imports_keep_what_no_side_removed(self):
        """An unused name can be there to load its module, and `type` decides whether it loads."""
        code = "\nexport const x = 1;\n\nexport const y = 2;\n"
        kept = 'import { k } from "./k.ts";\n'
        cases = {
            # (base imports, fork imports, upstream imports, merged imports)
            "unused on both sides": (
                kept, kept + 'import { f } from "./f.ts";\n', kept + 'import { u } from "./u.ts";\n',
                kept + 'import { u } from "./u.ts";\nimport { f } from "./f.ts";\n'),
            "one default under two names": (
                kept, kept + 'import Fork from "./d.ts";\n', kept + 'import Upstream from "./d.ts";\n',
                kept + 'import Upstream from "./d.ts";\nimport Fork from "./d.ts";\n'),
            "two defaults and a name": (
                kept, kept + 'import Fork, { f } from "./d.ts";\n', kept + 'import Upstream, { u } from "./d.ts";\n',
                kept + 'import Fork from "./d.ts";\nimport Upstream, { u, f } from "./d.ts";\n'),
            "a type that loads its module": (
                kept, kept + 'import { type F } from "./f.ts";\n', kept + 'import type { U } from "./u.ts";\n',
                kept + 'import type { U } from "./u.ts";\nimport { type F } from "./f.ts";\n'),
            "removed by upstream": (
                kept + 'import { a } from "./a.ts";\n', kept + 'import { a } from "./a.ts";\nimport { f } from "./f.ts";\n',
                kept, kept + 'import { f } from "./f.ts";\n'),
        }
        for name, (base, fork, upstream, merged) in cases.items():
            with self.subTest(name), tempfile.TemporaryDirectory() as tmp:
                root = Path(tmp)
                self.diverge(root, {"x.ts": base + code}, {"x.ts": fork + code}, {"x.ts": upstream + code})
                result = self.merge(root)
                self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
                self.assertEqual((root / "x.ts").read_text(), merged + code)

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

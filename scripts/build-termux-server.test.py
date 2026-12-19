#!/usr/bin/env python3
import importlib.util
import json
from pathlib import Path
import tarfile
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location("bundle", Path(__file__).with_name("build-termux-server.py"))
bundle = importlib.util.module_from_spec(spec)
spec.loader.exec_module(bundle)


def write_npm_lock(packages):
    def run(args, cwd, **kwargs):
        (Path(cwd) / "package-lock.json").write_text(json.dumps({"packages": {"": {}, **packages}}))
    return run


class RecipeTests(unittest.TestCase):
    def test_packages_application_dependencies_from_single_or_multi_document_lockfiles(self):
        application = """lockfileVersion: '9.0'
importers:
  apps/server:
    dependencies:
      node-pty:
        version: 1.2.0-beta.15(patch_hash=x)
      onnxruntime-node:
        version: 1.31.1
  apps/desktop:
    dependencies:
      ffi-rs:
        version: 1.3.2
packages:
  onnxruntime-node@1.31.1:
    os: [win32, darwin, linux]
"""
        metadata = """---
lockfileVersion: '9.0'
importers:
  .:
    packageManagerDependencies:
      pnpm:
        version: 12.14.0
---
"""
        for lockfile in (application, metadata + application):
            with self.subTest(multi_document=lockfile.startswith("---")):
                with tempfile.TemporaryDirectory() as temporary:
                    root = Path(temporary)
                    source = root / "bundle"
                    (source / "client").mkdir(parents=True)
                    (source / "bin.mjs").write_text("// server fixture\n")
                    (source / "client/index.html").write_text("<html></html>\n")
                    (root / "pnpm-lock.yaml").write_text(lockfile)
                    (root / "pnpm-workspace.yaml").write_text("{}\n")
                    output = root / "output"
                    # The parser and archive are real; Node selection and npm resolution are external.
                    names = '["node-pty", "ffi-rs", "onnxruntime-node"]'
                    with patch.object(bundle.subprocess, "check_output", return_value=names), \
                            patch.object(bundle.subprocess, "run", side_effect=write_npm_lock({})):
                        bundle.build(root, source, output, "0.0.0-ek.1")
                    archive = output / "t3-0.0.0-ek.1-termux-arm64.tar.gz"
                    with tarfile.open(archive) as contents:
                        with contents.extractfile("package.json") as metadata_file:
                            package = json.load(metadata_file)
                        self.assertEqual(package["dependencies"], {
                            "node-pty": "1.2.0-beta.15", "ffi-rs": "1.3.2",
                        })
                        self.assertEqual(package["optionalDependencies"], {"onnxruntime-node": "1.31.1"})
                        self.assertIn("dist/client/index.html", contents.getnames())
                    self.assertTrue(archive.with_name(archive.name + ".sha256").is_file())

    def test_rejects_missing_or_ambiguous_application_documents(self):
        application = "importers:\n  apps/server: {}\n  apps/desktop: {}\n"
        for lockfile in ("", "importers: {'.': {}}", application + "---\n" + application):
            with self.subTest(lockfile=lockfile):
                with self.assertRaisesRegex(ValueError, "exactly one lockfile document"):
                    bundle.application_lockfile(lockfile)

    def test_locked_versions_and_only_applicable_patches(self):
        lock = {"importers": {
            "apps/server": {"dependencies": {"node-pty": {"version": "1.2.0-beta.15(patch_hash=x)"}}},
            "apps/desktop": {"dependencies": {"ffi-rs": {"version": "1.3.2"}}},
        }}
        dependencies, patches = bundle.runtime_recipe(lock, {"patchedDependencies": {
            "node-pty@1.2.0-beta.15": "patches/pty.patch",
            "node-pty@1.1.0": "patches/old.patch",
            "other@2.0.0": "patches/other.patch",
        }}, ["node-pty", "ffi-rs"])
        self.assertEqual(dependencies, {"node-pty": "1.2.0-beta.15", "ffi-rs": "1.3.2"})
        self.assertEqual(patches, [{"package": "node-pty", "path": "patches/pty.patch"}])

    def test_non_registry_resolution_is_rejected(self):
        lock = {"importers": {"apps/server": {"dependencies": {"node-pty": {"version": "link:../pty"}}},
                              "apps/desktop": {"dependencies": {}}}}
        with self.assertRaises(ValueError):
            bundle.runtime_recipe(lock, {}, ["node-pty"])

    def test_platform_fields_follow_npm_semantics(self):
        self.assertTrue(bundle.installs_on_termux({}))
        self.assertTrue(bundle.installs_on_termux({"os": ["linux", "android"], "cpu": ["arm64"]}))
        self.assertTrue(bundle.installs_on_termux({"os": ["!win32"]}))
        self.assertFalse(bundle.installs_on_termux({"os": ["win32", "darwin", "linux"]}))
        self.assertFalse(bundle.installs_on_termux({"os": ["!android"]}))
        self.assertFalse(bundle.installs_on_termux({"cpu": ["x64"]}))

    def test_build_fails_when_a_required_package_cannot_install_on_android(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            source = root / "bundle"
            (source / "client").mkdir(parents=True)
            (source / "bin.mjs").write_text("// server fixture\n")
            (source / "client/index.html").write_text("<html></html>\n")
            (root / "pnpm-lock.yaml").write_text(
                "importers:\n  apps/server:\n    dependencies:\n      a:\n        version: 1.0.0\n"
                "  apps/desktop:\n    dependencies:\n      ffi-rs:\n        version: 1.3.2\n")
            (root / "pnpm-workspace.yaml").write_text("{}\n")
            # A transitive requirement with a platform list is invisible to the top-level split.
            lock = write_npm_lock({
                "node_modules/a": {}, "node_modules/linux-only": {"os": ["linux"]},
                "node_modules/skipped": {"os": ["darwin"], "optional": True},
            })
            with patch.object(bundle.subprocess, "check_output", return_value='["a"]'), \
                    patch.object(bundle.subprocess, "run", side_effect=lock):
                with self.assertRaisesRegex(ValueError, "Android arm64: node_modules/linux-only$"):
                    bundle.build(root, source, root / "output", "0.0.0-ek.1")
            self.assertFalse((root / "output/t3-0.0.0-ek.1-termux-arm64.tar.gz").exists())


if __name__ == "__main__":
    unittest.main()

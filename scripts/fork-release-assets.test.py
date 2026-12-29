"""Release split tests use only synthetic assets and never contact GitHub."""
import importlib.util
import json
import os
import shutil
import subprocess
from pathlib import Path
import tempfile
import unittest

import yaml

spec = importlib.util.spec_from_file_location("assets", Path(__file__).with_name("fork-release-assets.py"))
assets = importlib.util.module_from_spec(spec)
spec.loader.exec_module(assets)

VERSION = "0.1.19-ek.202612280001"
BUILD_SHA = "1" * 40
ROOT = Path(__file__).resolve().parents[1]


def fake_assets(kind, root):
    root.mkdir()
    expected = assets.names(kind, VERSION)
    for name in expected:
        (root / name).write_bytes(name.encode())
    if kind == "core":
        termux = expected[-2]
        (root / expected[-1]).write_text(f"{assets.digest(root / termux)}  {termux}\n")
    return expected


def release(*directories):
    return {
        "tag_name": "v" + VERSION, "draft": False, "prerelease": True,
        "body": "Core release.\n\nBuild commit: " + BUILD_SHA + ".",
        "assets": [
            {"name": file.name, "digest": "sha256:" + assets.digest(file),
             "size": file.stat().st_size, "state": "uploaded"}
            for directory in directories for file in directory.iterdir()
        ],
    }


class ReleaseAssetsTest(unittest.TestCase):
    def test_core_collection_and_immutable_manifest(self):
        with tempfile.TemporaryDirectory() as directory:
            core, mac = Path(directory) / "core", Path(directory) / "mac"
            expected = fake_assets("core", core)
            original = assets.collect("core", VERSION, core)
            self.assertEqual(set(original), set(expected))
            manifest = core / "SHA256SUMS"
            before = manifest.read_bytes()
            fake_assets("mac", mac)
            assets.collect("mac", VERSION, mac)
            combined = release(core, mac)
            self.assertEqual(assets.verify_remote("core", VERSION, combined, manifest, BUILD_SHA), original)
            self.assertEqual(assets.verify_files("core", VERSION, core), original)
            self.assertEqual(manifest.read_bytes(), before)
            self.assertNotIn(".dmg", before.decode())

    def test_collection_rejects_missing_unexpected_or_wrong_termux_checksum(self):
        with tempfile.TemporaryDirectory() as directory:
            core = Path(directory) / "core"
            expected = fake_assets("core", core)
            extra = core / "unsigned.dmg"
            extra.write_bytes(b"unexpected")
            with self.assertRaisesRegex(ValueError, "inventory"):
                assets.collect("core", VERSION, core)
            extra.unlink()
            (core / expected[-1]).write_text("0" * 64 + "  " + expected[-2] + "\n")
            with self.assertRaisesRegex(ValueError, "Termux"):
                assets.collect("core", VERSION, core)
            (core / expected[0]).unlink()
            with self.assertRaisesRegex(ValueError, "inventory"):
                assets.collect("core", VERSION, core)
            self.assertFalse((core / "SHA256SUMS").exists())

    def test_mac_attachment_retries_only_identical_existing_assets(self):
        with tempfile.TemporaryDirectory() as directory:
            core, mac = Path(directory) / "core", Path(directory) / "mac"
            fake_assets("core", core)
            assets.collect("core", VERSION, core)
            dmg, zip_file = fake_assets("mac", mac)
            assets.collect("mac", VERSION, mac)
            manifest = assets.manifest_name("mac")
            published = release(core)
            self.assertEqual(assets.mac_missing(VERSION, published, mac, BUILD_SHA), [dmg, zip_file, manifest])
            published["assets"].append(next(a for a in release(mac)["assets"] if a["name"] == dmg))
            self.assertEqual(assets.mac_missing(VERSION, published, mac, BUILD_SHA), [zip_file, manifest])
            # A failed GitHub upload can reserve a zero-byte starter. Do not
            # upload over it or clean it up automatically.
            published["assets"].append({"name": zip_file, "state": "starter", "size": 0, "digest": None})
            with self.assertRaisesRegex(ValueError, "Empty starter asset needs operator review"):
                assets.mac_missing(VERSION, published, mac, BUILD_SHA)
            published["assets"].pop()
            published["assets"][-1]["digest"] = "sha256:" + "0" * 64
            with self.assertRaisesRegex(ValueError, "Refusing to replace"):
                assets.mac_missing(VERSION, published, mac, BUILD_SHA)
            complete = release(core, mac)
            self.assertEqual(assets.mac_missing(VERSION, complete, mac, BUILD_SHA), [])
            self.assertEqual(assets.verify_remote("mac", VERSION, complete, mac / manifest, BUILD_SHA)[dmg],
                             assets.digest(mac / dmg))
            complete["assets"] = [asset for asset in complete["assets"] if asset["name"] != zip_file]
            with self.assertRaisesRegex(ValueError, "completion manifest"):
                assets.mac_missing(VERSION, complete, mac, BUILD_SHA)

    def test_remote_verification_rejects_wrong_identity_bad_digest_duplicate_and_missing(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory) / "core"
            fake_assets("core", root)
            assets.collect("core", VERSION, root)
            manifest = root / "SHA256SUMS"
            for change in (
                lambda r: r.update(tag_name="v0.0.0-ek.1"),
                lambda r: r.update(draft=True),
                lambda r: r.update(prerelease=False),
                lambda r: r.update(immutable=True),
                lambda r: r.update(body="No build commit"),
                lambda r: r.update(body="Build commit: " + "2" * 40 + "."),
                lambda r: r.update(body=r["body"] + "\nBuild commit: " + BUILD_SHA + "."),
                lambda r: r["assets"][0].update(state="starter"),
                lambda r: r["assets"][0].update(digest="sha256:" + "0" * 64),
                lambda r: r["assets"].append(r["assets"][0]),
                lambda r: r["assets"].pop(0),
            ):
                candidate = release(root)
                change(candidate)
                with self.assertRaises(ValueError):
                    assets.verify_remote("core", VERSION, candidate, manifest, BUILD_SHA)
            manifest.write_text(manifest.read_text() + manifest.read_text())
            with self.assertRaisesRegex(ValueError, "duplicate"):
                assets.verify_files("core", VERSION, root)

    def test_core_recovery_retries_an_identical_release_without_recreating_it(self):
        workflow = yaml.load((ROOT / ".github/workflows/publish-fork-artifacts.yml").read_text(),
                             Loader=yaml.BaseLoader)
        step = next(s for s in workflow["jobs"]["publish"]["steps"] if s.get("id") == "publish")
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            core = tmp / "assets"
            fake_assets("core", core)
            assets.collect("core", VERSION, core)
            published = release(core)
            (tmp / "published.json").write_text(json.dumps(published))
            (tmp / "scripts").mkdir()
            shutil.copyfile(ROOT / "scripts/fork-release-assets.py", tmp / "scripts/fork-release-assets.py")
            bin_dir = tmp / "bin"
            bin_dir.mkdir()
            fake_gh = bin_dir / "gh"
            fake_gh.write_text("""#!/usr/bin/env python3
import os, sys
from pathlib import Path
root = Path(os.environ["RUNNER_TEMP"])
args = sys.argv[1:]
if args[0:2] == ["api", "repos/e-kotov/t3code/commits/v" + os.environ["VERSION"]]:
    print(os.environ["RELEASE_SHA"])
elif args[0:2] == ["api", "repos/e-kotov/t3code/releases/tags/v" + os.environ["VERSION"]]:
    if not (root / "created").exists():
        sys.exit(1)
    if (root / "fail-once").exists():
        (root / "fail-once").unlink()
        sys.exit(1)
    print((root / "published.json").read_text())
elif args[0:2] == ["release", "create"]:
    if (root / "created").exists():
        sys.exit(1)
    (root / "created").write_text("one")
else:
    raise SystemExit("Unexpected fake gh call: " + repr(args))
""")
            fake_gh.chmod(0o755)
            env = dict(os.environ, PATH=str(bin_dir) + os.pathsep + os.environ["PATH"],
                       RUNNER_TEMP=str(tmp), GITHUB_REPOSITORY="e-kotov/t3code",
                       VERSION=VERSION, RELEASE_SHA=BUILD_SHA, KIND="core",
                       GH_TOKEN="synthetic", GITHUB_OUTPUT=str(tmp / "output"),
                       GITHUB_STEP_SUMMARY=str(tmp / "summary"))
            def run():
                (tmp / "output").write_text("")
                return subprocess.run(["bash", "-c", step["run"]], cwd=tmp, env=env,
                                      capture_output=True, text=True)
            # Simulate the API failing just after a successful creation.
            (tmp / "fail-once").touch()
            self.assertNotEqual(run().returncode, 0)
            self.assertEqual((tmp / "created").read_text(), "one")
            result = run()
            self.assertEqual(result.returncode, 0, result.stderr)
            output = (tmp / "output").read_text()
            self.assertIn("core_manifest_sha256=" + assets.digest(core / "SHA256SUMS"), output)
            self.assertIn("mac_needed=true", output)

            # Existing partial Mac assets must not cause another Mac build.
            published["assets"].append({"name": assets.names("mac", VERSION)[0],
                                        "state": "starter", "size": 0, "digest": None})
            (tmp / "published.json").write_text(json.dumps(published))
            result = run()
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn("mac_needed=false", (tmp / "output").read_text())

            published["assets"][0]["digest"] = "sha256:" + "0" * 64
            (tmp / "published.json").write_text(json.dumps(published))
            self.assertNotEqual(run().returncode, 0)
            self.assertEqual((tmp / "output").read_text(), "")

    def test_workflow_gates_do_not_wait_for_mac_or_allow_unsigned_upload(self):
        def read(name):
            return yaml.load((ROOT / ".github/workflows" / name).read_text(), Loader=yaml.BaseLoader)

        core = read("release-fork.yml")
        mac = read("release-fork-mac.yml")
        recovery = read("publish-fork-artifacts.yml")
        jobs = core["jobs"]
        mac_jobs = mac["jobs"]
        self.assertEqual(set(jobs), {"prepare", "bundle", "linux_server", "android",
                                    "core_collect", "release", "mac_handoff"})
        self.assertEqual(set(mac_jobs), {"prepare", "bundle", "mac", "mac_signed",
                                        "mac_publish", "homebrew_tap"})
        self.assertEqual(core["concurrency"], mac["concurrency"])
        self.assertEqual(core["concurrency"], recovery["concurrency"])
        self.assertEqual(mac["on"].keys(), {"workflow_dispatch"})
        self.assertCountEqual(jobs["core_collect"]["needs"], ["prepare", "bundle", "linux_server", "android"])
        self.assertCountEqual(jobs["release"]["needs"], ["prepare", "core_collect"])
        self.assertEqual(jobs["release"]["if"], "inputs.publish && !inputs.mac_only")
        self.assertCountEqual(jobs["mac_handoff"]["needs"], ["prepare", "release"])
        handoff = jobs["mac_handoff"]
        self.assertIn("inputs.publish", handoff["if"])
        self.assertIn("needs.prepare.result == 'success'", handoff["if"])
        self.assertIn("needs.release.result == 'success' && needs.release.outputs.mac_needed == 'true'",
                      handoff["if"])
        self.assertEqual(jobs["release"]["outputs"]["mac_needed"], "${{ steps.core.outputs.mac_needed }}")
        self.assertIn("mac_needed=false", jobs["release"]["steps"][-1]["run"])
        self.assertIn("inputs.mac_only && needs.release.result == 'skipped'", handoff["if"])
        self.assertEqual(handoff["permissions"], {"contents": "read", "actions": "write"})
        self.assertEqual(core["permissions"]["actions"], "read")
        self.assertEqual(handoff["steps"][0]["env"]["GH_TOKEN"], "${{ github.token }}")
        self.assertIn("gh workflow run release-fork-mac.yml", handoff["steps"][0]["run"])
        self.assertNotIn("git push", handoff["steps"][0]["run"])
        self.assertNotIn("continue-on-error", handoff)
        self.assertEqual(recovery["jobs"]["mac_handoff"]["if"],
                         "needs.publish.outputs.kind == 'core' && needs.publish.outputs.mac_needed == 'true'")
        self.assertEqual(recovery["jobs"]["mac_handoff"]["needs"], "publish")
        self.assertCountEqual(mac_jobs["mac_signed"]["needs"], ["prepare", "mac"])
        self.assertCountEqual(mac_jobs["mac_publish"]["needs"], ["prepare", "mac_signed"])
        self.assertCountEqual(mac_jobs["homebrew_tap"]["needs"], ["prepare", "mac_publish"])
        self.assertIn("needs.mac_publish.result == 'success'", mac_jobs["homebrew_tap"]["if"])
        self.assertIn("needs.prepare.outputs.build == 'false' && needs.mac_publish.result == 'skipped'",
                      mac_jobs["homebrew_tap"]["if"])
        for job in ("bundle", "core_collect", "linux_server", "android"):
            self.assertEqual(jobs[job]["if"], "!inputs.mac_only")
        self.assertEqual(mac_jobs["bundle"]["if"], "needs.prepare.outputs.build == 'true'")
        self.assertEqual(jobs["android"]["env"]["T3CODE_FORK_VERSION_CODE"], "${{ github.run_number }}")
        download = [
            step["with"]["name"] for step in jobs["core_collect"]["steps"]
            if "download-artifact" in step.get("uses", "")
        ]
        self.assertCountEqual(download, ["fork-linux-server", "fork-android", "fork-termux-server"])
        self.assertIn("js-bundle", [step["with"]["name"] for step in jobs["bundle"]["steps"]
                                   if "upload-artifact" in step.get("uses", "")])
        self.assertNotIn("--clobber", (ROOT / ".github/workflows/release-fork.yml").read_text())
        self.assertNotIn("--clobber", (ROOT / ".github/workflows/release-fork-mac.yml").read_text())
        self.assertIn("fork-mac-signed", mac_jobs["mac_publish"]["steps"][1]["with"]["name"])
        for step in jobs["release"]["steps"]:
            if "gh release create" in step.get("run", ""):
                self.assertEqual(step["if"], "inputs.publish")
                self.assertNotIn("assets/* --repo", step["run"])
                self.assertIn("mv assets/BUILD.json", step["run"])
                self.assertIn("verify-remote core", step["run"])
                self.assertIn("assets/SHA256SUMS", step["run"])
        self.assertIn("verify-remote core", jobs["release"]["steps"][-1]["run"])
        self.assertIn("verify-remote core", mac_jobs["prepare"]["steps"][-1]["run"])
        self.assertIn("Core manifest changed after handoff", mac_jobs["prepare"]["steps"][-1]["run"])
        self.assertIn("Core manifest changed during Mac build", mac_jobs["mac_publish"]["steps"][-1]["run"])
        self.assertIn('-f core_manifest_sha256="$CORE_MANIFEST_SHA256"', handoff["steps"][0]["run"])
        self.assertIn("verify-remote mac", mac_jobs["prepare"]["steps"][-1]["run"])
        self.assertIn("verify-remote core", mac_jobs["mac_publish"]["steps"][-1]["run"])
        self.assertIn("verify-remote mac", mac_jobs["mac_publish"]["steps"][-1]["run"])
        self.assertIn("verify-remote mac", mac_jobs["homebrew_tap"]["steps"][-1]["run"])


if __name__ == "__main__":
    unittest.main()

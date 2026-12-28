"""Release split tests use only synthetic assets and never contact GitHub."""
import importlib.util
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

    def test_workflow_gates_do_not_wait_for_mac_or_allow_unsigned_upload(self):
        workflow = yaml.load((ROOT / ".github/workflows/release-fork.yml").read_text(), Loader=yaml.BaseLoader)
        jobs = workflow["jobs"]
        self.assertCountEqual(jobs["core_collect"]["needs"], ["prepare", "bundle", "linux_server", "android"])
        self.assertCountEqual(jobs["release"]["needs"], ["prepare", "core_collect"])
        self.assertEqual(jobs["release"]["if"], "inputs.publish && !inputs.mac_only")
        self.assertCountEqual(jobs["mac_signed"]["needs"], ["prepare", "mac"])
        self.assertCountEqual(jobs["mac_publish"]["needs"], ["prepare", "mac_signed", "release"])
        self.assertIn("needs.mac_signed.result == 'success'", jobs["mac_publish"]["if"])
        self.assertIn("inputs.mac_only && needs.release.result == 'skipped'", jobs["mac_publish"]["if"])
        self.assertIn("inputs.publish", jobs["mac_publish"]["if"])
        self.assertCountEqual(jobs["homebrew_tap"]["needs"], ["prepare", "mac_publish"])
        self.assertIn("needs.mac_publish.result == 'success'", jobs["homebrew_tap"]["if"])
        for job in ("core_collect", "linux_server", "android"):
            self.assertEqual(jobs[job]["if"], "!inputs.mac_only")
        self.assertEqual(jobs["android"]["env"]["T3CODE_FORK_VERSION_CODE"], "${{ github.run_number }}")
        download = [
            step["with"]["name"] for step in jobs["core_collect"]["steps"]
            if "download-artifact" in step.get("uses", "")
        ]
        self.assertCountEqual(download, ["fork-linux-server", "fork-android", "fork-termux-server"])
        self.assertNotIn("--clobber", (ROOT / ".github/workflows/release-fork.yml").read_text())
        self.assertIn("fork-mac-signed", jobs["mac_publish"]["steps"][1]["with"]["name"])
        for step in jobs["release"]["steps"]:
            if "gh release create" in step.get("run", ""):
                self.assertEqual(step["if"], "inputs.publish")
                self.assertNotIn("assets/* --repo", step["run"])
                self.assertIn("mv assets/BUILD.json", step["run"])
                self.assertIn("verify-remote core", step["run"])
                self.assertIn("assets/SHA256SUMS", step["run"])


if __name__ == "__main__":
    unittest.main()

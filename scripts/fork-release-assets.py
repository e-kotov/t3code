#!/usr/bin/env python3
"""Verify the independently published core and signed Mac asset sets."""
import argparse
import hashlib
import json
from pathlib import Path
import re

VERSION = re.compile(r"[0-9]+\.[0-9]+\.[0-9]+-ek\.[0-9]+")
SHA256 = re.compile(r"[0-9a-f]{64}")


def names(kind, version):
    if not VERSION.fullmatch(version):
        raise ValueError("Invalid fork version")
    if kind == "core":
        termux = f"t3-{version}-termux-arm64.tar.gz"
        return (
            f"T3-Code-EK-{version}-arm64.apk",
            f"t3-{version}-linux-x64.tar.gz",
            termux,
            termux + ".sha256",
        )
    if kind == "mac":
        return (f"T3-Code-{version}-arm64.dmg", f"T3-Code-{version}-arm64.zip")
    raise ValueError("Unknown asset set")


def manifest_name(kind):
    return "SHA256SUMS" if kind == "core" else "SHA256SUMS-mac"


def digest(path):
    if not path.is_file() or path.is_symlink() or path.stat().st_size == 0:
        raise ValueError(f"Missing, empty or non-regular asset: {path.name}")
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def read_manifest(path, expected):
    digest(path)
    entries = {}
    for line in path.read_text().splitlines():
        # sha256sum emits two spaces (or space-star) before the file name.
        match = re.fullmatch(r"([0-9a-f]{64}) [ *](.+)", line)
        if not match or match[2] not in expected or match[2] in entries:
            raise ValueError("Unexpected or duplicate entry in " + path.name)
        entries[match[2]] = match[1]
    if set(entries) != set(expected):
        raise ValueError("Incomplete manifest: " + path.name)
    return entries


def collect(kind, version, root):
    expected = names(kind, version)
    if {p.name for p in root.iterdir()} != set(expected):
        raise ValueError(f"Unexpected {kind} asset inventory")
    entries = {name: digest(root / name) for name in expected}
    if kind == "core":
        termux = expected[-2]
        check = read_manifest(root / expected[-1], [termux])
        if check[termux] != entries[termux]:
            raise ValueError("Termux detached checksum does not match archive")
    path = root / manifest_name(kind)
    path.write_text("".join(f"{sha}  {name}\n" for name, sha in entries.items()))
    return entries


def verify_files(kind, version, root):
    expected = names(kind, version)
    manifest = manifest_name(kind)
    if {p.name for p in root.iterdir()} != {*expected, manifest}:
        raise ValueError(f"Unexpected {kind} asset inventory")
    entries = read_manifest(root / manifest, expected)
    for name, sha in entries.items():
        if digest(root / name) != sha:
            raise ValueError(f"Checksum mismatch: {name}")
    if kind == "core":
        termux = expected[-2]
        if read_manifest(root / expected[-1], [termux])[termux] != entries[termux]:
            raise ValueError("Termux detached checksum does not match archive")
    return entries


def release_assets(release, version, build_sha):
    if (release.get("tag_name") != "v" + version or release.get("draft") is not False
            or release.get("prerelease") is not True):
        raise ValueError("Expected the matching published fork prerelease")
    if release.get("immutable") is True:
        raise ValueError("Immutable release: review the split-publication design before adding assets")
    if not re.fullmatch(r"[0-9a-f]{40}", build_sha):
        raise ValueError("Expected the full build commit SHA")
    receipts = re.findall(r"^Build commit: ([0-9a-f]{40})\.$", release.get("body") or "", re.MULTILINE)
    if receipts != [build_sha]:
        raise ValueError("Published core release build commit does not match the tag")
    assets = {}
    for asset in release.get("assets", []):
        name = asset["name"]
        if name in assets:
            raise ValueError("Duplicate published asset: " + name)
        assets[name] = asset
    return assets


def published_digest(assets, name):
    asset = assets.get(name, {})
    value = asset.get("digest")
    if (asset.get("state") != "uploaded" or not isinstance(asset.get("size"), int)
            or asset["size"] <= 0 or not isinstance(value, str)
            or not value.startswith("sha256:") or not SHA256.fullmatch(value[7:])):
        raise ValueError("Missing or unverifiable published asset: " + name)
    return value[7:]


def verify_remote(kind, version, release, manifest, build_sha):
    assets = release_assets(release, version, build_sha)
    entries = read_manifest(manifest, names(kind, version))
    if digest(manifest) != published_digest(assets, manifest_name(kind)):
        raise ValueError("Published manifest digest mismatch")
    for name, sha in entries.items():
        if published_digest(assets, name) != sha:
            raise ValueError("Published asset digest mismatch: " + name)
    return entries


def mac_missing(version, release, root, build_sha):
    entries = verify_files("mac", version, root)
    assets = release_assets(release, version, build_sha)
    manifest = manifest_name("mac")
    entries[manifest] = digest(root / manifest)
    missing = []
    for name, sha in entries.items():
        if name not in assets:
            missing.append(name)
        elif assets[name].get("state") == "starter" and assets[name].get("size") == 0:
            raise ValueError("Empty starter asset needs operator review before retry: " + name)
        elif published_digest(assets, name) != sha:
            raise ValueError("Refusing to replace existing Mac asset: " + name)
    if manifest in assets and missing:
        raise ValueError("Mac completion manifest was published without all installers")
    return missing


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("command", choices=["collect", "verify-files", "verify-remote", "mac-missing"])
    parser.add_argument("kind", choices=["core", "mac"])
    parser.add_argument("version")
    parser.add_argument("path", type=Path)
    parser.add_argument("--release", type=Path)
    parser.add_argument("--sha")
    args = parser.parse_args()
    if args.command == "collect":
        collect(args.kind, args.version, args.path)
    elif args.command == "verify-files":
        verify_files(args.kind, args.version, args.path)
    else:
        if args.release is None or args.sha is None:
            parser.error("--release and --sha are required")
        release = json.loads(args.release.read_text())
        if args.command == "verify-remote":
            entries = verify_remote(args.kind, args.version, release, args.path, args.sha)
            if args.kind == "mac":
                print(entries[names("mac", args.version)[0]])
        else:
            if args.kind != "mac":
                parser.error("mac-missing requires kind mac")
            print("\n".join(mac_missing(args.version, release, args.path, args.sha)))


if __name__ == "__main__":
    main()

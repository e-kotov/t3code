#!/usr/bin/env python3
"""Plan a new EK nightly from the checked-out commit and the published release ledger."""
from datetime import datetime, timezone
import json
import os
import re
import subprocess

EK_TAG = re.compile(r"v(\d+\.\d+\.\d+)-ek\.(\d+)")
NIGHTLY_TAG = re.compile(r"v(\d+\.\d+\.\d+)-nightly\..+")


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def plan(head, merged_tags, all_tags, releases, resolve_tag, *, today=None):
    for release in releases:
        tag = release.get("tag_name", "")
        if not release.get("draft") and EK_TAG.fullmatch(tag) and resolve_tag(tag) == head:
            result = {"changed": False, "sha": head, "reason": "This commit already has a published EK release."}
            version = tag[1:]
            names = {asset.get("name") for asset in release.get("assets", []) if asset.get("state") == "uploaded"}
            termux = f"t3-{version}-termux-arm64.tar.gz"
            core = {"SHA256SUMS", f"T3-Code-EK-{version}-arm64.apk",
                    f"t3-{version}-linux-x64.tar.gz", termux, termux + ".sha256"}
            mac = {"SHA256SUMS-mac", f"T3-Code-{version}-arm64.dmg", f"T3-Code-{version}-arm64.zip"}
            # A partial Mac upload must resume from the original signed artifact,
            # not rebuild and replace bytes. The repair workflow verifies the core
            # manifest and digests before compiling.
            all_names = {asset.get("name") for asset in release.get("assets", [])}
            if (release.get("prerelease") is True and release.get("immutable") is not True
                    and core <= names and not (mac & all_names)):
                result["mac_retry_version"] = version
            return result
    base = next((match[1] for tag in merged_tags if (match := NIGHTLY_TAG.fullmatch(tag))), None)
    if base is None:
        raise ValueError("No incorporated upstream nightly tag establishes the base version.")
    numbers = [int(match[2]) for tag in all_tags
               if (match := EK_TAG.fullmatch(tag)) and match[1] == base]
    day = today if today is not None else datetime.now(timezone.utc).date()
    floor = int(day.strftime("%Y%m%d")) * 10000
    revision = max(floor, max(numbers, default=0)) + 1
    if revision >= floor + 10000:
        raise ValueError("EK date counter exhausted or a future tag exists; check the UTC clock.")
    version = f"{base}-ek.{revision}"
    return {"changed": True, "sha": head, "version": version, "tag": f"v{version}",
            "reason": "Changed commit requires validation before publication."}


def validation_suites(pr_files=None):
    suites = ["other", "web", *(f"server-{i}/4" for i in range(1, 5))]
    if pr_files is not None:
        # Avoid repeating setup and the non-test checks for small changes.
        count = 4 if pr_files >= 100 else 1
        suites.extend(f"changed-{i}/{count}" for i in range(1, count + 1))
    return suites


def main():
    repo = os.environ.get("GITHUB_REPOSITORY", "e-kotov/t3code")
    pages = json.loads(subprocess.check_output(
        ["gh", "api", "--paginate", "--slurp", f"repos/{repo}/releases?per_page=100"], text=True))
    result = plan(
        git("rev-parse", "HEAD"),
        git("tag", "--merged", "HEAD", "--sort=-v:refname", "--list", "v*-nightly.*").splitlines(),
        git("tag", "--list", "v*-ek.*").splitlines(),
        [release for page in pages for release in page],
        lambda tag: git("rev-parse", f"{tag}^{{commit}}"),
    )
    if result["changed"]:
        files = os.environ.get("PR_FILES")
        result["suites"] = validation_suites(int(files) if files else None)
    print(json.dumps(result))


if __name__ == "__main__":
    main()

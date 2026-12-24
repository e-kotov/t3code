#!/usr/bin/env python3
"""Merge conflicted translation catalogs entry by entry.

A catalog maps a source-text hash to its translation, so entry order carries no meaning and two
sides adding entries at the same line do not disagree. Git and mergiraf see text and conflict on
nearly every sync. This keeps upstream's file and adds, changes or removes only what the fork did.
An entry both sides translated differently is a real conflict: the file is left alone.

    fork-merge-catalogs.py            resolve every conflicted catalog in the index
"""
import json
import re
import subprocess
import sys

CATALOG = re.compile(r"^apps/[^/]+/src/i18n/translations/[^/]+\.json$")
ENTRY = re.compile(r'^  "((?:[^"\\]|\\.)+)": ', re.M)


def entries(text):
    """Each entry's source lines, so an unchanged entry keeps its formatting."""
    body = text[text.index("{") + 1 : text.rindex("}")]
    starts = list(ENTRY.finditer(body))
    result = {}
    for match, following in zip(starts, [*starts[1:], None]):
        chunk = body[match.start() : following.start() if following else len(body)]
        result[match.group(1)] = chunk.rstrip().removesuffix(",")
    if list(result) != list(json.loads(text)):
        raise ValueError("unexpected catalog layout")
    return result


def merge(base_text, ours_text, theirs_text):
    """The merged catalog, or None and the entries both sides changed differently."""
    base, ours, theirs = entries(base_text), entries(ours_text), entries(theirs_text)
    merged = dict(theirs)
    clashes = []
    after = {}
    previous = None
    for key, chunk in ours.items():
        if key not in base and key not in theirs:
            after.setdefault(previous, []).append((key, chunk))
            continue
        if chunk != base.get(key) and chunk != theirs.get(key):
            if key in base and theirs.get(key) == base[key]:
                merged[key] = chunk
            else:
                clashes.append(key)
        if key in theirs:
            previous = key
    for key, chunk in base.items():
        if key not in ours and key in theirs:
            if theirs[key] == chunk:
                del merged[key]
            else:
                clashes.append(key)
    if clashes:
        return None, clashes
    chunks = [chunk for _, chunk in after.get(None, [])]
    for key in theirs:
        if key in merged:
            chunks.append(merged[key])
        chunks.extend(chunk for _, chunk in after.get(key, []))
    text = "{\n" + ",\n".join(chunks) + "\n}\n"
    json.loads(text)
    return text, []


def git(*args):
    return subprocess.run(["git", *args], check=True, capture_output=True, text=True).stdout


def main():
    solved, failed = [], False
    for path in git("diff", "--name-only", "--diff-filter=U").splitlines():
        if not CATALOG.match(path):
            continue
        stages = {line.split()[2] for line in git("ls-files", "-u", "--", path).splitlines()}
        if stages != {"1", "2", "3"}:
            continue
        text, clashes = merge(*(git("show", f":{stage}:{path}") for stage in (1, 2, 3)))
        if text is None:
            failed = True
            print(f"{path}: both sides changed {', '.join(clashes)}", file=sys.stderr)
            continue
        with open(path, "w", encoding="utf-8") as file:
            file.write(text)
        git("add", "--", path)
        solved.append(path)
    if solved:
        print(f"Merged translation catalogs by entry: {' '.join(solved)}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

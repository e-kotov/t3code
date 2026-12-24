#!/usr/bin/env python3
"""Keep both sides of a conflict where each only added lines at the same place.

The fork mounts its code beside upstream's, so both sides often add a property, a list entry or a
test at one spot. Git cannot know the order, but neither side touched the other's lines. Upstream's
addition stays first. Both sides must be whole statements or entries (balanced brackets) with no
line in common; anything else keeps its markers. The merge commit names every file, because an
order that matters needs a reader.

    fork-merge-additions.py REVIEW     resolve such hunks in every conflicted text file that the
                                       file REVIEW does not list
"""
import re
import subprocess
import sys
from pathlib import Path

HUNK = re.compile(
    r"^<{7} [^\n]*\n(?P<ours>(?:(?!^[<|=>]{7}).*\n)*?)^\|{7}[^\n]*\n(?P<base>(?:(?!^[<|=>]{7}).*\n)*?)"
    r"^={7}\n(?P<theirs>(?:(?!^[<|=>]{7}).*\n)*?)^>{7} [^\n]*\n",
    re.M,
)
CLOSES = {")": "(", "]": "[", "}": "{"}
# Data formats where two additions can both be valid text and still need a decision.
SKIP = (".json", ".lock", ".yaml", ".yml", ".md")


def balanced(text):
    stack = []
    for character in re.sub(r"//[^\n]*|\"(?:[^\"\\\n]|\\.)*\"|'(?:[^'\\\n]|\\.)*'", "", text):
        if character in "([{":
            stack.append(character)
        elif character in CLOSES and (not stack or stack.pop() != CLOSES[character]):
            return False
    return not stack


def union(match):
    ours, base, theirs = match["ours"], match["base"], match["theirs"]
    lines = {line.strip() for line in ours.splitlines() if len(line.strip()) > 3}
    shared = any(line.strip() in lines for line in theirs.splitlines())
    if base.strip() or not ours.strip() or not theirs.strip() or shared:
        return match[0]
    return theirs + ours if balanced(ours) and balanced(theirs) else match[0]


def main(review):
    def git(*args):
        return subprocess.run(["git", *args], check=True, capture_output=True, text=True).stdout

    touched = []
    refused = set(Path(review).read_text(encoding="utf-8").splitlines())
    for name in filter(None, git("diff", "--name-only", "--diff-filter=U", "-z").split("\0")):
        path = Path(name)
        if name in refused or name.endswith(SKIP) or not path.is_file():
            continue
        before = path.read_text(encoding="utf-8")
        after = HUNK.sub(union, before)
        if after == before:
            continue
        path.write_text(after, encoding="utf-8")
        touched.append(name)
        if not re.search(r"^(<{7}|>{7}) ", after, re.M):
            git("add", "--", name)
    if touched:
        print(f"Kept both sides' additions, upstream's first; check their order: {' '.join(touched)}")


if __name__ == "__main__":
    main(sys.argv[1])

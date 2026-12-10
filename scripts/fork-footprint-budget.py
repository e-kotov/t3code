#!/usr/bin/env python3
"""Warn on footprint shifts and reject large aggregate growth or dropped fork mounts."""
import argparse
import json
import os
from pathlib import Path
import subprocess


AGGREGATE_GROWTH_LIMIT = 40


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def measure(base, rev):
    """Changed lines per upstream-owned file in rev, relative to the upstream commit base."""
    rows = git("diff", "--numstat", "--diff-filter=MD", "--no-renames", base, rev)
    counts = {}
    for row in rows.splitlines():
        added, removed, path = row.split("\t", 2)
        # The fork owns its landing page; fork-merge-upstream.sh preserves it.
        # Counting upstream README churn would otherwise block unrelated syncs.
        if path == "README.md":
            continue
        # A binary modification still consumes a slot and cannot disappear from the guard.
        counts[path] = int(added) + int(removed) if added != "-" else 1
    return counts


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help="record a reviewed baseline")
    parser.add_argument("--rev", default="HEAD")
    args = parser.parse_args()
    root = Path(git("rev-parse", "--show-toplevel"))
    os.chdir(root)
    baseline = root / "scripts/fork-footprint-budget.json"
    base = os.environ.get("UPSTREAM_SHA") or git("merge-base", args.rev, "refs/remotes/upstream/main")
    counts = measure(base, args.rev)
    if args.write:
        baseline.write_text(json.dumps({"files": dict(sorted(counts.items()))}, indent=2) + "\n")
        print(f"Recorded {sum(counts.values())} changed lines in {len(counts)} upstream files")
        return 0
    budget = json.loads(baseline.read_text())["files"]
    grown = [f"{path}: {count} > {budget.get(path, 0)}" for path, count in sorted(counts.items())
             if count > budget.get(path, 0)]
    # A fully reverted mount has no numstat row, so walk the budget rather than the diff.
    dropped = [f"{path}: 0 < {limit}" for path, limit in sorted(budget.items())
               if limit > 0 and counts.get(path, 0) == 0]
    shrunk = [f"{path}: {counts[path]} < {limit}" for path, limit in sorted(budget.items())
              if 0 < counts.get(path, 0) < limit]
    # A new upstream file deletion is not an ordinary line transfer. Keep the
    # old per-file protection for deletions, including previously edited files.
    deleted = git("diff", "--name-only", "--diff-filter=D", "--no-renames", base, args.rev)
    over_deleted_budget = [
        f"{path}: {counts[path]} > {budget.get(path, 0)}" for path in deleted.splitlines()
        if path in counts and counts[path] > budget.get(path, 0)
    ]
    if over_deleted_budget:
        print("Upstream file deletions exceeded their approved budget:\n"
              + "\n".join(over_deleted_budget))
    # Use the approved snapshot, not the previous candidate. Passing checks must not
    # grant another growth allowance to the next PR.
    approved_total = sum(budget.values())
    total = sum(counts.values())
    growth = total - approved_total
    if grown:
        print("Fork edits grew in upstream-owned files (warning):\n" + "\n".join(grown))
    if growth > AGGREGATE_GROWTH_LIMIT:
        print(f"Fork footprint exceeds the approved total by {growth} changed lines "
              f"(maximum {AGGREGATE_GROWTH_LIMIT}).")
        print("Extract fork logic or explicitly review and approve a new baseline.")
    elif growth > 0:
        print(f"Fork footprint is {growth} changed lines above its approved total (warning; "
              f"maximum {AGGREGATE_GROWTH_LIMIT}).")
    if dropped:
        print("Fork integration was dropped (0 lines):\n" + "\n".join(dropped))
        print("Restore the fork mount; if the feature was intentionally retired, "
              "update scripts/fork-footprint-budget.json with --write.")
    # A smaller mount is usually a reviewed extraction or an upstream refactor, so only warn.
    if shrunk:
        print("Fork edits shrank in upstream-owned files (warning):\n" + "\n".join(shrunk))
        print("Verify the fork feature is intact. The approved baseline was not changed.")
    if growth > AGGREGATE_GROWTH_LIMIT or dropped or over_deleted_budget:
        return 1
    print(f"Fork footprint passed: {total} changed lines in {len(counts)} upstream files "
          f"(approved total: {approved_total})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

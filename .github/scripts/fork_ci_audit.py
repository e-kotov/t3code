"""Compare a nightly run's Vitest file results to its incorporated upstream tree."""
import json
import re
import subprocess
import sys
from pathlib import Path

import yaml

REPO = "e-kotov/t3code"
SUITE = re.compile(r"validate \((web|other|server-\d+/\d+)\)")


def output(*args):
    return subprocess.check_output(args, text=True, errors="replace")


def api(path):
    flags = []
    if path.endswith("/logs") and "--allow-escape-sequences" in output("gh", "api", "--help"):
        flags.append("--allow-escape-sequences")  # Captured, not printed.
    return output("gh", "api", *flags, f"repos/{REPO}/actions/{path}")


def results(log):
    # Resolve relative Vitest paths inside the package groups printed by fork-upstream-sync.
    package = None
    seen = set()
    count = 0
    for line in re.sub(r"\033\[[0-9;?]*[a-zA-Z]", "", log).splitlines():
        if group := re.search(r"##\[group\]([^ ]+) tests \([^)]+\)$", line):
            package = group[1]
        elif "##[endgroup]" in line:
            package = None
        elif package and (row := re.search(r"[✓❯×]\s+(.+?) \(\d+ tests?\b", line)):
            # Named Vitest projects prefix the path with their name and two spaces.
            relative = row[1].split("  ", 1)[-1].lstrip()
            seen.add(f"{package}/{relative}")
        elif package and (total := re.search(r"Test Files\s+.*\((\d+)\)", line)):
            count += int(total[1])
    if not count or len(seen) != count:
        raise ValueError(f"Incomplete Vitest log: identified {len(seen)} of {count} files")
    return seen


def audit(run_id):
    run = json.loads(api(f"runs/{int(run_id)}"))
    if run["path"] != ".github/workflows/nightly-fork.yml" or run["status"] != "completed":
        raise ValueError("Select a completed fork nightly run")
    if run["head_branch"] != "main" or run["event"] == "pull_request":
        raise ValueError("The audit uses main history, not PR branches")
    sha = run["head_sha"]
    base = output("git", "merge-base", sha, "upstream/main").strip()
    workflow = output("git", "show", f"{base}:.github/workflows/ci.yml")
    upstream_jobs = yaml.load(workflow, Loader=yaml.BaseLoader)["jobs"]
    files = output("git", "ls-tree", "-r", "-z", "--name-only", base).split("\0")
    inventory = {p for p in files if re.search(r"\.(test|spec|story)\.[cm]?[jt]sx?$", p)
                 and not p.startswith(".repos/")}
    jobs = json.loads(api(f"runs/{run_id}/jobs?per_page=100"))["jobs"]
    observed = set()
    suites = {}
    for job in jobs:
        if match := SUITE.fullmatch(job["name"]):
            suites[match[1]] = job["conclusion"]
            if job["conclusion"] in ("success", "failure"):
                observed.update(results(api(f"jobs/{job['id']}/logs")))
    expected = {"web", "other", *(f"server-{n}/4" for n in range(1, 5))}
    if not observed or set(suites) != expected or set(suites.values()) - {"success", "failure"}:
        raise ValueError("Incomplete package lanes (possibly an unchanged nightly)")
    candidate = set(output("git", "ls-tree", "-r", "-z", "--name-only", sha).split("\0"))
    if observed - candidate:
        raise ValueError("Unrecognized Vitest paths; check the reporter format")
    return {
        "run": run["html_url"], "candidate": sha, "upstream": base, "suites": suites,
        "upstream_ci_jobs": sorted(upstream_jobs),
        "no_dedicated_nightly_counterpart": sorted(
            set(upstream_jobs) - {"changes", "check", "test", "test_server", "test_web"}
        ),
        "nightly_jobs": {j["name"]: j["conclusion"] for j in jobs},
        "observed_upstream_paths": sorted(inventory & observed),
        "not_observed": sorted(inventory - observed),
        "additional_paths": sorted(observed - inventory),
    }


if __name__ == "__main__":
    report = audit(sys.argv[1])
    Path("nightly-inventory.json").write_text(json.dumps(report, indent=2) + "\n")
    print(f"### [Nightly file audit]({report['run']}) · {report['candidate'][:12]}")
    print(f"Upstream `{report['upstream'][:12]}`: {len(report['observed_upstream_paths'])} paths seen, "
          f"{len(report['not_observed'])} not seen; {len(report['additional_paths'])} additional paths.")
    print("\nOnly package-lane Vitest file results, including failures. Not code coverage. "
          "The inventory includes specs and stories; changed-code, native and other workflows are outside this comparison.")
    print("\nUpstream CI jobs (not evidence of equivalent fork checks):", ", ".join(report["upstream_ci_jobs"]))
    print("\nNo dedicated nightly counterpart (review new IDs):",
          ", ".join(report["no_dedicated_nightly_counterpart"]))
    print("\nNightly jobs:", ", ".join(f"{name}: {state}" for name, state in report["nightly_jobs"].items()))

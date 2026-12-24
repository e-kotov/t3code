#!/usr/bin/env python3
"""Report internal imports that no longer resolve, without installing dependencies.

Upstream moves and removes modules in files the fork does not touch, so a merge can be free of
conflicts while a fork file still imports something that is gone. The typecheck finds that, but
needs an install; this reads the sources and takes seconds. It checks relative imports and
`@t3tools/*` subpaths: the module must exist and must export each imported name.

It reads text, not types: a module it cannot fully read (`export *` from an npm package) is
assumed to export anything.

    fork-import-check.py [PATH...]    check these files, or every tracked source file
"""
import functools
import json
import os
import re
import subprocess
import sys

SOURCE = (".ts", ".tsx", ".mts", ".cts")
SKIP = (".repos/", "apps/marketing/")
ID = r"[A-Za-z_$][\w$]*"
# A glob such as "src/**/*.ts" also contains comment markers, but never after a space or bracket.
COMMENT = re.compile(r"(?<![^\s({,;])/\*.*?\*/|^[ \t]*//[^\n]*", re.S | re.M)
STATEMENT = re.compile(
    r"^[ \t]*(import|export)\s+(type\s+)?"
    rf"((?:{ID}\s*,\s*)?\{{[^}}]*\}}|\*(?:\s+as\s+{ID})?|{ID}(?:\s*,\s*\*\s+as\s+{ID})?)"
    r"\s+from\s+[\"']([^\"']+)[\"']",
    re.M,
)
CALL = re.compile(r"\b(?:import|vi\.mock|importActual)\(\s*[\"']([^\"']+)[\"']")
DECLARATION = re.compile(
    r"^export\s+(?:declare\s+)?(?:default\s+)?(?:abstract\s+)?(?:async\s+)?"
    rf"(?:const\s+enum|const|let|var|type|interface|class|function\*?|enum|namespace)\s+({ID})",
    re.M,
)
PATTERN = re.compile(r"^export\s+(?:const|let|var)\s+[{\[]([^=]*?)[}\]]\s*(?::[^=]+)?=", re.M)
LIST = re.compile(r"^export\s+(?:type\s+)?\{([^}]*)\}\s*(?:;|$)", re.M)
ANY = None
# Upstream files that quote sample code.
SAMPLES = re.compile(r"\.test\.|^evals/")


@functools.cache
def read(path):
    with open(path, encoding="utf-8") as file:
        return COMMENT.sub("", file.read())


def tracked(*patterns):
    """Files Git tracks here, or that are new and not ignored."""
    listed = subprocess.run(
        ["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard", *patterns],
        check=True, capture_output=True, text=True,
    ).stdout
    return sorted(
        path
        for path in set(listed.split("\0"))
        if path and not path.startswith(SKIP) and os.path.isfile(path)
    )


@functools.cache
def packages():
    found = {}
    for path in tracked("*package.json"):
        with open(path, encoding="utf-8") as file:
            manifest = json.load(file)
        if manifest.get("name", "").startswith("@t3tools/"):
            found[manifest["name"]] = (os.path.dirname(path), manifest)
    return found


@functools.cache
def listing(directory):
    return frozenset(os.listdir(directory)) if os.path.isdir(directory) else frozenset()


def is_file(path):
    """Like os.path.isfile, but exact about case on macOS too, as the Linux builds are."""
    return os.path.basename(path) in listing(os.path.dirname(path) or ".") and os.path.isfile(path)


def on_disk(path):
    """The source file a relative or exported path means, else None."""
    stem, extension = os.path.splitext(path)
    candidates = [path]
    if extension in (".js", ".jsx", ".mjs"):
        candidates += [stem + ".ts", stem + ".tsx", stem + ".mts"]
    candidates += [path + suffix for suffix in (*SOURCE, ".d.ts", ".js", ".mjs", ".cjs", ".json")]
    # Metro and the bundlers pick a platform file.
    candidates += [
        path + platform + suffix
        for platform in (".ios", ".android", ".native", ".web")
        for suffix in (".ts", ".tsx")
    ]
    candidates += [os.path.join(path, "index" + suffix) for suffix in (*SOURCE, ".js")]
    return next((c for c in candidates if is_file(c)), None)


def generated(path):
    """Build outputs are ignored, not tracked, so their absence means nothing."""
    ignored = subprocess.run(["git", "check-ignore", "-q", path], stderr=subprocess.DEVNULL)
    return ignored.returncode == 0


def upstream_files():
    """Files the upstream commit this branch contains also has, else nothing."""
    def git(*args):
        return subprocess.run(["git", *args], capture_output=True, text=True)

    base = os.environ.get("UPSTREAM_SHA") or git("merge-base", "HEAD", "upstream/main").stdout.strip()
    listed = git("ls-tree", "-r", "--name-only", "-z", base).stdout if base else ""
    return frozenset(listed.split("\0"))


def target(value):
    while isinstance(value, dict):
        value = next((value[k] for k in ("types", "import", "default") if k in value), None)
    return value


def resolve(specifier, importer):
    """(path, problem): the module's file, or why it is missing. Both None when out of scope."""
    if specifier.startswith("."):
        path = os.path.normpath(os.path.join(os.path.dirname(importer), specifier.split("?")[0]))
        found = on_disk(path)
        return found, None if found or generated(path) else "no such file"
    name = "/".join(specifier.split("/")[:2])
    if name not in packages():
        return None, None
    directory, manifest = packages()[name]
    exports = manifest.get("exports")
    if exports is None:
        return None, None
    if isinstance(exports, str):
        exports = {".": exports}
    subpath = "." + specifier[len(name) :].split("?")[0]
    entry = target(exports.get(subpath))
    if entry is None:
        for key, value in exports.items():
            prefix, star, suffix = key.partition("*")
            if star and subpath.startswith(prefix) and subpath.endswith(suffix):
                stem = subpath[len(prefix) : len(subpath) - len(suffix)]
                entry = target(value).replace("*", stem)
                break
    if entry is None:
        return None, f"{name} has no export {subpath}"
    path = os.path.normpath(os.path.join(directory, entry))
    if is_file(path):
        return path, None
    return None, None if generated(path) else f"{path} does not exist"


def listed_names(text, side):
    """Names in `a, type b as c`: side 0 is what the module calls it, side -1 what we call it."""
    names = []
    for item in text.split(","):
        parts = re.sub(r"^type\s+(?!as\b)", "", item.strip()).split(" as ")
        if parts[0].strip():
            names.append(parts[side].strip())
    return names


@functools.cache
def exported(path):
    """Every name `path` exports, or ANY when it re-exports a module this cannot read."""
    if not path.endswith(SOURCE):
        return ANY
    text = read(path)
    names = set(DECLARATION.findall(text))
    if re.search(r"^export\s+(default\b|=)", text, re.M):
        names.add("default")
    for match in PATTERN.finditer(text):
        names.update(part.split(":")[-1].split("=")[0].strip() for part in match[1].split(","))
    for match in LIST.finditer(text):
        names.update(listed_names(match[1], -1))
    for keyword, _, clause, specifier in STATEMENT.findall(text):
        if keyword != "export":
            continue
        if clause.startswith("{"):
            names.update(listed_names(clause[1:-1], -1))
        elif " as " in clause:
            names.add(clause.split(" as ")[1].strip())
        else:
            module, _ = resolve(specifier, path)
            more = exported(module) if module else ANY
            if more is ANY:
                return ANY
            names |= more
    return frozenset(names)


def check(path):
    text = read(path)
    problems = []
    for _, _, clause, specifier in STATEMENT.findall(text):
        module, problem = resolve(specifier, path)
        if problem:
            problems.append(f'"{specifier}": {problem}')
        elif module and "{" in clause:
            names = exported(module)
            wanted = listed_names(clause[clause.index("{") + 1 : clause.rindex("}")], 0)
            missing = [] if names is ANY else [name for name in wanted if name not in names]
            if missing:
                problems.append(f'"{specifier}" does not export {", ".join(missing)}')
    for specifier in CALL.findall(text):
        _, problem = resolve(specifier, path)
        if problem:
            problems.append(f'"{specifier}": {problem}')
    return problems


def main():
    paths = sys.argv[1:] or tracked(*(f"*{suffix}" for suffix in SOURCE))
    failed = 0
    upstream = upstream_files()
    for path in paths:
        for problem in check(path):
            # Upstream's own tests quote sample code that imports files that never existed. What
            # the fork deletes of upstream's is the feature guard's concern.
            if problem.endswith("no such file") and path in upstream and SAMPLES.search(path):
                continue
            failed += 1
            print(f"{path}: {problem}")
    print(f"{len(paths)} files checked, {failed} unresolved imports.", file=sys.stderr)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())

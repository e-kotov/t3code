#!/usr/bin/env python3
"""Resolve the import blocks of conflicted TypeScript files by name instead of by line.

Both sides add imports at the same places, and upstream regroups them often, so import blocks
conflict on most syncs although nothing disagrees. The code below the imports is merged first.
Then the imports follow from it: every name that code uses, from the module either side takes it
from. When both sides changed where one name comes from, the file is left alone.

    fork-merge-imports.py     rewrite every conflicted .ts/.tsx file whose imports it can settle

A file whose code still conflicts keeps Git's markers there, under settled imports.
"""
import re
import subprocess
import sys
import tempfile
from pathlib import Path

ID = r"[A-Za-z_$][\w$]*"
IMPORT = re.compile(
    rf"import(?:\s+(?P<type>type)(?=\s+[{{*\w])(?!\s+from\b))?\s+"
    rf"(?:(?P<default>{ID})\s*,?\s*)?(?:\*\s+as\s+(?P<space>{ID})|\{{(?P<names>[^}}]*)\}})?"
    r"\s*from\s*\"(?P<module>[^\"]+)\"(?P<with>\s+with\s+\{[^}]*\})?;[ \t]*\n"
)
BARE = re.compile(r"import\s+\"[^\"]+\";[ \t]*\n")
GAP = re.compile(r"(?:[ \t]*\n|//[^\n]*\n|/\*.*?\*/[ \t]*\n)", re.S)


class Unsupported(Exception):
    pass


def split(text):
    """(preamble, bindings, bare imports, notes, code, statements).

    Bindings map a local name to where it is from. Statements are the imports as written, each
    with the blank lines above it and the local names it binds.
    """
    position, preamble, pending = 0, "", ""
    bindings, bare, notes, statements = {}, [], {}, []
    first = True
    while position < len(text):
        gap = GAP.match(text, position)
        if gap:
            pending += gap[0]
            position = gap.end()
            continue
        match = IMPORT.match(text, position) or BARE.match(text, position)
        if not match:
            break
        if first:
            # Comments above the first import describe the file, unless they address that line.
            preamble, first = pending, False
        elif pending.strip():
            notes[match[0]] = pending.strip("\n")
        lead = pending if statements else ""
        if match.re is BARE:
            bare.append(match[0])
            statements.append((lead, match[0], None))
        else:
            if "//" in (match["names"] or "") or "/*" in (match["names"] or ""):
                raise Unsupported("a comment inside an import")
            for local, binding in named(match):
                if local in bindings:
                    raise Unsupported(f"{local} is imported twice")
                bindings[local] = binding
            statements.append((lead, match[0], [local for local, _ in named(match)]))
        pending = ""
        position = match.end()
        end = position
    if first:
        return "", {}, [], {}, text, []
    return preamble, bindings, bare, notes, text[end:], statements


def named(match):
    source = (match["module"], match["with"] or "")
    whole = bool(match["type"])
    if match["default"]:
        yield match["default"], (*source, "default", whole)
    if match["space"]:
        yield match["space"], (*source, "*", whole)
    for item in (match["names"] or "").split(","):
        item = item.strip()
        if item:
            only_type = whole or re.match(r"type\s+(?!as\b)", item) is not None
            name, _, local = re.sub(r"^type\s+(?!as\b)", "", item).partition(" as ")
            yield (local or name).strip(), (*source, "=" + name.strip(), only_type)


def used(name, code):
    return re.search(rf"(?<![\w$.]){re.escape(name)}(?![\w$])", code) or re.search(
        rf"\.\.\.{re.escape(name)}(?![\w$])", code
    )


def settle(base, ours, theirs, code):
    """The bindings `code` needs. Raises when both sides moved one name to different places."""
    result = {}
    for local in [*theirs, *(name for name in ours if name not in theirs)]:
        if not used(local, code):
            continue
        mine, other, before = ours.get(local), theirs.get(local), base.get(local)
        if mine is None or other is None:
            result[local] = mine or other
        elif mine[:3] == other[:3]:
            # A value import serves types too, so it wins over a type import.
            result[local] = (*other[:3], mine[3] and other[3])
        elif before is not None and mine[:3] == before[:3]:
            result[local] = other
        elif before is not None and other[:3] == before[:3]:
            result[local] = mine
        else:
            raise Unsupported(f"{local} comes from {mine[0]} and from {other[0]}")
    return result


def render(bindings):
    """One statement per module in first-use order, laid out as the formatter would."""
    modules = {}
    for local, (module, attributes, kind, only_type) in bindings.items():
        # A namespace cannot share a statement with names.
        key = (module, attributes, local if kind == "*" else "")
        modules.setdefault(key, []).append((local, kind, only_type))
    text = ""
    for (module, attributes, space), items in modules.items():
        whole = all(only_type for _, _, only_type in items)
        default = next((local for local, kind, _ in items if kind == "default"), None)
        names = [
            ("" if whole or not only_type else "type ")
            + (kind[1:] if kind[1:] == local else f"{kind[1:]} as {local}")
            for local, kind, only_type in items
            if kind.startswith("=")
        ]
        if whole and default and names:
            raise Unsupported(f"type imports of a default and names from {module}")
        head = "import type " if whole else "import "
        tail = f' from "{module}"{attributes};\n'
        lead = f"{default}, " if default and names else default or ""
        if space:
            text += f"{head}* as {space}{tail}"
        elif names:
            line = f"{head}{lead}{{ {', '.join(names)} }}{tail}"
            # The formatter never breaks a single name.
            if len(line) > 101 and len(names) > 1:
                line = f"{head}{lead}{{\n" + "".join(f"  {name},\n" for name in names) + f"}}{tail}"
            text += line
        else:
            text += f"{head}{lead}{tail}"
    return text


def layout(bindings, before, statements, bare):
    """Upstream's import block as written, with only the statements that must change rewritten."""
    text, placed = "", set()
    for lead, written, locals_ in statements:
        if locals_ is None:
            if written in bare:
                text += lead + written
            continue
        homes = {before[local][:2] for local in locals_}
        spaced = any(before[local][2] == "*" for local in locals_)
        # Names the fork adds to a module go into upstream's statement for it.
        group = {
            local: binding
            for local, binding in bindings.items()
            if local not in placed
            and (local in locals_ or (binding[:2] in homes and local not in before and not spaced))
            and (binding[2] != "*" or local in locals_)
        }
        placed.update(group)
        if group == {local: before[local] for local in locals_}:
            text += lead + written
        elif group:
            text += lead + render(group)
    text += "".join(line for line in bare if line not in [written for _, written, _ in statements])
    return text + render({k: v for k, v in bindings.items() if k not in placed})


def three_way(base, ours, theirs):
    with tempfile.TemporaryDirectory() as directory:
        paths = []
        for name, text in (("fork", ours), ("base", base), ("upstream", theirs)):
            path = Path(directory, name)
            path.write_text(text, encoding="utf-8")
            paths.append(str(path))
        labels = [part for name in ("fork", "base", "upstream") for part in ("-L", name)]
        result = subprocess.run(
            ["git", "merge-file", "-p", "--diff3", *labels, *paths], capture_output=True, text=True
        )
    if result.returncode < 0 or result.returncode > 127:
        raise Unsupported("git merge-file failed")
    return result.stdout, result.returncode


def merge(base_text, ours_text, theirs_text):
    """(text, number of conflicts left in the code)."""
    _, base, base_bare, _, base_code, _ = split(base_text)
    our_preamble, ours, our_bare, our_notes, our_code, _ = split(ours_text)
    preamble, theirs, bare, notes, their_code, statements = split(theirs_text)
    if notes or our_notes:
        raise Unsupported("comments between imports")
    if our_preamble != preamble:
        preamble, conflicts = three_way(split(base_text)[0], our_preamble, preamble)
        if conflicts:
            raise Unsupported("both sides changed the file header")
    code, conflicts = three_way(base_code, our_code, their_code)
    bindings = settle(base, ours, theirs, code)
    bare = [line for line in bare if line in our_bare or line not in base_bare]
    bare += [line for line in our_bare if line not in base_bare and line not in bare]
    return preamble + layout(bindings, theirs, statements, bare) + code, conflicts


def git(*args):
    return subprocess.run(["git", *args], check=True, capture_output=True, text=True).stdout


def main():
    solved, partly = [], []
    for path in git("diff", "--name-only", "--diff-filter=U").splitlines():
        stages = {line.split()[2] for line in git("ls-files", "-u", "--", path).splitlines()}
        if not path.endswith((".ts", ".tsx")) or stages != {"1", "2", "3"}:
            continue
        try:
            text, conflicts = merge(*(git("show", f":{stage}:{path}") for stage in (1, 2, 3)))
        except Unsupported as reason:
            print(f"{path}: imports left as they are, {reason}", file=sys.stderr)
            continue
        Path(path).write_text(text, encoding="utf-8")
        if conflicts:
            partly.append(path)
        else:
            git("add", "--", path)
            solved.append(path)
    if solved:
        print(f"Resolved by merging imports by name: {' '.join(solved)}")
    if partly:
        print(f"{len(partly)} more have settled imports but conflicting code.", file=sys.stderr)


if __name__ == "__main__":
    main()

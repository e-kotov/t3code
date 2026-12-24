#!/usr/bin/env python3
"""Resolve the import blocks of conflicted TypeScript files by name instead of by line.

Both sides add imports at the same places, and upstream regroups them often, so import blocks
conflict on most syncs although nothing disagrees. Each imported name gets its own three-way merge:
an import goes only when a side removed it and nothing still needs it. Importing a module can be
the point even when its name looks unused, so being unused is never a reason to drop one.
Whatever stays ambiguous is left alone and listed for review.

    fork-merge-imports.py REVIEW FILE...     settle each conflicted .ts/.tsx FILE it can; append the
                                             paths it refuses to the file REVIEW

fork-merge-upstream.sh passes only files no earlier step refused.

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
# An import, or the end of one, below a conflict marker: the conflict reaches the import block.
IMPORT_LINE = re.compile(r"^(?:import\b|\} from )", re.M)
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
            if not any(named(match)):
                raise Unsupported(f"an import of no names from {match['module']}")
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
    """Each local name with (module, attributes, export, how).

    `how` is "value", "type" for a statement that is erased, or "inline" for a type inside a
    statement that still loads its module.
    """
    source = (match["module"], match["with"] or "")
    whole = "type" if match["type"] else "value"
    if match["default"]:
        yield match["default"], (*source, "default", whole)
    if match["space"]:
        yield match["space"], (*source, "*", whole)
    for item in (match["names"] or "").split(","):
        item = item.strip()
        if item:
            inline = re.match(r"type\s+(?!as\b)", item)
            name, _, local = item[inline.end() if inline else 0 :].partition(" as ")
            how = "inline" if inline and whole == "value" else whole
            yield (local or name).strip(), (*source, "=" + name.strip(), how)


def uses(name, code):
    return len(re.findall(rf"(?:(?<![\w$.])|(?<=\.\.\.)){re.escape(name)}(?![\w$])", code))


def pick(mine, other, before):
    """The side that changed, or None when both did."""
    if mine == other or other == before:
        return mine
    return other if mine == before else None


def settle(base, ours, theirs, code, our_code, their_code):
    """The three-way merge of each import. Raises when the sides disagree about one."""
    result = {}
    for local in [*theirs, *(name for name in ours if name not in theirs)]:
        mine, other, before = ours.get(local), theirs.get(local), base.get(local)
        if mine is None or other is None:
            kept = mine or other
            if before is not None:
                # One side removed it. Only code the other side brings can still need it.
                left = uses(local, our_code if mine is None else their_code)
                if uses(local, code) > left:
                    if left:
                        raise Unsupported(f"one side replaced the import of {local}, the other uses it")
                elif kept == before:
                    continue
                else:
                    raise Unsupported(f"one side removed the import of {local}, the other changed it")
            result[local] = kept
            continue
        place = pick(mine[:3], other[:3], before and before[:3])
        if place is None:
            raise Unsupported(f"{local} comes from {mine[0]} and from {other[0]}")
        how = pick(mine[3], other[3], before and before[3])
        if how is None:
            if before is not None:
                raise Unsupported(f"both sides changed whether {local} is a type import")
            # Both added it. The stronger import serves the other side too.
            how = next(kind for kind in ("value", "inline", "type") if kind in (mine[3], other[3]))
        elif mine[3] != other[3] and before is not None and before[3] == "value":
            changed = our_code if mine[3] != "value" else their_code
            if uses(local, code) > uses(local, changed):
                raise Unsupported(f"{local} became a type import, the other side still uses it")
        result[local] = (*place, how)
    return result


def render(bindings):
    """The statements for these names, one per module where the syntax allows, as formatted."""
    modules = {}
    for local, (module, attributes, kind, how) in bindings.items():
        modules.setdefault((module, attributes), []).append((local, kind, how))
    text = ""
    for (module, attributes), items in modules.items():
        tail = f' from "{module}"{attributes};\n'
        names = [(local, kind[1:], how) for local, kind, how in items if kind.startswith("=")]
        shared = ""
        for local, kind, how in items:
            if kind == "default" and how == "value" and names and not shared:
                # Only one default fits in a statement with names, and only if it is a value.
                shared = local
            elif not kind.startswith("="):
                star = "* as " if kind == "*" else ""
                text += f"import {'type ' if how == 'type' else ''}{star}{local}{tail}"
        if not names:
            continue
        whole = not shared and all(how == "type" for _, _, how in names)
        listed = [
            ("" if whole or how == "value" else "type ")
            + (name if name == local else f"{name} as {local}")
            for local, name, how in names
        ]
        head = "import type " if whole else f"import {shared}, " if shared else "import "
        line = f"{head}{{ {', '.join(listed)} }}{tail}"
        # The formatter never breaks a single name.
        if len(line) > 101 and len(listed) > 1:
            line = f"{head}{{\n" + "".join(f"  {name},\n" for name in listed) + f"}}{tail}"
        text += line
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


def loads(statements):
    """What each import made only for its effects loads after."""
    modules = [re.search(r"\"([^\"]+)\"", written)[1] for _, written, _ in statements]
    return {
        module: set(modules[:index])
        for index, (module, (_, _, locals_)) in enumerate(zip(modules, statements))
        if locals_ is None
    }


def merge(base_text, ours_text, theirs_text):
    """(text, number of conflicts left in the code)."""
    base_preamble, base, base_bare, _, base_code, base_statements = split(base_text)
    our_preamble, ours, our_bare, our_notes, our_code, our_statements = split(ours_text)
    preamble, theirs, bare, notes, their_code, statements = split(theirs_text)
    if notes or our_notes:
        raise Unsupported("comments between imports")
    # The result follows upstream's order, so the fork must not rely on its own.
    before = loads(base_statements)
    for module, earlier in loads(our_statements).items():
        if earlier != before.get(module):
            raise Unsupported(f'the fork changed when "{module}" is loaded for its effects')
    if our_preamble != preamble:
        preamble, conflicts = three_way(base_preamble, our_preamble, preamble)
        if conflicts:
            raise Unsupported("both sides changed the file header")
    code, conflicts = three_way(base_code, our_code, their_code)
    bindings = settle(base, ours, theirs, code, our_code, their_code)
    bare = [line for line in bare if line in our_bare or line not in base_bare]
    return preamble + layout(bindings, theirs, statements, bare) + code, conflicts


def git(*args):
    return subprocess.run(["git", *args], check=True, capture_output=True, text=True).stdout


def main(review, paths):
    solved, partly = [], []

    def refuse(path, reason):
        print(f"{path}: left for review, {reason}", file=sys.stderr)
        with open(review, "a", encoding="utf-8") as file:
            file.write(path + "\n")

    for path in paths:
        if not path.endswith((".ts", ".tsx")):
            continue
        stages = {line.split()[2] for line in git("ls-files", "-u", "--", path).splitlines()}
        if stages != {"1", "2", "3"}:
            refuse(path, "one side added or deleted the whole file")
            continue
        try:
            text, conflicts = merge(*(git("show", f":{stage}:{path}") for stage in (1, 2, 3)))
        except Unsupported as reason:
            current = Path(path).read_text(encoding="utf-8")
            marker = re.search(r"^<{7} ", current, re.M)
            # Imports that Git merged without a conflict leave only code for the next step.
            if marker is None or IMPORT_LINE.search(current, marker.start()):
                refuse(path, reason)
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
    main(sys.argv[1], sys.argv[2:])

#!/usr/bin/env bash
# README is the fork's landing page and the web route tree is generated; other paths use Git's
# merge. Translation catalogs then merge by entry and imports by name, and mergiraf's syntax-aware
# resolution gets what is left when it is installed. A file one of those steps refuses is a real
# disagreement: no later step may touch it. The fork checks gate the result, and the merge commit
# names every file mergiraf resolved.
set -euo pipefail
upstream=${1:?upstream ref required}
message=${2:?merge message required}
route_tree=apps/web/src/routeTree.gen.ts
if ! git diff --quiet || ! git diff --cached --quiet; then
  echo 'Commit or stash tracked changes before merging upstream.' >&2
  exit 1
fi
fork_head=$(git rev-parse HEAD)
if git merge-base --is-ancestor "$upstream" HEAD; then exit 0; fi
# diff3 markers carry the base that mergiraf needs.
git -c merge.conflictStyle=diff3 merge --no-commit --no-ff "$upstream" || true
# A failed merge with no merge state is an operational error, not a conflict.
git rev-parse -q --verify MERGE_HEAD >/dev/null || exit 1
git restore --source="$fork_head" --staged --worktree -- README.md
notes=()
here=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
# One side deleted the file and the other edited it. There are no markers, so mergiraf would
# return the surviving copy as solved and bring back what was deleted.
kept_deleted=()
upstream_deleted=()
while IFS= read -r -d '' file; do
  stages=$(git ls-files -u -- "$file" | awk '{print $3}' | tr -d '\n')
  case "$stages" in
    13) git rm -q --cached -- "$file" && rm -f -- "$file" && kept_deleted+=("$file") ;;
    12) upstream_deleted+=("$file") ;;
  esac
done < <(git diff --name-only --diff-filter=U -z)
if [ ${#kept_deleted[@]} -gt 0 ]; then
  notes+=("Kept deleted, as in the fork, though upstream changed them: ${kept_deleted[*]}")
fi
if git diff --name-only --diff-filter=U | grep -qxF "$route_tree"; then
  # Upstream's tree lacks fork routes; `fork-upstream-sync.sh routes` regenerates it before the checks.
  git checkout --theirs -- "$route_tree"
  git add -- "$route_tree"
  notes+=("Took upstream's $route_tree; the sync regenerates it from the route files.")
fi
review=$(mktemp)
result=$(mktemp)
trap 'rm -f "$review" "$result"' EXIT
# The only source of files for every step below, so none can pick up one that was refused.
open_conflicts() {
  local file
  while IFS= read -r -d '' file; do
    grep -qxF -- "$file" "$review" || printf '%s\0' "$file"
  done < <(git diff --name-only --diff-filter=U -z)
}
# Runs one step on the open conflicts. A step that crashes has judged nothing, so everything
# still in conflict is left for review.
merge_step() {
  local note file files=()
  while IFS= read -r -d '' file; do files+=("$file"); done < <(open_conflicts)
  if [ ${#files[@]} -eq 0 ]; then return 0; fi
  if note=$(python3 "$here/$1" "$review" "${files[@]}"); then
    [ -z "$note" ] || notes+=("$note")
  else
    echo "$1 failed. The files still in conflict are left for review." >&2
    git diff --name-only --diff-filter=U -z | tr '\0' '\n' >>"$review"
  fi
}
merge_step fork-merge-catalogs.py
# Before mergiraf, which merges import lists by position and can attach a name to the wrong module.
merge_step fork-merge-imports.py
if command -v mergiraf >/dev/null; then
  solved=()
  while IFS= read -r -d '' file; do
    case " ${upstream_deleted[*]-} " in *" $file "*) continue ;; esac
    # Files it cannot fully solve keep Git's markers, so rerere and a person see the usual conflict.
    if mergiraf solve --stdout -- "$file" >"$result" 2>/dev/null &&
      [ -s "$result" ] && ! grep -qE '^(<{7}|>{7})( |$)' "$result"; then
      cat "$result" >"$file"
      git add -- "$file"
      solved+=("$file")
    fi
  done < <(open_conflicts)
  if [ ${#solved[@]} -gt 0 ]; then
    notes+=("Resolved by mergiraf $(mergiraf --version | awk '{print $2}'): ${solved[*]}")
  fi
fi
merge_step fork-merge-additions.py
for note in ${notes[@]+"${notes[@]}"}; do echo "$note"; done
while IFS= read -r file; do
  case " ${upstream_deleted[*]-} " in *" $file "*) continue ;; esac
  echo "Left for review, not resolved automatically: $file"
done < <(sort -u "$review")
for file in ${upstream_deleted[@]+"${upstream_deleted[@]}"}; do
  echo "$file: upstream deleted it and the fork had edited it. Move the fork part to a fork-owned file, then 'git rm' it."
done
# A merge without conflicts can still leave fork files importing what upstream moved or removed.
if [ -f "$here/fork-import-check.py" ] && [ -z "$(git diff --name-only --diff-filter=U)" ]; then
  python3 "$here/fork-import-check.py" ||
    echo 'Fix these imports after the merge commit; Git does not see them as conflicts.' >&2
fi
if [ -n "$(git diff --name-only --diff-filter=U)" ]; then exit 1; fi
args=(-m "$message")
for note in ${notes[@]+"${notes[@]}"}; do args+=(-m "$note"); done
git commit "${args[@]}"

#!/usr/bin/env bash
# Fork validation and footprint checks (called by nightly-fork.yml and local hooks).
#   checks           typecheck the packages the fork changes and run every test file it touched
#   footprint [REV]  list upstream-owned files the fork edits, with changed line counts;
#                    measures the working tree by default, or REV (e.g. HEAD) if given
# checks and footprint compare against UPSTREAM_SHA, else the upstream commit HEAD contains,
# so a fetched but unmerged upstream/main does not count its own changes as fork edits.
set -euo pipefail

summary() { echo "$1" >> "${GITHUB_STEP_SUMMARY:-/dev/stderr}"; }
fork_base() {
  if [ -n "${UPSTREAM_SHA:-}" ]; then echo "$UPSTREAM_SHA"; else git merge-base HEAD refs/remotes/upstream/main; fi
}

cmd=${1:?usage: fork-upstream-sync.sh checks|footprint [REV]}
shift
case "$cmd" in
  guards)
    upstream=$(fork_base)
    python3 scripts/fork-merge-upstream.test.py
    UPSTREAM_SHA="$upstream" python3 scripts/fork-import-check.py
    python3 scripts/fork-footprint-budget.test.py
    python3 scripts/fork-telemetry-guard.test.py
    python3 scripts/fork-feature-guard.test.py
    python3 scripts/fork-failed-tests.test.py
    python3 scripts/fork-nightly-release.test.py
    python3 scripts/fork-release-assets.test.py
    python3 scripts/build-termux-server.test.py
    UPSTREAM_SHA="$upstream" python3 scripts/fork-footprint-budget.py
    # Upstream must not add a telemetry sender or turn fork analytics back on.
    python3 scripts/fork-telemetry-guard.py --rev HEAD
    # Every fork test must protect a listed feature; in a sync, every file fork main owned must survive.
    before_arg=()
    if [ -n "${FORK_CHANGED_CHECKS_BASE:-}" ] &&
      [ "$(git merge-base "$FORK_CHANGED_CHECKS_BASE" refs/remotes/upstream/main)" != "$upstream" ]; then
      before_arg=(--before "$FORK_CHANGED_CHECKS_BASE")
    fi
    python3 scripts/fork-feature-guard.py check --rev HEAD "${before_arg[@]}"
    ;;
  checks)
    upstream=$(fork_base)
    suite=${1:-all}
    case "$suite" in
      all) "$0" guards ;;
      other|web|server-[1-4]/4) ;;
      changed-1/1|changed-[1-4]/4)
        : "${FORK_CHANGED_CHECKS_BASE:?missing PR base}"
        export FORK_VITEST_SHARD=${suite#changed-}
        ;;
      *) echo "Unknown validation suite: $suite" >&2; exit 2 ;;
    esac
    RUNNER_TEMP=${RUNNER_TEMP:-$(mktemp -d)}
    # Git hooks put a relative node_modules/.bin on PATH, which breaks after cd into a package.
    PATH="$(git rev-parse --show-toplevel)/node_modules/.bin:$PATH"
    status=0
    if [[ "$suite" = changed-* || ( "$suite" = all && -n "${FORK_CHANGED_CHECKS_BASE:-}" ) ]]; then
      # A large upstream merge changes hundreds of test files; the default 900 s kills the run.
      changed_log="$RUNNER_TEMP/check-changed.log"
      if ! CHECK_CHANGED_TIMEOUT="${CHECK_CHANGED_TIMEOUT:-2400}" vp run check:changed "$FORK_CHANGED_CHECKS_BASE" 2>&1 | tee "$changed_log"; then
        # Hundreds of files share one small runner, so slow browser tests can time out. When only
        # the test step failed, each failed file must pass again on its own (a real break still fails).
        if python3 scripts/fork-failed-tests.py "$changed_log" > "$RUNNER_TEMP/rerun-tests.txt"; then
          echo "Rerunning the failed test files alone:"
          cat "$RUNNER_TEMP/rerun-tests.txt"
          for package in $(cut -d' ' -f1 "$RUNNER_TEMP/rerun-tests.txt" | uniq); do
            tests=()
            while read -r test; do tests+=("$test"); done < <(awk -v p="$package" '$1 == p { print $2 }' "$RUNNER_TEMP/rerun-tests.txt")
            echo "::group::$package rerun alone (${#tests[@]} files)"
            (cd "$package" && vp test run "${tests[@]}") || status=1
            echo "::endgroup::"
          done
          [ "$status" -eq 0 ] || summary "A test that failed under full load also failed alone."
        else
          status=1
        fi
      fi
      if [[ "$suite" = changed-* ]]; then exit "$status"; fi
    fi
    if [[ "$suite" = all || "$suite" = other ]]; then
      for package in packages/contracts packages/shared packages/client-runtime packages/ssh apps/server apps/web apps/mobile apps/desktop; do
        echo "::group::$package typecheck"
        (cd "$package" && vp exec effect-tsgo tsrs --noEmit --pretty false) || status=1
        echo "::endgroup::"
      done
    fi
    # Tests the fork added or changed, run from each package so its own Vitest config applies.
    git diff --name-only --diff-filter=AM "$upstream" HEAD -- '*.test.ts' '*.test.tsx' |
      awk -F/ '($1 == "apps" || $1 == "packages") && NF > 2 { print $1 "/" $2 " " substr($0, length($1 "/" $2) + 2) } $1 == "scripts" { print "scripts " substr($0, 9) }' |
      sort > "$RUNNER_TEMP/fork-tests.txt"
    # Upstream tests beside upstream files the fork mounts into keep upstream defaults intact.
    # reactCompilerCoverage compiles every mobile source file, fork files included.
    cat >> "$RUNNER_TEMP/fork-tests.txt" <<'TESTS'
apps/desktop src/electron/ElectronShell.test.ts
apps/mobile src/reactCompilerCoverage.test.ts
apps/mobile src/features/settings/settings-search.test.ts
apps/mobile src/features/threads/threadList.test.ts
apps/mobile src/features/layout/workspace/workspace-tabs-state.test.ts
apps/server src/orchestration-v2/IdleCompaction.test.ts
apps/server src/orchestration-v2/Adapters/ClaudeAdapter.test.ts
apps/server src/process/externalLauncher.test.ts
apps/server src/ws.test.ts
apps/web src/components/chat/OpenInPicker.browser.test.tsx
apps/web src/components/ChatMarkdown.browser.test.tsx
apps/web src/components/ChatMarkdown.permissions.browser.test.tsx
apps/web src/components/files/AttachmentFilePreview.browser.test.tsx
apps/web src/hooks/useThreadActionMenu.test.ts
apps/web src/components/threadActionMenu.logic.test.ts
apps/web src/components/Sidebar.logic.test.ts
apps/web src/components/Sidebar.drag.test.ts
apps/web src/components/Sidebar.pointer.browser.test.tsx
apps/web src/editorPreferences.test.ts
packages/client-runtime stories/RpcSession.story.ts
packages/client-runtime src/state/customSnooze.test.ts
packages/client-runtime src/state/threadSort.test.ts
packages/ssh src/tunnel.test.ts
packages/shared src/serverSettings.test.ts
packages/shared src/composerInlineTokens.test.ts
TESTS
    while read -r package test; do
      [ -f "$package/$test" ] || { echo "Missing selected test: $package/$test" >&2; exit 1; }
    done < "$RUNNER_TEMP/fork-tests.txt"
    sort -u -o "$RUNNER_TEMP/fork-tests.txt" "$RUNNER_TEMP/fork-tests.txt"
    for package in $(cut -d' ' -f1 "$RUNNER_TEMP/fork-tests.txt" | uniq); do
      # Pass the complete server selection to Vitest's weighted sequencer on every shard.
      tests=()
      case "$suite:$package" in
        all:*|web:apps/web) ;;
        server-*:apps/server) tests=(--shard "${suite#server-}") ;;
        other:apps/server|other:apps/web) continue ;;
        other:*) ;;
        *) continue ;;
      esac
      while read -r test; do tests+=("$test"); done < <(awk -v p="$package" '$1 == p { print $2 }' "$RUNNER_TEMP/fork-tests.txt")
      echo "::group::$package tests ($suite)"
      (cd "$package" && vp test run "${tests[@]}") || status=1
      echo "::endgroup::"
    done
    [ "$status" -eq 0 ] || summary "Fork validation failed after merging upstream; main was not changed."
    exit "$status"
    ;;
  footprint)
    # Fork edits inside upstream files are where merge conflicts come from; keep this list short.
    upstream=$(fork_base)
    git diff --numstat --diff-filter=MD "$upstream" "$@" -- . ':!README.md' |
      awk '{ printf "%6d  %s\n", $1 + $2, $3; total += $1 + $2 } END { printf "%6d  total lines in %d upstream files\n", total, NR }' |
      sort -rn
    ;;
  *) echo "unknown command: $1" >&2; exit 2 ;;
esac

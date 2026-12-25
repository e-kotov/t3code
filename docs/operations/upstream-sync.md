# Upstream sync

This fork follows `pingdotgg/t3code` `main` via manual sync pull requests (`sync/upstream-*`).
Releases (`vX.Y.Z-ek.N`, see [fork-release.md](fork-release.md)) are cut from fork `main`
whenever a checkpoint is wanted; they are not tied to upstream stable releases.

## Manual upstream sync

Every agent-authored change goes through a feature branch and a pull request to
`e-kotov/t3code` `main`, including tiny changes and upstream merges. Start from `origin/main`;
do not develop or commit on local `main` or push work directly to `main`.

Keep Greptile enabled for substantive work. For a very minor change, or when Egor explicitly
requests it, create the PR with the `skip-greptile` label. The checked-in `greptile.json`
uses `disabledLabels` for this; a title tag or Git tag does not replace the label. CI and any
requested independent review still apply. Apply the label at creation, before review starts.

Egor's Mac keeps no `node_modules` (10–20 GB). Resolve conflicts with git alone and let the
PR's GitHub checks validate the result. A manual upstream merge preserves both sides' intent;
`rerere` is enabled, and `scripts/fork-merge-upstream.sh` automates the mechanical parts:

- Preserves the fork-owned `README.md`, including when upstream edits would otherwise merge
  cleanly; upstream documentation remains linked from the fork landing page.
- Takes upstream's `apps/web/src/routeTree.gen.ts` on conflict (`Fork sync check` regenerates
  it with the fork's routes).
- Keeps fork-deleted files deleted when upstream edits them, and blocks when upstream deletes
  a file the fork had edited (move the fork part to a fork-owned file).
- Runs `fork-merge-catalogs.py` (entry-by-entry translation catalog merge), `fork-merge-imports.py`
  (name-by-name import merge), `fork-merge-additions.py` (non-overlapping line additions), and
  [mergiraf](https://mergiraf.org) (pinned in `.github/actions/setup-mergiraf`) on remaining
  conflicts, leaving real disagreements marked for review.
- Runs `fork-import-check.py` to catch imports broken by upstream moves or deletions without
  a Git conflict.

Check cleanly merged fork mounts too, then commit, push and open a PR:

```sh
git fetch origin main
git fetch upstream main
git switch -c sync/upstream-$(date +%F) origin/main
bash scripts/fork-merge-upstream.sh upstream/main "Merge upstream main"
# Resolve remaining conflicts and inspect all fork mounts.
VP_GIT_HOOKS=0 git commit --no-edit
git push -u origin HEAD
gh pr create --repo e-kotov/t3code --base main
```

`VP_GIT_HOOKS=0` skips the dependency-based local hook; it does not waive hosted checks or
review. Always merge upstream sync PRs with a merge commit (never squash or rebase) so future
syncs keep the upstream parent in Git history. Merge the PR only when authorized and required
checks and reviews pass. Never rewrite `main` or disable its protection.

`Fork sync check` (`.github/workflows/fork-sync-check.yml`) runs on every push to a `sync/**`
branch and validates conflict markers, unresolved imports, types, lint, unused code, and all
fork tests across 10 shards. If formatting, the route tree or a translation catalog needs a
change, it uploads `fork-sync-fixups`; apply it with `git apply`, review it and push.

`scripts/fork-upstream-sync.sh checks` (run by `.github/workflows/nightly-fork.yml` and local
hooks) also rejects any growth beyond the reviewed per-file upstream-edit budget or any budgeted
fork mount dropped to 0 lines, any new telemetry vendor or endpoint reference in shipped code
(`scripts/fork-telemetry-guard.py`), and any missing fork-owned file or unregistered fork test
(`scripts/fork-feature-guard.py check`). Native Go engine and Kotlin unit tests run in
`.github/workflows/fork-native-tests.yml` (via `.github/actions/fork-native-tests`).

Keep fork logic in fork-owned files with small mount points in upstream files; this keeps
future conflicts small. See `.agents/skills/fork-development/SKILL.md` for the branch and PR rules.

## Guards for fork development

- GitHub ruleset **Protect fork main** blocks force-pushes and deletion of `main`.
- `.vite-hooks/pre-push` runs `scripts/fork-upstream-sync.sh checks` before a push to `main`,
  refuses a push that would drop remote commits, and warns about untested code and edits to
  upstream-owned files. `FORK_SKIP_CHECKS=1` skips the checks. Without local dependencies it
  refuses the push. Its legacy direct-push advice is not an authorization to bypass the
  feature-branch and PR rules above.
- `scripts/fork-upstream-sync.sh footprint [REV]` lists upstream files the fork edits: the
  working tree by default, `HEAD` for committed work only. It and `checks` compare against
  `UPSTREAM_SHA` when set, otherwise against the upstream commit `HEAD` already contains, so a
  freshly fetched `upstream/main` does not count unmerged upstream changes as fork edits.
- Agent rules: `.agents/skills/fork-development/SKILL.md`, linked from `AGENTS.md`.
- `scripts/fork-features.json` lists each fork feature with its guide and the tests that protect
  it. Every fork-owned test must belong to a feature, and the README feature list between the
  `fork-features` markers is generated from it with
  `python3 scripts/fork-feature-guard.py readme --write`. `.github/workflows/fork-feature-guard.yml`
  checks both on every pull request.

## Upstream edit budget

`scripts/fork-footprint-budget.json` caps changed lines in each upstream-owned file.
Newly touched or deleted upstream files have a zero budget. Fork-owned files do not consume it.
The explicit exception is `README.md`: it is now the fork's own landing page, preserved by
the merge helper and excluded from the mount budget. Its upstream counterpart remains linked.
The sync and pre-push checks reject growth before typechecking. This catches expanding
integration points before they become recurring conflicts. They also reject a budgeted file
whose fork diff falls to 0 lines, because that usually means a merge silently dropped a fork
mount: restore it, or run `--write` only if the feature was intentionally retired. A partial
reduction only prints a warning, since extractions and upstream refactors shrink mounts too;
verify the feature, then record the smaller budget with `--write`.

After reviewing an unavoidable mount change, commit it and run
`python3 scripts/fork-footprint-budget.py --write`, then review and commit the budget diff.
Never refresh the budget automatically in CI. The comparison uses the incorporated upstream
base, so unmerged upstream work does not inflate it. Upstream refactors can require a reviewed
budget adjustment even when the fork feature is unchanged.

## What the sync checks cover

Tests the fork adds or changes run automatically, so this map names anchors. A green sync
does not cover the right-hand column; check those on a device or in the named workflow before
a release that touches them.

| Fork capability                    | Sync / nightly checks run                                                                                                                                                                                                                                                                                                                                                                                    | Not covered by the sync checks                                                                                                                                                                |
| ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cache HUD and warming              | `packages/shared/src/cacheHud.test.ts`, `apps/server/src/orchestration-v2/ProjectionCacheHud.test.ts`, `Adapters/ClaudeAdapterV2.cacheTtl.test.ts`, `CacheWarmingService.test.ts`, `CacheWarmingDispatch.integration.test.ts`, upstream `ClaudeAdapter.test.ts` and `serverSettings.test.ts`                                                                                                                 | Web and mobile HUD rendering (`apps/web/src/components/chat/CacheHud.tsx`, `apps/mobile/src/features/threads/CacheHud.tsx`, `CacheWarmingControls.tsx`); a real warm-up turn                  |
| Order, groups, machine metadata    | Upstream `threadSort` tests in web and client-runtime, `Sidebar.logic`, `Sidebar.drag` and `Sidebar.pointer` tests, mobile `conversationListOptions`/`ConversationThreadListFilters`, `threadList.test.ts`, `mobileMachineContext.test.ts`, client-runtime `machineGroupStatus`, `serverLabel`, `slurmJob*`, fork-changed `supervisor` tests and pinned upstream `session.test.ts`, server `SlurmJob*` tests | Multi-machine layouts on screen                                                                                                                                                               |
| Assistant citations                | Shared citation/token tests, web ChatMarkdown browser tests, mobile forkComposerCitationSafety.test.tsx and assistantCitationPassageBridge.test.ts                                                                                                                                                                                                                                                           | Native selection and source jumps on an iOS or Android device; the bridge test uses a synthetic Android text stream                                                                           |
| Editors                            | Contracts, server, desktop and web `forkEditors`/`customEditor*` tests, `useConfiguredEditors.test.ts`, `forkLocalEditorActions.browser.test.ts`, upstream `OpenInPicker`, `editorPreferences` and `externalLauncher` tests                                                                                                                                                                                  | Launching an editor from the desktop app                                                                                                                                                      |
| Utilities and Termux               | Contracts `deviceUtilities`/`deviceCommands` tests, desktop `deviceUtilities`/`deviceCommands` tests, web `deviceCommands.logic.test.ts`, mobile `termuxCommands.logic.test.ts` and upstream `workspace-tabs-state.test.ts`                                                                                                                                                                                  | Kotlin `DeviceUtilitiesTest.kt`/`TermuxCommandsTest.kt` and the `t3-native-controls` compile run in the sync's `native` job, not in its TypeScript checks; a real Termux command on the phone |
| Built-in tailnet and notifications | `packages/client-runtime/src/connection/builtInTailnet.test.ts`, mobile `directNotifications.test.ts` and upstream `SettingsRouteScreen.logic.test.ts`                                                                                                                                                                                                                                                       | Go engine tests (`apps/mobile/modules/t3-tailnet/go`) and `DirectAgentEventsTest.kt` run in the sync's `native` job; joining a tailnet and receiving Android notifications on the device      |

All eight typechecks and the fork test groups run even if an earlier group fails, so one
validation run reports integration failures across packages.

The sync's TypeScript checks do not compile Kotlin; its `native` job compiles the fork's Android
modules, including fork edits in upstream Kotlin files such as `T3WorkspaceNavigationModule.kt`.

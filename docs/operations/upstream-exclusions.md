# Upstream integration exclusions

This ledger records selective, history-preserving upstream integrations in this fork. An upstream commit in the history does not necessarily mean every behavior in that commit is present. For each range, keep the integrated behavior and remaining exclusions separate; revisit excluded behavior with the listed compatibility and regression checks. Do not assume a later merge will restore an excluded change.

**This ledger starts at range 1.** Upstream commits merged before it can also be in the history without their code, and there is no complete list of those. Reviews of range 2 found these:

- [7744a151](https://github.com/pingdotgg/t3code/commit/7744a151320) ([#66428](https://github.com/pingdotgg/t3code/pull/66428)): OpenCode's own subagents do not receive T3 Code's session instructions. Port with the OpenCode adapter tests.
- [b5ba3125](https://github.com/pingdotgg/t3code/commit/b5ba3125616) ([#67794](https://github.com/pingdotgg/t3code/pull/67794)): file comment ranges are not kept through every edit. Port with the file preview browser tests.
- [2376f031](https://github.com/pingdotgg/t3code/commit/2376f0310e1) ([#67521](https://github.com/pingdotgg/t3code/pull/67521)): model mentions in curly quotes do not become chips. Port with the excluded model mention commits in range 2.
- [52dbe342](https://github.com/pingdotgg/t3code/commit/52dbe3421eb) ([#67305](https://github.com/pingdotgg/t3code/pull/67305)): was missing; ported with range 2.

## Range 1: 303b66fa…8ad898c2 (8 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/303b66fa46aba42881d661a0ced8818b8c08dcdb...8ad898c201b540d5adf0752abb0eec4991eea5ba)

The bridge uses the pinned upstream commit as a genuine merge parent. It preserves the fork's existing clone confirmation, thread link parser, permissions, native input ownership and mobile behavior. The two conflicting thread-link paths retain the reviewed fork versions. The following entries describe the selected tree and its required tests.

### [22106960](https://github.com/pingdotgg/t3code/commit/22106960f61d81874a87c25b7e05d932bdb5ac11) — Nitro PR author qualifier

**Excluded.** Native toolbar detachment can clear the field and deliver a delayed empty callback. Keep the existing picker/list behavior. Revisit with exact environment/project/route/session ownership, a revision-stamped native park/restore handoff, and Android and iOS tests for park/push/pop and late closed-field callbacks.

Affected paths:

- `apps/mobile-nitro/src/features/pull-requests/PullRequestFilterSearchScreen.tsx`
- `apps/mobile-nitro/src/features/pull-requests/PullRequestsScreen.tsx`
- `apps/mobile-nitro/src/features/pull-requests/pullRequestList.ts`

### [7c554f6e](https://github.com/pingdotgg/t3code/commit/7c554f6e1f9dc85c1983f0b4b20914753f995914) — touch project-script editing

**Excluded.** Retain existing project-script actions; a touch target must open the editor rather than run the script. Revisit with a real trusted touch test of editor selection, script non-execution, and cancellation.

Affected path: `apps/web/src/components/ProjectScriptsControl.tsx`.

### [fe80c688](https://github.com/pingdotgg/t3code/commit/fe80c68899c090cc2f7efc188eb41a0efdd3d480) — held Enter and clone destination

**Contextually integrated earlier** in [#474](https://github.com/e-kotov/t3code/pull/474). Keep current fork repeat/IME and fresh Enter clone-confirmation behavior and the actual browser regression. The raw upstream hunk is not reapplied over the fork adaptation.

Affected upstream path: `apps/web/src/components/CommandPalette.tsx`.

### [0d4448fe](https://github.com/pingdotgg/t3code/commit/0d4448fecaff91d48faf2cfcc82c54225fbfa0d2) — Nitro PR diff refresh

**Excluded.** Retain current refresh and diff ownership. Revisit with owner-generation cancellation and tests switching thread, repository, and PR head during delayed refresh. Do not attach stale cached rows or clear a newer refresh spinner.

Affected paths:

- `apps/mobile-nitro/src/features/pull-requests/PullRequestDiffScreen.tsx`
- `apps/mobile-nitro/src/features/pull-requests/PullRequestFilesScreen.tsx`
- `apps/mobile-nitro/src/features/pull-requests/pullRequestDiff.ts`
- `apps/mobile-nitro/src/features/review/ThreadReviewScreen.tsx`
- `apps/mobile-nitro/src/lib/usePullRefresh.ts` (upstream addition remains absent)

### [ef1f0c71](https://github.com/pingdotgg/t3code/commit/ef1f0c71076f7a7bf45125cf1c6dad519b63c0c8) — touch panel-tab reorder

**Excluded.** Retain existing panel-tab layout, scrolling and drag behavior. Revisit with real coarse-pointer gestures verifying reorder when tabs fit, horizontal scrolling when they overflow, and cancellation.

Affected path: `apps/web/src/components/RightPanelTabs.tsx`.

### [a43eaddc](https://github.com/pingdotgg/t3code/commit/a43eaddcbb8fe7383b5b2c26e8bcf92d724406ab) — nested Escape dismissal

**Integrated as an adaptation in this bridge.** Dialog and Sheet cancel only a closing Escape event for repeated keys or IME composition, retaining fresh Escape, outside clicks, opening and normal callback semantics. Retain the fork's existing RightPanelSheet repeat and code-search guard instead of the raw upstream removal. The real nested picker browser regression checks held/repeated Escape, IME/229, focus, document isolation and a fresh Escape closing the parent exactly once. Future changes to these primitives must preserve that test and the existing RightPanelSheet behavior.

Affected paths:

- `apps/web/src/components/ui/dialog.tsx` (adapted)
- `apps/web/src/components/ui/sheet.tsx` (adapted)
- `apps/web/src/components/RightPanelSheet.tsx` (fork behavior retained)
- `apps/web/src/components/ui/dialog.browser.test.tsx` (new regression)

### [2a48c87f](https://github.com/pingdotgg/t3code/commit/2a48c87f37c0fa65ee55f9d2a013220b9a37dc4c) — touch Open in system browser

**Excluded.** Retain current preview action and authorization boundaries. Revisit with actual touch tests for an available authorized URL action, no callback/absent URL, and no unintended navigation.

Affected path: `apps/web/src/components/preview/PreviewChromeRow.tsx`.

### [8ad898c2](https://github.com/pingdotgg/t3code/commit/8ad898c201b540d5adf0752abb0eec4991eea5ba) — Markdown source ranges for thread links

**Excluded.** Retain the existing validated fork parser, thread-link labels, source mapping, mobile offsets, copy/selection behavior and dependency lock. The new source-range extraction is coupled to different bare thread URI parsing and projected link-label readers. Revisit only with exact valid/malformed links, escaped/fenced content, UTF-16 offsets, existing citations and scope-specific metadata; verify both mobile clients and shared parser/copy tests. No new link-label reader or dependency change is included.

Affected paths:

- `apps/mobile-nitro/src/features/thread/threadLinkChips.logic.ts`
- `apps/mobile-nitro/src/features/thread/threadLinkChips.ts`
- `apps/mobile/src/features/threads/PendingUserInputCard.tsx`
- `apps/mobile/src/features/threads/ThreadFeed.tsx`
- `apps/mobile/src/features/threads/useLiveThreadLinkLabels.ts` (upstream addition remains absent)
- `apps/mobile/src/lib/filePreview.test.ts`
- `apps/mobile/src/state/entities.ts`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/state/threadLinks.ts` (upstream addition remains absent)
- `packages/shared/package.json`
- `packages/shared/src/threadLinks.test.ts` (exact fork conflict resolution)
- `packages/shared/src/threadLinks.ts` (exact fork conflict resolution)
- `packages/shared/src/threadLinksCopy.ts`
- `pnpm-lock.yaml`

## Range 2: 1c1779d8…53072ba5 (287 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/8ad898c201b540d5adf0752abb0eec4991eea5ba...53072ba5caa4bc6790d02789a43d9601a81a3164)

The pinned upstream commit is a genuine merge parent. Each of the 287 commits was replayed on the fork tree and decided as a unit:

| Decision                                                         | Commits |
| ---------------------------------------------------------------- | ------- |
| Integrated without changes to upstream's edit                    | 143     |
| Integrated with an adaptation, listed below                      | 32      |
| Already in the fork as a reviewed port; the fork version is kept | 56      |
| **Excluded**, listed below                                       | 56      |

`.github` and `.vite-hooks` are identical to the fork. Exclusions from range 1 still apply. Where an exclusion says that a fix is missing, the original bug can still occur in the fork.

### Excluded

#### [1c1779d8](https://github.com/pingdotgg/t3code/commit/1c1779d85e0deafb636d053b6f95e1cbe5173b0c) ([#64369](https://github.com/pingdotgg/t3code/pull/64369)) — feat(mobile): link environments, forget a link and route pull requests from the phone

- **Omitted:** Upstream's link, forget and pull request routing pages for phones. The fork shipped a scoped adaptation of link/renew/forget in #466; **pull request routing from the phone is not included**. mobile Environments redesign.
- **Retained:** the fork's existing Environments pages and its own Link, Renew and Forget controls with source, permission and relationship rechecks (#466).
- **Revisit:** Port the whole chain together, starting at 1c1779d8, onto the fork's guarded forget outcomes. Test both mobile clients on Android and iOS: link, renew, forget, partial cleanup, and switching machines during a pending action.

<details><summary>30 affected paths</summary>

- `apps/mobile-nitro/src/features/settings/EnvironmentScreen.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/LinkEnvironmentScreen.tsx`
- `apps/mobile-nitro/src/features/settings/LinkedEnvironmentsSection.tsx`
- `apps/mobile-nitro/src/features/settings/PullRequestRoutingSection.tsx`
- `apps/mobile-nitro/src/features/settings/SettingsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/SettingsTab.tsx`
- `apps/mobile-nitro/src/features/settings/controls.tsx`
- `apps/mobile-nitro/src/features/thread/LinkRequestCard.tsx`
- `apps/mobile-nitro/src/navigation/appLinks.ts`
- `apps/mobile-nitro/src/routes.ts`
- `apps/mobile-nitro/src/state/linkDraft.ts`
- `apps/mobile-nitro/src/ui/Grouped.tsx`
- `apps/mobile/src/Stack.tsx`
- `apps/mobile/src/features/connection/ConnectionsRouteScreen.tsx`
- `apps/mobile/src/features/connection/LinkedEnvironmentsSection.tsx`
- `apps/mobile/src/features/connection/PullRequestRoutingSettings.tsx`
- `apps/mobile/src/features/settings/SettingsEnvironmentDetailRouteScreen.tsx`
- `apps/mobile/src/features/settings/SettingsLinkEnvironmentRouteScreen.tsx`
- `apps/mobile/src/features/threads/LinkRequestCard.tsx`
- `apps/mobile/src/state/linkDraft.ts`
- `apps/web/src/components/settings/EnvironmentsMapDetails.tsx`
- `apps/web/src/components/settings/LinkedEnvironmentsSettings.tsx`
- `apps/web/src/components/settings/PullRequestRoutingSettings.tsx`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/linkBatch.ts`
- `packages/client-runtime/src/linkForm.ts`
- `packages/client-runtime/src/pullRequestRoutingOptions.ts`
- `apps/mobile/src/i18n/translations/*.json (11 catalogs)`
- `apps/web/src/i18n/translations/*.json (11 catalogs)`

</details>

#### [8851be9c](https://github.com/pingdotgg/t3code/commit/8851be9cbb3fd1b5a06f646539e0973ae053d349) ([#64357](https://github.com/pingdotgg/t3code/pull/64357)) — feat(mobile): rename an environment, change its icon, copy its MCP URL and update every server at once

- **Omitted:** Renaming an environment, changing its icon, copying its MCP URL and updating every server at once, on mobile.
- **Retained:** the fork's existing Environments pages and its own Link, Renew and Forget controls with source, permission and relationship rechecks (#466).
- **Revisit:** Port the whole chain together, starting at 1c1779d8, onto the fork's guarded forget outcomes. Test both mobile clients on Android and iOS: link, renew, forget, partial cleanup, and switching machines during a pending action.

<details><summary>22 affected paths</summary>

- `apps/mobile-nitro/src/features/settings/EnvironmentIdentitySection.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentRows.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentScreen.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/UpdateAllServersSection.tsx`
- `apps/mobile/src/components/EnvironmentMachineSymbol.tsx`
- `apps/mobile/src/features/connection/ConnectionEnvironmentRow.tsx`
- `apps/mobile/src/features/settings/EnvironmentIdentitySection.tsx`
- `apps/mobile/src/features/settings/SettingsEnvironmentDetailRouteScreen.tsx`
- `apps/mobile/src/features/settings/SettingsEnvironmentsRouteScreen.tsx`
- `apps/mobile/src/features/settings/UpdateAllServersSection.tsx`
- `apps/web/src/components/EnvironmentMachineIcon.tsx`
- `apps/web/src/components/settings/EnvironmentIconPicker.tsx`
- `apps/web/src/components/settings/RenameEnvironmentDialog.tsx`
- `apps/web/src/components/sidebar/updateEverything.logic.ts`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/connection/presentation.ts`
- `packages/client-runtime/src/environmentIdentity.ts`
- `packages/client-runtime/src/updateServers.test.ts`
- `packages/client-runtime/src/updateServers.ts`
- `apps/mobile/src/i18n/translations/*.json (11 catalogs)`
- `apps/web/src/i18n/translations/*.json (11 catalogs)`

</details>

#### [f0a60e0f](https://github.com/pingdotgg/t3code/commit/f0a60e0f54c079d8551fc3edd161bccc72ba31cf) ([#68584](https://github.com/pingdotgg/t3code/pull/68584)) — feat(mobile): a simpler Environments list and a page per machine

- **Omitted:** Simplified Environments list and one page per machine.
- **Retained:** the fork's existing Environments pages and its own Link, Renew and Forget controls with source, permission and relationship rechecks (#466).
- **Revisit:** Port the whole chain together, starting at 1c1779d8, onto the fork's guarded forget outcomes. Test both mobile clients on Android and iOS: link, renew, forget, partial cleanup, and switching machines during a pending action.

<details><summary>100 affected paths</summary>

- `apps/mobile-nitro/Modules/T3UIKit/android/src/main/java/com/margelo/nitro/app/t3uikit/HybridT3UIKit.kt`
- `apps/mobile-nitro/Modules/T3UIKit/ios/HybridT3UIKit.swift`
- `apps/mobile-nitro/Modules/T3UIKit/src/T3UIKit.nitro.ts`
- `apps/mobile-nitro/src/features/newChat/NewChatEnvironmentScreen.tsx`
- `apps/mobile-nitro/src/features/settings/AddEnvironmentScreen.tsx`
- `apps/mobile-nitro/src/features/settings/ConnectOnboardingScreen.tsx`
- `apps/mobile-nitro/src/features/settings/ConnectionDiagnosisDetails.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentDiagnosisScreen.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentHeader.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentIconPicker.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentIdentitySection.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentRouteScreen.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentRows.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentScreen.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentSections.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/LinkEnvironmentScreen.tsx`
- `apps/mobile-nitro/src/features/settings/LinkedEnvironmentsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/LinkedEnvironmentsSection.tsx`
- `apps/mobile-nitro/src/features/settings/ProvidersScreen.tsx`
- `apps/mobile-nitro/src/features/settings/PullRequestRoutingScreen.tsx`
- `apps/mobile-nitro/src/features/settings/PullRequestRoutingSection.tsx`
- `apps/mobile-nitro/src/features/settings/SettingsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/SettingsTab.tsx`
- `apps/mobile-nitro/src/features/settings/UpdateAllServersSection.tsx`
- `apps/mobile-nitro/src/features/settings/controls.tsx`
- `apps/mobile-nitro/src/features/settings/environmentActions.ts`
- `apps/mobile-nitro/src/features/settings/environmentPage.ts`
- `apps/mobile-nitro/src/features/settings/useEnvironmentUpdate.ts`
- `apps/mobile-nitro/src/features/thread/LinkRequestCard.tsx`
- `apps/mobile-nitro/src/navigation/appLinks.ts`
- `apps/mobile-nitro/src/navigation/rootNavigation.ts`
- `apps/mobile-nitro/src/routes.ts`
- `apps/mobile-nitro/src/ui/Grouped.tsx`
- `apps/mobile-nitro/src/ui/ReorderPage.tsx`
- `apps/mobile-nitro/src/ui/materialYou.ts`
- `apps/mobile-nitro/src/ui/theme.ts`
- `apps/mobile-nitro/src/ui/uikit.ts`
- `apps/mobile/generated-uniwind-default-theme-variables.json`
- `apps/mobile/generated-uniwind-themes.css`
- `apps/mobile/src/Stack.tsx`
- `apps/mobile/src/components/ui/AppSymbol.android.tsx`
- `apps/mobile/src/components/ui/HoldDragRow.tsx`
- `apps/mobile/src/components/ui/ListRow.tsx`
- `apps/mobile/src/components/ui/ListRowLayout.tsx`
- `apps/mobile/src/features/cloud/cloudEnvironmentPresentation.ts`
- `apps/mobile/src/features/connection/CloudEnvironmentRows.tsx`
- `apps/mobile/src/features/connection/ConnectionEnvironmentRow.tsx`
- `apps/mobile/src/features/connection/ConnectionsNewRouteScreen.tsx`
- `apps/mobile/src/features/connection/ConnectionsRouteScreen.tsx`
- `apps/mobile/src/features/connection/LinkedEnvironmentsSection.tsx`
- `apps/mobile/src/features/connection/LocalEnvironmentList.tsx`
- `apps/mobile/src/features/connection/PullRequestRoutingSettings.tsx`
- `apps/mobile/src/features/home/thread-swipe-actions.tsx`
- `apps/mobile/src/features/settings/EnvironmentHeader.tsx`
- `apps/mobile/src/features/settings/EnvironmentIconPicker.tsx`
- `apps/mobile/src/features/settings/EnvironmentIdentitySection.tsx`
- `apps/mobile/src/features/settings/EnvironmentListRows.tsx`
- `apps/mobile/src/features/settings/EnvironmentRoutesSection.tsx`
- `apps/mobile/src/features/settings/OutdatedServerUpdateSection.tsx`
- `apps/mobile/src/features/settings/ProviderModelList.tsx`
- `apps/mobile/src/features/settings/SettingsConnectionRouteScreen.tsx`
- `apps/mobile/src/features/settings/SettingsEnvironmentDetailRouteScreen.tsx`
- `apps/mobile/src/features/settings/SettingsEnvironmentSubpages.tsx`
- `apps/mobile/src/features/settings/SettingsEnvironmentsRouteScreen.tsx`
- `apps/mobile/src/features/settings/SettingsProviderAccountsRouteScreen.tsx`
- `apps/mobile/src/features/settings/UpdateAllServersSection.tsx`
- `apps/mobile/src/features/settings/access/SessionPermissions.tsx`
- `apps/mobile/src/features/settings/components/SettingsScreen.tsx`
- `apps/mobile/src/features/settings/environment-maintenance.ts`
- `apps/mobile/src/features/settings/environmentActions.ts`
- `apps/mobile/src/features/settings/useEnvironmentUpdate.ts`
- `apps/mobile/src/features/showcase/showcaseEnvironmentRows.ts`
- `apps/mobile/src/lib/clock.ts`
- `apps/mobile/src/lib/materialYouTheme.android.ts`
- `apps/mobile/src/lib/mobileThemeVariables.ts`
- `apps/mobile/src/state/use-remote-environment-registry.ts`
- `docs/user/providers-opencode.md`
- `docs/user/remote-access.md`
- `docs/user/t3-connect-troubleshooting.md`
- `docs/user/updating.md`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/cloudEnvironmentPresentation.ts`
- `packages/client-runtime/src/connection/onboarding.ts`
- `packages/client-runtime/src/connection/presentation.ts`
- `packages/client-runtime/src/connection/routes.test.ts`
- `packages/client-runtime/src/connection/routes.ts`
- `packages/client-runtime/src/environmentEditing.ts`
- `packages/client-runtime/src/environmentPage.test.ts`
- `packages/client-runtime/src/environmentPage.ts`
- `packages/client-runtime/src/linkRequest.ts`
- `packages/client-runtime/src/pullRequestRoutingOptions.ts`
- `packages/client-runtime/src/refreshProviders.ts`
- `packages/client-runtime/src/updateServers.ts`
- `packages/shared/src/cliRelease.ts`
- `packages/shared/src/mobileTheme.ts`
- `patches/nitro-ui-renderer@0.6.1.patch`
- `pnpm-lock.yaml`
- `apps/mobile/src/i18n/translations/*.json (11 catalogs)`
- `apps/web/src/i18n/translations/*.json (11 catalogs)`

</details>

#### [56a41b0c](https://github.com/pingdotgg/t3code/commit/56a41b0c684666bea71871280f7a6df339824406) ([#68620](https://github.com/pingdotgg/t3code/pull/68620)) — feat(mobile): shared threads move to Sharing & access

- **Omitted:** Shared threads moving to Sharing & access on mobile.
- **Retained:** the fork's existing Environments pages and its own Link, Renew and Forget controls with source, permission and relationship rechecks (#466).
- **Revisit:** Port the whole chain together, starting at 1c1779d8, onto the fork's guarded forget outcomes. Test both mobile clients on Android and iOS: link, renew, forget, partial cleanup, and switching machines during a pending action.

<details><summary>18 affected paths</summary>

- `apps/mobile-nitro/src/features/settings/AccessScreen.tsx`
- `apps/mobile-nitro/src/features/settings/EnvironmentScreen.tsx`
- `apps/mobile-nitro/src/features/settings/SettingsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/SharedThreadsSection.tsx`
- `apps/mobile-nitro/src/features/thread/ThreadGuestShareBar.tsx`
- `apps/mobile/src/features/settings/SettingsEnvironmentDetailRouteScreen.tsx`
- `apps/mobile/src/features/settings/SharedThreadsSection.tsx`
- `apps/mobile/src/features/settings/access/SettingsAccessRouteScreen.tsx`
- `apps/mobile/src/features/settings/settings-search.ts`
- `apps/mobile/src/features/threads/ThreadGuestShareBar.tsx`
- `apps/server/src/orchestration-v2/GuestShare.test.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/web/src/components/settings/SharedThreadsSettings.tsx`
- `docs/user/guest-links.md`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/sharedThreads.ts`
- `packages/contracts/src/guestShare.ts`
- `apps/mobile/src/i18n/translations/*.json (11 catalogs)`

</details>

#### [45146fa3](https://github.com/pingdotgg/t3code/commit/45146fa362b1adc0f8a6d8a5eaf50389c031a488) ([#64404](https://github.com/pingdotgg/t3code/pull/64404)) — feat(mobile): choose how diffs look, whether they ignore whitespace and start collapsed

- **Omitted:** Mobile settings for diff colours, whitespace and starting collapsed.
- **Retained:** existing mobile diff behaviour and refresh ownership (see range 1, 0d4448fe).
- **Revisit:** Port after the held PR diff refresh is settled; test whitespace toggling, collapsed files and unsent comments on both mobile clients.

<details><summary>61 affected paths</summary>

- `apps/mobile-nitro/Modules/T3ReviewDiff/android/src/main/java/com/margelo/nitro/app/t3reviewdiff/T3ReviewDiffView.kt`
- `apps/mobile-nitro/src/features/pull-requests/PullRequestDiffScreen.tsx`
- `apps/mobile-nitro/src/features/pull-requests/PullRequestFilesScreen.tsx`
- `apps/mobile-nitro/src/features/pull-requests/PullRequestListRow.tsx`
- `apps/mobile-nitro/src/features/pull-requests/PullRequestUI.tsx`
- `apps/mobile-nitro/src/features/pull-requests/guide/PullRequestGuide.tsx`
- `apps/mobile-nitro/src/features/pull-requests/pullRequestDiff.ts`
- `apps/mobile-nitro/src/features/review/ChangedFilesInspectorPane.tsx`
- `apps/mobile-nitro/src/features/review/ReviewCommentScreen.tsx`
- `apps/mobile-nitro/src/features/review/ReviewDiffView.tsx`
- `apps/mobile-nitro/src/features/review/ThreadReviewScreen.tsx`
- `apps/mobile-nitro/src/features/review/pullRequestDiffPages.ts`
- `apps/mobile-nitro/src/features/review/reviewModel.ts`
- `apps/mobile-nitro/src/features/review/useDiffColors.ts`
- `apps/mobile-nitro/src/features/settings/DiffsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/SettingsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/SettingsTab.tsx`
- `apps/mobile-nitro/src/features/settings/controls.tsx`
- `apps/mobile-nitro/src/features/thread/git/GitCommitScreen.tsx`
- `apps/mobile-nitro/src/navigation/appLinks.ts`
- `apps/mobile-nitro/src/routes.ts`
- `apps/mobile-nitro/src/state/preferences.logic.test.ts`
- `apps/mobile-nitro/src/state/preferences.logic.ts`
- `apps/mobile/modules/t3-review-diff/android/src/main/java/expo/modules/t3reviewdiff/T3ReviewDiffView.kt`
- `apps/mobile/src/Stack.tsx`
- `apps/mobile/src/features/diffs/nativeReviewDiffSurface.test.tsx`
- `apps/mobile/src/features/diffs/useDiffColorOverrides.ts`
- `apps/mobile/src/features/pull-requests/PullRequestPresentation.tsx`
- `apps/mobile/src/features/pull-requests/PullRequestRouteScreen.tsx`
- `apps/mobile/src/features/pull-requests/pullRequestDiffPages.ts`
- `apps/mobile/src/features/pull-requests/usePullRequestDiff.test.tsx`
- `apps/mobile/src/features/pull-requests/usePullRequestDiff.ts`
- `apps/mobile/src/features/review/ReviewCommentCard.tsx`
- `apps/mobile/src/features/review/ReviewCommentComposerSheet.tsx`
- `apps/mobile/src/features/review/ReviewSheet.tsx`
- `apps/mobile/src/features/review/reviewDiffRendering.tsx`
- `apps/mobile/src/features/review/reviewFileVisibility.test.tsx`
- `apps/mobile/src/features/review/reviewFileVisibility.ts`
- `apps/mobile/src/features/review/reviewModel.ts`
- `apps/mobile/src/features/review/useNativeReviewDiffBridge.ts`
- `apps/mobile/src/features/review/useReviewDiffData.ts`
- `apps/mobile/src/features/review/useReviewSections.ts`
- `apps/mobile/src/features/settings/SettingsDiffsRouteScreen.tsx`
- `apps/mobile/src/features/settings/SettingsRouteScreen.tsx`
- `apps/mobile/src/features/settings/components/settings-page-targets.ts`
- `apps/mobile/src/features/settings/settings-search.ts`
- `apps/mobile/src/features/threads/git/GitCommitSheet.test.tsx`
- `apps/mobile/src/features/threads/git/GitCommitSheet.tsx`
- `apps/mobile/src/persistence/mobile-preferences.ts`
- `apps/mobile/src/state/diff-preferences.ts`
- `apps/mobile/src/state/review.ts`
- `apps/mobile/src/state/reviewTurnDiffs.ts`
- `apps/web/src/lib/diffFileContents.ts`
- `apps/web/src/lib/diffRendering.ts`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/diffColors.ts`
- `packages/client-runtime/src/whitespaceChanges.test.ts`
- `packages/client-runtime/src/whitespaceChanges.ts`
- `packages/contracts/src/settings.ts`
- `pnpm-lock.yaml`
- `apps/mobile/src/i18n/translations/*.json (11 catalogs)`

</details>

#### [e0c18a1e](https://github.com/pingdotgg/t3code/commit/e0c18a1e58d4f614b2b733b8a4d19d847f679cc6) ([#68493](https://github.com/pingdotgg/t3code/pull/68493)) — fix(mobile-nitro): respect server hidden thread tag settings

- **Omitted:** Nitro respecting hidden thread tags set on the server.
- **Retained:** existing tag display.
- **Revisit:** Needs the held outbox and thread-state base; test with tags hidden and offline sends.

<details><summary>11 affected paths</summary>

- `apps/mobile-nitro/src/features/intents/intentsRuntime.ts`
- `apps/mobile-nitro/src/features/issues/IssueScreen.tsx`
- `apps/mobile-nitro/src/features/settings/ArchiveScreen.tsx`
- `apps/mobile-nitro/src/features/settings/ScheduledTaskPickers.tsx`
- `apps/mobile-nitro/src/features/thread/ComposerCommandMenu.tsx`
- `apps/mobile-nitro/src/state/threadOutbox.ts`
- `apps/mobile-nitro/src/state/threads.ts`
- `apps/mobile/src/state/pending-thread-creation.ts`
- `apps/mobile/src/state/use-pending-new-tasks.ts`
- `packages/client-runtime/src/state/threadTagFilter.test.ts`
- `packages/client-runtime/src/state/threadTagFilter.ts`

</details>

#### [d16198f5](https://github.com/pingdotgg/t3code/commit/d16198f5c8596a7c0a21aef3d9ff51611d139435) ([#68581](https://github.com/pingdotgg/t3code/pull/68581)) — fix(client-runtime): format model mentions as plain text in unsent draft previews

- **Omitted:** Model-mention link rules with direction marks and brackets.
- **Retained:** the fork's simpler mention matching.
- **Revisit:** Port the three commits together with their parser base; test brackets, quotes and right-to-left text.

Affected paths:

- `packages/client-runtime/src/composerEditor/inlineContextReferences.ts`
- `packages/client-runtime/src/composerModelMentions.ts`

#### [5d106f09](https://github.com/pingdotgg/t3code/commit/5d106f09354ac4a18718e0fa239bd218853a1135) ([#68893](https://github.com/pingdotgg/t3code/pull/68893)) — fix(web): list refreshes no longer mark pending pull request checks as passed

- **Omitted:** Marking required checks that have not reported as pending in list refreshes.
- **Retained:** existing check status.
- **Revisit:** Needs held placeholder checks; test required, optional and missing checks.

Affected paths:

- `apps/server/src/mcp/toolkits/pullRequests/tools.ts`
- `apps/web/src/state/pullRequests.test.ts`
- `apps/web/src/state/pullRequests.ts`
- `packages/contracts/src/pullRequest.ts`
- `packages/source-control-github/src/server/GitHubPullRequestApi.test.ts`
- `packages/source-control-github/src/server/gitHubPullRequestJson.ts`

#### [39389cd7](https://github.com/pingdotgg/t3code/commit/39389cd76bb256c9b6afdad162f37a2bec2299fa) ([#68909](https://github.com/pingdotgg/t3code/pull/68909)) — perf(release): a stuck upload holds up a release for 45 seconds, not 3 minutes

- **Omitted:** Shorter upload timeouts in the release script.
- **Retained:** the fork's five-minute limit.
- **Revisit:** Release change: decide separately.

Affected paths:

- `.github/scripts/publish-release.cjs`

#### [e723f0c9](https://github.com/pingdotgg/t3code/commit/e723f0c93d8ebff1a44b585a20177a91e6b7ba93) ([#68911](https://github.com/pingdotgg/t3code/pull/68911)) — perf(release): a stuck Nitro Android build no longer holds up a nightly

- **Omitted:** Nitro Android build no longer holding up a nightly.
- **Retained:** the fork's release workflows.
- **Revisit:** Release change: decide separately.

Affected paths:

- `.github/workflows/release.yml`

#### [b96074c8](https://github.com/pingdotgg/t3code/commit/b96074c89e41727589b293d8a6638c654b91b7f0) ([#68538](https://github.com/pingdotgg/t3code/pull/68538)) — fix(client-runtime): recognize model mentions preceded by bidi direction marks

- **Omitted:** Model-mention link rules with direction marks and brackets.
- **Retained:** the fork's simpler mention matching.
- **Revisit:** Port the three commits together with their parser base; test brackets, quotes and right-to-left text.

Affected paths:

- `packages/client-runtime/src/composerModelMentions.test.ts`
- `packages/client-runtime/src/composerModelMentions.ts`

#### [86e4c5f6](https://github.com/pingdotgg/t3code/commit/86e4c5f6a88b113121f12a2a35e231469b624774) ([#68916](https://github.com/pingdotgg/t3code/pull/68916)) — fix(server): moved threads remember which prompts were automated

- **Omitted:** Remembering automated prompts in moved threads.
- **Retained:** the fork's bounded handoff history.
- **Revisit:** Needs imported message context, held earlier; test old and new peers.

Affected paths:

- `apps/server/src/orchestration-v2/importedHistory.ts`
- `apps/server/src/peer/handoff/ThreadHandoff.test.ts`
- `apps/server/src/peer/handoff/ThreadHandoff.ts`
- `packages/client-runtime/src/userMessage.ts`
- `packages/contracts/src/orchestratorMcp.ts`

#### [0977bafd](https://github.com/pingdotgg/t3code/commit/0977bafdd01f507a06f7035eebf6cccaf664bda6) ([#68696](https://github.com/pingdotgg/t3code/pull/68696)) — fix(server): Revert files too keeps files the turn stopped ignoring

- **Omitted:** Keeping files the turn stopped ignoring when "Revert files too" is used, and removing files the turn added under its own new ignore rules. It extends ignored-file tracking the fork holds. **Known file loss:** a file that was ignored when the checkpoint was taken is not in that checkpoint. If the turn then changes the ignore rule and stages the file, the restore deletes it, because it is in the index and not in the target. A successful rewind also removes its temporary snapshot, so the file cannot be recovered from T3 Code. A turn that adds an untracked nested `.gitignore` which stops ignoring a file causes the same loss: the clean step removes both. The fork had this gap before this merge.
- **Retained:** the fork's checkpoint restore, without protection when a file's ignore status changes.
- **Revisit:** **First priority of the excluded fixes.** Port with the ignored-file base. Test staged and unstaged files under root, nested and self-ignoring rules in a real repository.

Affected paths:

- `apps/server/src/vcs/GitVcsDriver.test.ts`
- `apps/server/src/vcs/GitVcsDriver.ts`

#### [d162d2b4](https://github.com/pingdotgg/t3code/commit/d162d2b47b5fcc405cb5aea78ade8af5dca27faf) ([#67352](https://github.com/pingdotgg/t3code/pull/67352)) — fix(connect): LAN and Tailscale connections survive a T3 Connect outage

- **Omitted:** Host-issued session renewal for up to a day during a T3 Connect outage. Without it, a device signed in through T3 Connect loses LAN and Tailscale access too when its session expires during an outage.
- **Retained:** sessions renew only through the relay, so unlinking takes effect when the current session ends.
- **Revisit:** **Widens who may issue sessions: needs its own security review.** Test unlink, sign-out and revocation during an outage.

<details><summary>29 affected paths</summary>

- `apps/mobile/src/connection/platform.ts`
- `apps/mobile/src/features/cloud/cloudAccountService.ts`
- `apps/server/src/auth/ConnectRenewal.ts`
- `apps/server/src/auth/EnvironmentAuth.ts`
- `apps/server/src/auth/SessionStore.ts`
- `apps/server/src/auth/http.ts`
- `apps/server/src/cloud/AccountSignIn.test.ts`
- `apps/server/src/cloud/AccountSignIn.ts`
- `apps/server/src/cloud/ConnectRenewal.test.ts`
- `apps/server/src/cloud/ConnectRenewal.ts`
- `apps/server/src/cloud/publicConfig.ts`
- `apps/server/src/environment/ServerEnvironment.ts`
- `apps/server/src/server.ts`
- `apps/web/src/cloud/managedAuth.tsx`
- `apps/web/src/connection/platform.ts`
- `docs/internals/04_environment-auth.md`
- `docs/internals/06_t3-connect.md`
- `docs/user/remote-access.md`
- `packages/client-runtime/src/authorization/remote.ts`
- `packages/client-runtime/src/authorization/service.ts`
- `packages/client-runtime/src/platform/capabilities.ts`
- `packages/client-runtime/src/relay/managedRelay.ts`
- `packages/client-runtime/src/relay/managedRelayState.ts`
- `packages/client-runtime/stories/Authorization.story.ts`
- `packages/client-runtime/testkit/FakePlatform.ts`
- `packages/client-runtime/testkit/FakeRelay.ts`
- `packages/client-runtime/testkit/story/Auth.ts`
- `packages/contracts/src/auth.ts`
- `packages/contracts/src/environment.ts`

</details>

#### [1017fcf7](https://github.com/pingdotgg/t3code/commit/1017fcf747f99ef8a5840b992bf2e4a7181bd5ce) ([#68713](https://github.com/pingdotgg/t3code/pull/68713)) — fix(mobile-nitro): expiring toast timers no longer dismiss newer toasts

- **Omitted:** One remaining line of the toast timer fix; the behaviour shipped in #469.
- **Retained:** the fork's #469 version.
- **Revisit:** None needed unless toast timing changes.

Affected paths:

- `apps/mobile-nitro/src/features/files/FilePreviews.tsx`
- `apps/mobile-nitro/src/features/keyboard/HardwareKeyboardCommandProvider.tsx`
- `apps/mobile-nitro/src/features/newChat/useDraftGitMenu.ts`
- `apps/mobile-nitro/src/features/thread/git/threadGit.ts`
- `apps/mobile-nitro/src/ui/uikit.ts`

#### [af9d744d](https://github.com/pingdotgg/t3code/commit/af9d744d9f92d8fe1bc53dbed0abda99f250ee71) ([#69000](https://github.com/pingdotgg/t3code/pull/69000)) — feat(settings): clean up Labs and hide the sketchy stuff behind a search phrase

- **Omitted:** Labs cleanup and the hidden-settings search phrase.
- **Retained:** the fork's Labs and server settings, where fork switches stay visible.
- **Revisit:** Map every fork Labs switch to its new place; test settings search on web and both mobile clients.

<details><summary>46 affected paths</summary>

- `apps/mobile-nitro/src/features/home/ThreadGroupEditSheet.tsx`
- `apps/mobile-nitro/src/features/home/ThreadListParts.tsx`
- `apps/mobile-nitro/src/features/home/ThreadListRow.tsx`
- `apps/mobile-nitro/src/features/settings/LabsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/PreferencePages.tsx`
- `apps/mobile-nitro/src/features/settings/ServerSettingsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/SettingsScreen.tsx`
- `apps/mobile-nitro/src/state/preferences.logic.test.ts`
- `apps/mobile-nitro/src/state/preferences.logic.ts`
- `apps/mobile/src/features/layout/workspace/WorkspaceToolbar.tsx`
- `apps/mobile/src/features/settings/SettingsProjectGroupingRouteScreen.tsx`
- `apps/mobile/src/features/settings/SettingsRouteScreen.tsx`
- `apps/mobile/src/features/settings/SettingsServerControlsRouteScreen.tsx`
- `apps/mobile/src/features/settings/ThreadSettingsSections.tsx`
- `apps/mobile/src/features/settings/settings-search.test.ts`
- `apps/mobile/src/features/settings/settings-search.ts`
- `apps/mobile/src/features/settings/useHiddenSettings.ts`
- `apps/mobile/src/features/threads/ThreadGroupEditSheet.tsx`
- `apps/mobile/src/features/threads/thread-list-items.tsx`
- `apps/mobile/src/persistence/mobile-preferences.ts`
- `apps/web/src/components/Sidebar.tsx`
- `apps/web/src/components/settings/BoringSidebarSettings.tsx`
- `apps/web/src/components/settings/LabsSettingsPanel.tsx`
- `apps/web/src/components/settings/SettingsPanels.tsx`
- `apps/web/src/components/settings/SettingsSidebarNav.tsx`
- `apps/web/src/components/settings/WorktreesSettings.tsx`
- `apps/web/src/components/settings/settingsSearch.test.ts`
- `apps/web/src/components/settings/settingsSearch.ts`
- `apps/web/src/components/settings/useAvailableSettingsSearchItems.ts`
- `apps/web/src/components/sidebar/SidebarThreadGroup.tsx`
- `apps/web/src/components/sidebar/SidebarThreadRow.tsx`
- `apps/web/src/projectIconColors.ts`
- `docs/user/project-settings.md`
- `docs/user/subagents.md`
- `docs/user/thread-sidebar.md`
- `docs/user/workflows.md`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/hiddenSettings.ts`
- `packages/client-runtime/src/state/threadGroups.ts`
- `packages/client-runtime/src/state/threadListLayout.ts`
- `packages/contracts/src/settings.ts`
- `scripts/scenarios/labs-boring-sidebar-read-only-in-project.e2e.ts`
- `scripts/scenarios/labs-device-setting-read-only-in-project.e2e.ts`
- `scripts/scenarios/scratch-folder-follows-language.e2e.ts`
- `apps/mobile/src/i18n/translations/*.json (11 catalogs)`
- `apps/web/src/i18n/translations/*.json (11 catalogs)`

</details>

#### [cb4b6dac](https://github.com/pingdotgg/t3code/commit/cb4b6dac9ed88ee41a0961c14fe320c6ae280b3a) ([#68880](https://github.com/pingdotgg/t3code/pull/68880)) — perf(server): Antigravity threads share one process

- **Omitted:** One shared process for all Antigravity threads.
- **Retained:** one process per thread, which keeps the fork's per-session quota account and permission mode separate.
- **Revisit:** Prove that accounts, permission modes, quota stops and cancellation stay separate between threads in one process.

<details><summary>14 affected paths</summary>

- `apps/server/src/orchestration-v2/Adapters/AntigravityAdapter.ts`
- `apps/server/src/provider/Drivers/AntigravityDriver.ts`
- `apps/server/src/provider/acp/AntigravityAcpSupport.ts`
- `apps/server/src/provider/acp/AntigravityConfig.ts`
- `apps/server/src/provider/acp/AntigravitySessionShell.test.ts`
- `apps/server/src/provider/acp/AntigravitySessionShell.ts`
- `apps/server/src/provider/antigravityAuthSupport.test.ts`
- `apps/server/src/provider/antigravityAuthSupport.ts`
- `docs/internals/03_providers.md`
- `docs/user/providers-antigravity.md`
- `packages/provider-acp/package.json`
- `packages/provider-acp/src/server/AcpSessionRuntime.ts`
- `packages/provider-acp/src/server/SharedAcpProcess.test.ts`
- `packages/provider-acp/src/server/SharedAcpProcess.ts`

</details>

#### [900169be](https://github.com/pingdotgg/t3code/commit/900169becf37532b79da3374864299842c44c681) ([#68534](https://github.com/pingdotgg/t3code/pull/68534)) — chore(mobile): use the signed react-native-screens archive

- **Omitted:** Signed `react-native-screens` 5.0.0-t3.65 archive.
- **Retained:** the fork's pinned 5.0.0-t3.64 archive and lockfile.
- **Revisit:** Update the native dependency separately with a full Android and iOS build.

Affected paths:

- `apps/mobile/deps/react-native-screens-5.0.0-t3.65-8df57d4b.tgz`
- `apps/mobile/deps/react-native-screens-5.0.0-t3.65.tgz`
- `apps/mobile/package.json`
- `pnpm-lock.yaml`

#### [b181d6b7](https://github.com/pingdotgg/t3code/commit/b181d6b728aa693c097e8ddcbd7f8c045b82b1ec) ([#68704](https://github.com/pingdotgg/t3code/pull/68704)) — perf(ci): check Ghostty web and Android binaries in parallel

- **Omitted:** Parallel Ghostty binary checks.
- **Retained:** the fork's CI, which does not run this job.
- **Revisit:** CI change: decide separately.

Affected paths:

- `.github/scripts/ghostty-binaries.sh`
- `.github/workflows/ci.yml`
- `apps/mobile/modules/t3-terminal/scripts/build-libghostty-android.sh`

#### [fae8c11c](https://github.com/pingdotgg/t3code/commit/fae8c11c750af4f55fb9ac06e13e780183649ca8) ([#69058](https://github.com/pingdotgg/t3code/pull/69058)) — fix(server): commands cut off by a failed database write no longer show as waiting

- **Omitted:** Ending commands cut off by a failed database write.
- **Retained:** existing failed-run write.
- **Revisit:** Needs the held step-reading base; test a failed write with an open command.

Affected paths:

- `apps/server/src/orchestration-v2/RunExecutionService.ts`
- `apps/server/stories/RunExecution.story.ts`

#### [8f714555](https://github.com/pingdotgg/t3code/commit/8f714555bf4cf20d628dbea4ccff170c76387c99) ([#68952](https://github.com/pingdotgg/t3code/pull/68952)) — fix(server): show where MCP thread reads and sends fail in analytics

- **Omitted:** Failure reasons in product analytics.
- **Retained:** fork analytics stay permanently off.
- **Revisit:** None: revisit only if the fork's telemetry policy changes.

<details><summary>9 affected paths</summary>

- `apps/server/src/mcp/McpHttpServer.ts`
- `apps/server/src/mcp/McpToolAccess.ts`
- `apps/server/src/mcp/OrchestratorMcpService.ts`
- `apps/server/src/mcp/ToolFailures.ts`
- `apps/server/src/mcp/threadAccess.ts`
- `apps/server/src/orchestration-v2/ThreadManagementService.ts`
- `apps/server/src/peer/PeerMcpClient.ts`
- `apps/server/src/peer/RemoteDelegation.ts`
- `docs/internals/08_product-analytics.md`

</details>

#### [a596b565](https://github.com/pingdotgg/t3code/commit/a596b56570e0f3e20309cae13c1c1e750b4f5575) ([#68960](https://github.com/pingdotgg/t3code/pull/68960)) — fix(server): show why HTML previews fail in analytics

- **Omitted:** Failure reasons in product analytics.
- **Retained:** fork analytics stay permanently off.
- **Revisit:** None: revisit only if the fork's telemetry policy changes.

<details><summary>7 affected paths</summary>

- `apps/server/src/htmlRender/HtmlRender.ts`
- `apps/server/src/htmlRender/headlessChrome.ts`
- `apps/server/src/mcp/McpToolAccess.ts`
- `apps/server/src/mcp/ToolFailures.ts`
- `apps/server/src/mcp/toolkits/core.test.ts`
- `apps/server/src/mcp/toolkits/html/handlers.ts`
- `docs/internals/08_product-analytics.md`

</details>

#### [86c12bc5](https://github.com/pingdotgg/t3code/commit/86c12bc54eb5e5fcfaa09df8486dd1ea7dbeb11b) ([#68865](https://github.com/pingdotgg/t3code/pull/68865)) — fix(server): expose webhook placeholders in schedule_task

- **Omitted:** Webhook placeholders in the `schedule_task` description.
- **Retained:** the fork's own tool description.
- **Revisit:** Run the scheduling evals, then add the placeholders to the fork text.

Affected paths:

- `apps/server/src/mcp/toolkits/orchestrator/tools.ts`
- `evals/mcp-tool-use/cases/pull-requests.ndjson`

#### [9a78e11f](https://github.com/pingdotgg/t3code/commit/9a78e11fcbefaceeb625df48d8ad8087a80e5e01) ([#52647](https://github.com/pingdotgg/t3code/pull/52647)) — fix(server): t3_background_wait no longer refuses a task the stream hasn't delivered yet

- **Omitted:** `t3_background_wait` accepting a task the Claude stream has not delivered yet.
- **Retained:** the fork's wait under one lock.
- **Revisit:** Port with the held non-blocking wait base; test a busy session, unknown IDs and cancellation.

Affected paths:

- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`
- `apps/server/src/orchestration-v2/ThreadManagementService.ts`
- `packages/provider-core/src/server/ProviderAdapter.ts`

#### [7a63833d](https://github.com/pingdotgg/t3code/commit/7a63833db3a5bdd8e530250a17ab8e8bbb015ae0) ([#68894](https://github.com/pingdotgg/t3code/pull/68894)) — fix(shared): search two-part and v-prefixed package versions

- **Omitted:** Searching two-part and v-prefixed package versions typed in the address bar.
- **Retained:** existing address parsing.
- **Revisit:** Needs the held package-version rule; test user names and IPv4 short forms.

Affected paths:

- `packages/shared/src/preview.test.ts`
- `packages/shared/src/preview.ts`

#### [a3193c22](https://github.com/pingdotgg/t3code/commit/a3193c222bb06c16b31d473c4989f790ea1144a5) ([#68877](https://github.com/pingdotgg/t3code/pull/68877)) — fix(mobile): Linked environments no longer crashes on a machine with thousands of links

- **Omitted:** Crash fix for machines with thousands of links. It edits screens from the held redesign.
- **Retained:** the fork's own linked-environment list, **not tested with thousands of links**.
- **Revisit:** Test the fork's list with several thousand links; port the bounded rendering if it is slow or crashes.

<details><summary>9 affected paths</summary>

- `apps/mobile-nitro/src/features/settings/EnvironmentScreen.tsx`
- `apps/mobile-nitro/src/features/settings/LinkedEnvironmentsScreen.tsx`
- `apps/mobile/src/components/ui/ScreenScrollView.tsx`
- `apps/mobile/src/features/connection/LinkedEnvironmentsList.tsx`
- `apps/mobile/src/features/connection/LinkedEnvironmentsSection.tsx`
- `apps/mobile/src/features/settings/SettingsEnvironmentDetailRouteScreen.tsx`
- `apps/mobile/src/features/settings/SettingsEnvironmentSubpages.tsx`
- `apps/web/src/components/settings/LinkedEnvironmentsSettings.tsx`
- `apps/mobile/src/i18n/translations/*.json (11 catalogs)`

</details>

#### [d97297c5](https://github.com/pingdotgg/t3code/commit/d97297c5f1462e4ce1be7f712ca7baa82f67a0d3) ([#64385](https://github.com/pingdotgg/t3code/pull/64385)) — feat(mobile): add, edit and remove custom themes

- **Omitted:** Adding, editing and removing custom themes on mobile. Its Nitro editor needs `useGuardedDraft`, which the fork removed.
- **Retained:** existing built-in themes.
- **Revisit:** Restore or replace the draft guard first; test cancel, delete of the active theme and restart on both clients.

<details><summary>49 affected paths</summary>

- `apps/mobile-nitro/src/features/settings/AppearanceScreen.tsx`
- `apps/mobile-nitro/src/features/settings/CustomThemes.tsx`
- `apps/mobile-nitro/src/features/settings/SettingsTab.tsx`
- `apps/mobile-nitro/src/features/settings/ThemeEditorScreen.tsx`
- `apps/mobile-nitro/src/features/settings/ThemePreviewPane.tsx`
- `apps/mobile-nitro/src/features/settings/useGuardedDraft.ts`
- `apps/mobile-nitro/src/features/terminal/ThreadTerminalScreen.tsx`
- `apps/mobile-nitro/src/features/terminal/terminalTheme.ts`
- `apps/mobile-nitro/src/features/thread/htmlRenderTheme.ts`
- `apps/mobile-nitro/src/navigation/appLinks.ts`
- `apps/mobile-nitro/src/navigation/routePresentations.ts`
- `apps/mobile-nitro/src/routes.ts`
- `apps/mobile-nitro/src/state/composerAttachments.ts`
- `apps/mobile-nitro/src/state/preferences.logic.test.ts`
- `apps/mobile-nitro/src/state/preferences.logic.ts`
- `apps/mobile-nitro/src/ui/theme.ts`
- `apps/mobile-nitro/src/widgets/WidgetSyncCoordinator.tsx`
- `apps/mobile/src/components/ComposerContextSheet.tsx`
- `apps/mobile/src/components/ui/SheetFormScrollView.tsx`
- `apps/mobile/src/features/settings/appearance/AppearancePreferencesProvider.tsx`
- `apps/mobile/src/features/settings/appearance/components/AppearancePreviews.tsx`
- `apps/mobile/src/features/settings/appearance/components/CustomThemes.tsx`
- `apps/mobile/src/features/settings/appearance/components/ThemePreviewPane.tsx`
- `apps/mobile/src/features/settings/appearance/pickThemeFile.ts`
- `apps/mobile/src/features/settings/appearance/sections/ThemeAppearanceSection.tsx`
- `apps/mobile/src/features/terminal/NativeTerminalSurface.tsx`
- `apps/mobile/src/features/terminal/ThreadTerminalRouteScreen.tsx`
- `apps/mobile/src/features/terminal/terminalTheme.ts`
- `apps/mobile/src/features/threads/HtmlRenderWebView.tsx`
- `apps/mobile/src/features/threads/McpAppWebView.tsx`
- `apps/mobile/src/lib/htmlRenderTheme.ts`
- `apps/mobile/src/lib/mobileThemeRuntime.ts`
- `apps/mobile/src/lib/mobileThemeVariables.ts`
- `apps/mobile/src/persistence/mobile-preferences.ts`
- `apps/web/src/components/settings/ThemeEditorPanel.tsx`
- `apps/web/src/components/settings/ThemeImportDialog.tsx`
- `apps/web/src/themePalette.ts`
- `docs/user/appearance.md`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/themeEditor.test.ts`
- `packages/client-runtime/src/themeEditor.ts`
- `packages/shared/package.json`
- `packages/shared/src/mobileTheme.ts`
- `packages/shared/src/openVsxThemes.ts`
- `packages/shared/src/schemaJson.ts`
- `packages/shared/src/vscodeThemeImport.ts`
- `pnpm-lock.yaml`
- `apps/mobile/src/i18n/translations/*.json (11 catalogs)`
- `apps/web/src/i18n/translations/*.json (11 catalogs)`

</details>

#### [9384ab0a](https://github.com/pingdotgg/t3code/commit/9384ab0a2108875db4043c17c9e9ed849fda1535) ([#68965](https://github.com/pingdotgg/t3code/pull/68965)) — fix(antigravity): record turnTokenUsage when turns settle without wire usage

- **Omitted:** Turn token usage for Antigravity turns that settle without wire usage.
- **Retained:** the fork's Antigravity usage reader and quota identity.
- **Revisit:** Port onto the fork reader; test double counting and account changes.

<details><summary>7 affected paths</summary>

- `apps/server/src/orchestration-v2/Adapters/AcpRegistryAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/AntigravityAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/AntigravityAdapter.ts`
- `apps/server/src/provider/Drivers/antigravityUsageReader.ts`
- `apps/server/src/provider/acp/AntigravityTurnOutcome.test.ts`
- `apps/server/src/provider/acp/AntigravityTurnOutcome.ts`
- `packages/provider-acp/src/server/adapter.ts`

</details>

#### [7e679696](https://github.com/pingdotgg/t3code/commit/7e679696f406d1bde936d23f55361fe27d2dbfae) ([#69001](https://github.com/pingdotgg/t3code/pull/69001)) — fix(web): [Bug Hunter] keep checkmarks with their tasks when pasting above a checklist item

- **Omitted:** Keeping checkmarks with their tasks when pasting above a checklist. The fork removed `listPaste.ts`.
- **Retained:** the fork's list pasting.
- **Revisit:** Check whether the bug occurs in the fork's implementation.

Affected paths:

- `apps/web/src/components/ComposerPromptEditorTiptap.input.browser.test.tsx`
- `packages/client-runtime/src/composerEditor/listPaste.ts`

#### [8e9257c5](https://github.com/pingdotgg/t3code/commit/8e9257c5566bc82d03681c7ffc900c220d2d284e) ([#69025](https://github.com/pingdotgg/t3code/pull/69025)) — fix(web): ignore repeated Escape and Space and Shift-modified keys in Wrapped

- **Omitted:** Ignoring repeated and Shift-modified keys in Wrapped.
- **Retained:** the fork's Wrapped key handling for pop-outs.
- **Revisit:** Port both screens and rebuild the generated mobile bundle in the same change.

Affected paths:

- `apps/mobile/src/features/wrapped/wrappedWebBundle.generated.json`
- `apps/web/src/components/wrapped/WrappedPage.tsx`
- `apps/web/src/components/wrapped/WrappedStory.tsx`

#### [b5cff56b](https://github.com/pingdotgg/t3code/commit/b5cff56b142c293773c1f131d432457871703b21) ([#69231](https://github.com/pingdotgg/t3code/pull/69231)) — fix(server): interrupted edits and sends no longer leave attachment copies behind

- **Omitted:** Removing attachment copies left by interrupted edits and sends.
- **Retained:** existing intake; copies can be left on disk.
- **Revisit:** Port with the held claim-cleanup base; test cancel, retry and a failed read that must keep files.

Affected paths:

- `apps/server/src/orchestration-v2/ThreadMessageIntake.test.ts`
- `apps/server/src/orchestration-v2/ThreadMessageIntake.ts`

#### [8083cb16](https://github.com/pingdotgg/t3code/commit/8083cb16814ee2ec8a68a47ce427a0aec2dca225) ([#63094](https://github.com/pingdotgg/t3code/pull/63094)) — perf(mobile): direct connections open in one round trip less

- **Omitted:** One round trip less for direct mobile connections, by sending DPoP credentials in WebSocket headers.
- **Retained:** the ticket exchange, the fork's built-in tailnet and its iOS socket session.
- **Revisit:** **Authentication change: needs its own security review.** Test token rejection, revocation and proxies.

<details><summary>35 affected paths</summary>

- `apps/mobile-nitro/Modules/T3Platform/android/src/main/java/com/margelo/nitro/app/t3platform/HybridT3WebSocket.kt`
- `apps/mobile-nitro/src/connection/platform.ts`
- `apps/mobile/modules/t3-web-socket/android/build.gradle`
- `apps/mobile/modules/t3-web-socket/android/src/main/java/expo/modules/t3websocket/T3WebSocketModule.kt`
- `apps/mobile/modules/t3-web-socket/expo-module.config.json`
- `apps/mobile/modules/t3-web-socket/ios/T3WebSocketModule.swift`
- `apps/mobile/src/connection/platform.ts`
- `apps/mobile/src/connection/runtime.ts`
- `apps/mobile/src/native/nativeWebSocket.ios.ts`
- `apps/mobile/src/native/nativeWebSocket.ts`
- `apps/mobile/src/persistence/mobile-storage.ts`
- `apps/server/src/auth/EnvironmentAuth.test.ts`
- `apps/web/test/fakeEnvironment.ts`
- `docs/internals/04_environment-auth.md`
- `packages/client-runtime/src/authorization/remote.test.ts`
- `packages/client-runtime/src/authorization/remote.ts`
- `packages/client-runtime/src/authorization/service.ts`
- `packages/client-runtime/src/cloudLink.test.ts`
- `packages/client-runtime/src/connection/driver.ts`
- `packages/client-runtime/src/connection/layer.ts`
- `packages/client-runtime/src/connection/resolver.ts`
- `packages/client-runtime/src/connection/supervisor.test.ts`
- `packages/client-runtime/src/connection/supervisor.ts`
- `packages/client-runtime/src/operations/commands.performance.test.ts`
- `packages/client-runtime/src/operations/commands.test.ts`
- `packages/client-runtime/src/rpc/client.test.ts`
- `packages/client-runtime/src/rpc/session.ts`
- `packages/client-runtime/src/state/threadStream.test.ts`
- `packages/client-runtime/src/state/threads-sync.test.ts`
- `packages/client-runtime/stories/Authorization.story.ts`
- `packages/client-runtime/stories/ConnectionLifecycle.story.ts`
- `packages/client-runtime/testkit/FakeHost.ts`
- `packages/client-runtime/testkit/FakeRelay.ts`
- `packages/client-runtime/testkit/story/Auth.ts`
- `packages/client-runtime/testkit/story/Connection.ts`

</details>

#### [8df1df79](https://github.com/pingdotgg/t3code/commit/8df1df799730c0696582f3c154779917d290523b) ([#69027](https://github.com/pingdotgg/t3code/pull/69027)) — chore(settings): shorten Labs and moved Labs setting descriptions to one line

- **Omitted:** Shorter Labs descriptions, written on top of af9d744d.
- **Retained:** existing descriptions.
- **Revisit:** Port with af9d744d.

<details><summary>11 affected paths</summary>

- `apps/mobile-nitro/src/features/settings/LabsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/PreferencePages.tsx`
- `apps/mobile-nitro/src/features/settings/ServerSettingsScreen.tsx`
- `apps/mobile/src/features/settings/SettingsServerControlsRouteScreen.tsx`
- `apps/mobile/src/features/settings/ThreadSettingsSections.tsx`
- `apps/web/src/components/settings/BoringSidebarSettings.tsx`
- `apps/web/src/components/settings/LabsSettingsPanel.tsx`
- `apps/web/src/components/settings/WorktreesSettings.tsx`
- `packages/client-runtime/src/contractLabels.ts`
- `apps/mobile/src/i18n/translations/*.json (11 catalogs)`
- `apps/web/src/i18n/translations/*.json (11 catalogs)`

</details>

#### [82a6f1a8](https://github.com/pingdotgg/t3code/commit/82a6f1a8565903620f09209bb54958925b275f15) ([#69213](https://github.com/pingdotgg/t3code/pull/69213)) — feat(mobile-nitro): show saved Codex templates as cards with a Use template button

- **Omitted:** Codex template cards on Nitro. It edits `AssistantMarkdown`, which the fork does not have.
- **Retained:** existing Markdown rendering with fork table citations.
- **Revisit:** Port with table citations and quotes intact; test on a device.

<details><summary>11 affected paths</summary>

- `apps/mobile-nitro/src/features/forge/ForgeMarkdown.tsx`
- `apps/mobile-nitro/src/features/markdown/Markdown.tsx`
- `apps/mobile-nitro/src/features/markdown/markdownDocument.test.ts`
- `apps/mobile-nitro/src/features/markdown/markdownDocument.ts`
- `apps/mobile-nitro/src/features/thread/ArtifactTemplateCard.tsx`
- `apps/mobile-nitro/src/features/thread/AssistantMarkdown.tsx`
- `apps/mobile-nitro/src/features/thread/Composer.tsx`
- `apps/mobile-nitro/src/features/thread/MessageMarkdown.tsx`
- `apps/mobile-nitro/src/features/thread/ThreadScreen.tsx`
- `apps/mobile-nitro/src/features/thread/Timeline.tsx`
- `apps/mobile/src/i18n/translations/*.json (11 catalogs)`

</details>

#### [9e6242ad](https://github.com/pingdotgg/t3code/commit/9e6242adaf528d6f25160e7d0423eead67eba01b) ([#69110](https://github.com/pingdotgg/t3code/pull/69110)) — fix(server): a usage-limit resume survives a temporary failure

- **Omitted:** Usage-limit resumes surviving a temporary failure.
- **Retained:** the fork's quota stop and early resume.
- **Revisit:** Port onto the fork's quota states; test temporary and lasting refusals, account changes and one-time sending.

Affected paths:

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`

#### [ccdcd1b2](https://github.com/pingdotgg/t3code/commit/ccdcd1b266929b7e496c04d682275c64fd987cd4) ([#69217](https://github.com/pingdotgg/t3code/pull/69217)) — fix(mobile-nitro): preferences and unsent attachments survive the OS clearing the cache

- **Omitted:** Moving Nitro preferences, unsent attachments, composer drafts and the outbox out of the OS-clearable cache. **Known loss:** drafts and queued messages, including their text, are stored through the cache API. If the OS clears the cache before a queued chat reaches the server, the whole unsent chat is lost. The fork had this gap before this merge.
- **Retained:** existing cache storage for preferences, attachments, drafts and the outbox.
- **Revisit:** Port the native storage interface together with migration of existing drafts, queued messages, attachments and preferences; test upgrade, cache clearing and offline sending on Android and iOS.

<details><summary>14 affected paths</summary>

- `apps/mobile-nitro/Modules/T3Platform/android/src/main/java/com/margelo/nitro/app/t3platform/HybridT3Platform.kt`
- `apps/mobile-nitro/Modules/T3Platform/ios/HybridT3Platform.swift`
- `apps/mobile-nitro/Modules/T3Platform/src/T3Platform.nitro.ts`
- `apps/mobile-nitro/Modules/T3UIKit/android/src/main/java/com/margelo/nitro/app/t3uikit/AndroidUIKitHelpers.kt`
- `apps/mobile-nitro/Modules/T3UIKit/ios/CacheFilePreview.swift`
- `apps/mobile-nitro/README.md`
- `apps/mobile-nitro/android/app/src/main/res/xml/file_paths.xml`
- `apps/mobile-nitro/src/index.tsx`
- `apps/mobile-nitro/src/state/attachmentCache.ts`
- `apps/mobile-nitro/src/state/composerDrafts.test.ts`
- `apps/mobile-nitro/src/state/composerDrafts.ts`
- `apps/mobile-nitro/src/state/preferences.ts`
- `apps/mobile-nitro/src/state/preferencesFile.ts`
- `apps/mobile-nitro/src/state/threadOutbox.ts`

</details>

#### [755f43b4](https://github.com/pingdotgg/t3code/commit/755f43b4eb4f2869cb4356c16ea61ec9bf186b1e) ([#69221](https://github.com/pingdotgg/t3code/pull/69221)) — fix(server): a follow-up keeps its lost background work when the agent process dies

- **Omitted:** OpenCode follow-ups keeping lost background work when the process dies.
- **Retained:** existing recovery.
- **Revisit:** Needs held OpenCode recovery code; test restart with two runs.

Affected paths:

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `apps/server/src/orchestration-v2/ProviderSessionManager.ts`
- `apps/server/stories/DelegatedTasks.story.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [d52c8815](https://github.com/pingdotgg/t3code/commit/d52c88153803efa3a29513e4e71a91bec1044374) ([#68997](https://github.com/pingdotgg/t3code/pull/68997)) — fix(server): stop stale worktree setup failures from holding the queue

- **Omitted:** Old failed worktree setups no longer holding the queue.
- **Retained:** the fork's queue and usage-limit checks before a manual start.
- **Revisit:** Port `worktreeSetupBlocksQueue` without dropping the quota and disabled-provider checks.

Affected paths:

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`

#### [7920c826](https://github.com/pingdotgg/t3code/commit/7920c826ef5f683ea46aedf3f9df51e3c643d0ff) ([#69057](https://github.com/pingdotgg/t3code/pull/69057)) — fix(server): pull requests created with gh's full path link to the thread

- **Omitted:** Linking pull requests created with the full path of `gh`.
- **Retained:** the fork's command matcher.
- **Revisit:** Needs the held `$(...)` matcher; test for exponential backtracking.

Affected paths:

- `apps/server/src/orchestration-v2/PullRequestSyncReactor.test.ts`
- `apps/server/src/orchestration-v2/PullRequestSyncReactor.ts`

#### [6e1094d3](https://github.com/pingdotgg/t3code/commit/6e1094d3bb5434c065587048aad79cb91b643826) ([#60572](https://github.com/pingdotgg/t3code/pull/60572)) — perf(desktop): replace macOS SnapShot osascript poller with native CGEventTap helper

- **Omitted:** Native macOS helper for SnapShot shortcuts.
- **Retained:** the existing poller.
- **Revisit:** **Adds a native binary to the signed app.** Add it to the fork's signing and notarization steps first; test permissions on a signed build.

<details><summary>12 affected paths</summary>

- `.github/scripts/ci-changes.cjs`
- `apps/desktop/scripts/build-mac-modifier-pair.ts`
- `apps/desktop/scripts/dev-electron.mjs`
- `apps/desktop/scripts/mac-modifier-pair-native.test.mjs`
- `apps/desktop/scripts/start-electron.mjs`
- `apps/desktop/src/snapShot/DesktopSnapShot.test.ts`
- `apps/desktop/src/snapShot/DesktopSnapShot.ts`
- `apps/desktop/src/snapShot/MacModifierPairShortcutProcess.ts`
- `apps/desktop/vite.config.ts`
- `native/mac-modifier-pair/main.c`
- `native/mac-modifier-pair/test.c`
- `scripts/build-desktop-artifact.ts`

</details>

#### [415952d4](https://github.com/pingdotgg/t3code/commit/415952d4c81f38e86c9a0f6b2009849650607d04) ([#69287](https://github.com/pingdotgg/t3code/pull/69287)) — fix(mobile-nitro): threads lay out again when the Android text size changes

- **Omitted:** Relayout after an Android text size change. It changes the `nitro-ui-renderer` patch.
- **Retained:** the fork's current patch and lockfile hash.
- **Revisit:** Port with the other held renderer patch changes; run the Nitro Android build and change text size on a device.

Affected paths:

- `apps/mobile-nitro/Modules/T3Markdown/android/src/main/java/com/margelo/nitro/app/t3markdown/HybridT3MarkdownView.kt`
- `patches/nitro-ui-renderer@0.6.1.patch`
- `pnpm-lock.yaml`

#### [8b2b297b](https://github.com/pingdotgg/t3code/commit/8b2b297b6c07d2daefc2ce91ea06dfa5206469e4) ([#68835](https://github.com/pingdotgg/t3code/pull/68835)) — fix(mobile): keep the composer height steady when typing over a suggestion

- **Omitted:** Steady composer height when typing over a suggestion.
- **Retained:** existing composer locking and draft handling.
- **Revisit:** Port onto the fork's `onChangeText`; test on a small phone.

<details><summary>9 affected paths</summary>

- `apps/mobile-nitro/Modules/T3UIKit/android/src/main/java/com/margelo/nitro/app/t3uikit/HybridComposerEditorView.kt`
- `apps/mobile-nitro/src/features/thread/Composer.tsx`
- `apps/mobile/src/components/ComposerSurface.tsx`
- `apps/mobile/src/features/threads/ThreadComposer.tsx`
- `apps/mobile/src/features/threads/ThreadDetailScreen.tsx`
- `apps/mobile/src/state/use-thread-composer-state.ts`
- `apps/web/src/components/ComposerPromptEditorTiptap.tsx`
- `apps/web/src/components/chat/ChatComposer.tsx`
- `apps/web/src/components/chat/usePromptSuggestion.ts`

</details>

#### [658700c7](https://github.com/pingdotgg/t3code/commit/658700c727a2b2bab61374103587ea41caa7b5c7) ([#69083](https://github.com/pingdotgg/t3code/pull/69083)) — fix(server): include wake hint for running remote tasks

- **Omitted:** Wake hint for running remote tasks. Its test needs fixtures the fork holds.
- **Retained:** existing `task_status` text.
- **Revisit:** Port with a test for linked environments.

Affected paths:

- `apps/server/src/mcp/OrchestratorMcpService.test.ts`
- `apps/server/src/mcp/OrchestratorMcpService.ts`

#### [fbde1992](https://github.com/pingdotgg/t3code/commit/fbde19922a9ba38b6778c049840cf885fe0bce80) ([#69313](https://github.com/pingdotgg/t3code/pull/69313)) — fix(mobile-nitro): pull to refresh in Files spins until the list has reloaded

- **Omitted:** Refresh spinner in Nitro Files. It uses `usePullRefresh`, excluded in range 1 (0d4448fe).
- **Retained:** existing refresh.
- **Revisit:** Port with 0d4448fe.

Affected paths:

- `apps/mobile-nitro/src/features/files/FilesScreen.tsx`

#### [cc9ce1ba](https://github.com/pingdotgg/t3code/commit/cc9ce1bad4540955c568856beeda30a61439d392) ([#69331](https://github.com/pingdotgg/t3code/pull/69331)) — fix(client-runtime): a thread that moved twice is listed once with the machine in between off

- **Omitted:** One list entry for a thread that moved twice.
- **Retained:** existing moved-thread rules.
- **Revisit:** Needs the held thread-shell base; test three machines with the middle one off.

Affected paths:

- `packages/client-runtime/src/state/threadShell.test.ts`
- `packages/client-runtime/src/state/threadShell.ts`

#### [d0a4e79d](https://github.com/pingdotgg/t3code/commit/d0a4e79d23a3ca8540f65a3933701257baa30d41) ([#69087](https://github.com/pingdotgg/t3code/pull/69087)) — fix(mobile,mobile-nitro): highlight Settings sidebar for nested routes

- **Omitted:** Shared settings-row highlighting for nested routes.
- **Retained:** the fork's own `selectedSettingsRowId` route list.
- **Revisit:** Port with the redesign, keeping the fork's routes; test split view.

Affected paths:

- `apps/mobile-nitro/src/features/settings/SettingsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/selectedSettingsRow.ts`
- `apps/mobile-nitro/src/ui/Grouped.tsx`
- `apps/mobile-nitro/src/ui/Pressable.tsx`
- `apps/mobile/src/features/settings/components/SettingsRow.tsx`
- `apps/mobile/src/features/settings/settings-navigation.ts`

#### [a563f8cb](https://github.com/pingdotgg/t3code/commit/a563f8cb230fb4824dc40b52dfa0ef3de5f23d12) ([#69144](https://github.com/pingdotgg/t3code/pull/69144)) — fix(shared): match encoded slashes in native Git remote paths

- **Omitted:** Matching `%2F` in native Git remote paths.
- **Retained:** the fork's strict parser (#462), whose tests require `%2F` to stay literal.
- **Revisit:** Decide which form identifies a repository, then change parser, clone and tests together.

<details><summary>11 affected paths</summary>

- `packages/client-runtime/src/sourceControlClients.ts`
- `packages/shared/src/cloneUrl.ts`
- `packages/shared/src/git.test.ts`
- `packages/shared/src/git.ts`
- `packages/source-control-azure-devops/src/server/AzureDevOpsCli.ts`
- `packages/source-control-bitbucket-data-center/src/server/BitbucketDataCenterApi.ts`
- `packages/source-control-bitbucket/src/server/BitbucketApi.ts`
- `packages/source-control-core/src/server/SourceControlProvider.test.ts`
- `packages/source-control-core/src/server/SourceControlProvider.ts`
- `packages/source-control-forgejo/src/server/ForgejoCli.ts`
- `packages/source-control-gitcafe/src/server/gitCafeHosts.ts`

</details>

#### [5cae0583](https://github.com/pingdotgg/t3code/commit/5cae0583856058b89bbc3bc74d252c7e81a1f4b3) ([#69150](https://github.com/pingdotgg/t3code/pull/69150)) — fix(mobile): stop model mention links at closing brackets

- **Omitted:** Model-mention link rules with direction marks and brackets.
- **Retained:** the fork's simpler mention matching.
- **Revisit:** Port the three commits together with their parser base; test brackets, quotes and right-to-left text.

Affected paths:

- `packages/client-runtime/src/composerModelMentions.test.ts`
- `packages/client-runtime/src/composerModelMentions.ts`

#### [299d8276](https://github.com/pingdotgg/t3code/commit/299d8276c8410bfc9c561def4fdf329ff5b8ff4c) ([#69177](https://github.com/pingdotgg/t3code/pull/69177)) — fix(mobile): keep environment names from splitting emoji

- **Omitted:** Emoji-safe environment names in headers and the rename dialog of the held redesign.
- **Retained:** existing name rendering.
- **Revisit:** Port with the redesign; test family and flag emoji.

Affected paths:

- `apps/mobile-nitro/src/features/settings/EnvironmentHeader.tsx`
- `apps/mobile/src/features/settings/EnvironmentHeader.tsx`
- `apps/web/src/components/settings/RenameEnvironmentDialog.tsx`
- `packages/client-runtime/src/environmentIdentity.test.ts`
- `packages/client-runtime/src/environmentIdentity.ts`
- `packages/shared/src/String.ts`

#### [d47ddecd](https://github.com/pingdotgg/t3code/commit/d47ddecd843bea215af1c1d540dc9c0464c559fd) ([#69393](https://github.com/pingdotgg/t3code/pull/69393)) — docs: trim internal guides and consolidate mobile review rules

- **Omitted:** Trimmed internal guides.
- **Retained:** the fork's guides, which describe held and fork behaviour.
- **Revisit:** Rewrite with the fork text; no behaviour involved.

<details><summary>24 affected paths</summary>

- `.coderabbit.config.ts`
- `AGENTS.md`
- `README.md`
- `apps/mobile/README.md`
- `docs/README.md`
- `docs/internals/00_glossary.md`
- `docs/internals/01_architecture.md`
- `docs/internals/03_providers.md`
- `docs/internals/04_environment-auth.md`
- `docs/internals/05_remote.md`
- `docs/internals/06_t3-connect.md`
- `docs/internals/07_server-updates.md`
- `docs/internals/08_product-analytics.md`
- `docs/internals/09_connection-runtime.md`
- `docs/internals/11_mobile-layout.md`
- `docs/internals/12_mobile-navigation.md`
- `docs/internals/13_mobile-development.md`
- `docs/internals/14_i18n.md`
- `docs/internals/16_performance-regressions.md`
- `docs/internals/17_scripts.md`
- `docs/internals/images/mobile-layers.png`
- `docs/internals/images/mobile-workspace-split.png`
- `docs/operations/01_devcontainer.md`
- `docs/operations/04_observability.md`

</details>

#### [7cf36fb1](https://github.com/pingdotgg/t3code/commit/7cf36fb1260d3c68bbbd89eb9d8fdeeb2d6c6891) ([#69380](https://github.com/pingdotgg/t3code/pull/69380)) — docs: shorten the user guide and consolidate overlapping pages

- **Omitted:** Shortened and merged user guides.
- **Retained:** the fork's guides, including pages upstream deleted that hold fork instructions.
- **Revisit:** Move fork instructions first; no behaviour involved.

<details><summary>52 affected paths</summary>

- `README.md`
- `docs/README.md`
- `docs/user/README.md`
- `docs/user/activity-log.md`
- `docs/user/appearance.md`
- `docs/user/background-service.md`
- `docs/user/browser-import.md`
- `docs/user/browser.md`
- `docs/user/composer.md`
- `docs/user/cursor.md`
- `docs/user/custom-frontends.md`
- `docs/user/default-browser.md`
- `docs/user/diagnostics.md`
- `docs/user/diffs.md`
- `docs/user/faq.md`
- `docs/user/guest-links.md`
- `docs/user/install.md`
- `docs/user/keybindings.md`
- `docs/user/keyboard-focus.md`
- `docs/user/mobile-notifications.md`
- `docs/user/open-source-licenses.md`
- `docs/user/outside-agents.md`
- `docs/user/permission-modes.md`
- `docs/user/portable-handoffs.md`
- `docs/user/project-settings.md`
- `docs/user/providers-acp.md`
- `docs/user/providers-antigravity.md`
- `docs/user/providers-claude.md`
- `docs/user/providers-codex.md`
- `docs/user/providers-copilot.md`
- `docs/user/providers-grok.md`
- `docs/user/providers-opencode.md`
- `docs/user/providers-pi.md`
- `docs/user/question-attachments.md`
- `docs/user/remote-access.md`
- `docs/user/secrets-1password-connect.md`
- `docs/user/secrets-1password-service-account.md`
- `docs/user/secrets.md`
- `docs/user/source-control.md`
- `docs/user/subagents.md`
- `docs/user/t3-connect-troubleshooting.md`
- `docs/user/telemetry.md`
- `docs/user/text-generation.md`
- `docs/user/thread-migration.md`
- `docs/user/thread-sidebar.md`
- `docs/user/tools.md`
- `docs/user/triage.md`
- `docs/user/updating.md`
- `docs/user/usage.md`
- `docs/user/voice-input.md`
- `docs/user/welcome-page.md`
- `docs/user/workflows.md`

</details>

#### [3605c54a](https://github.com/pingdotgg/t3code/commit/3605c54aba26f121dfc5863b352675b1770b4d24) ([#69203](https://github.com/pingdotgg/t3code/pull/69203)) — fix(opencode): keep recovered background commands on their original run

- **Omitted:** OpenCode recovered commands staying on their original run.
- **Retained:** existing recovery.
- **Revisit:** Port after 755f43b4.

Affected paths:

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [2cc6823d](https://github.com/pingdotgg/t3code/commit/2cc6823dbc0ed54dc85d467a1e456e24517fda64) ([#69196](https://github.com/pingdotgg/t3code/pull/69196)) — fix(desktop): make macOS Paste as Text work in focused previews

- **Omitted:** macOS Paste as Text in focused previews. **Delivered separately by [#479](https://github.com/e-kotov/t3code/pull/479)**.
- **Retained:** main's current behaviour until #479 merges.
- **Revisit:** When #479 merges, keep its version and its tests.

Affected paths:

- `apps/desktop/src/electron/ElectronMenu.ts`
- `apps/desktop/src/preview/Manager.test.ts`
- `apps/desktop/src/preview/Manager.ts`

#### [37fa649a](https://github.com/pingdotgg/t3code/commit/37fa649a4332d91a379a3fe9ad9f8edc3600a360) ([#69204](https://github.com/pingdotgg/t3code/pull/69204)) — fix(web): settings and thread search no longer zoom the page on iPhone

- **Omitted:** No page zoom on iPhone from settings and thread search. **Delivered separately by [#479](https://github.com/e-kotov/t3code/pull/479)**.
- **Retained:** main's current behaviour until #479 merges.
- **Revisit:** When #479 merges, keep its version and its tests.

Affected paths:

- `apps/web/src/components/ui/sidebar.tsx`

#### [cb9a276e](https://github.com/pingdotgg/t3code/commit/cb9a276ef796b8dc84fcefe37787b9b338c706fb) ([#69234](https://github.com/pingdotgg/t3code/pull/69234)) — fix(web): keep sidebar search focused when Escape repeats

- **Omitted:** Sidebar search keeping focus when Escape repeats. **Delivered separately by [#479](https://github.com/e-kotov/t3code/pull/479)**.
- **Retained:** main's current behaviour until #479 merges.
- **Revisit:** When #479 merges, keep its version and its tests.

Affected paths:

- `apps/web/src/components/Sidebar.tsx`
- `apps/web/src/components/sidebar/SidebarThreadHeader.tsx`

#### [6cb74ac9](https://github.com/pingdotgg/t3code/commit/6cb74ac95b9c29376ae74e82d936e865f3854882) ([#69439](https://github.com/pingdotgg/t3code/pull/69439)) — fix(web): narrow provider settings show a scrollbar for providers past the edge

- **Omitted:** Scrollbar for narrow provider settings, through a shared scroll-area default.
- **Retained:** existing scroll areas (withheld in #479).
- **Revisit:** Check every scroll area on web and desktop.

Affected paths:

- `apps/web/src/components/settings/ProviderSettingsPanel.tsx`
- `apps/web/src/components/ui/scroll-area.tsx`

### Integrated with an adaptation

- [18c77a9d](https://github.com/pingdotgg/t3code/commit/18c77a9dd15674b9812f2726a845a836eb825e2b) ([#68596](https://github.com/pingdotgg/t3code/pull/68596)) — fix(forgejo): [Bug Hunter] clone the repository from pasted search results: added to the fork's stricter page list.
- [60c5cdd4](https://github.com/pingdotgg/t3code/commit/60c5cdd4010c1a1eb3feaed8f24d4d9ab9482f22) ([#68871](https://github.com/pingdotgg/t3code/pull/68871)) — fix(test): running one package's tests directly no longer skips the shared setup: `infra/status/vite.config.ts` stays deleted, as in the fork.
- [b0533a5f](https://github.com/pingdotgg/t3code/commit/b0533a5f3a9265c27f187b03d0ace4e8faebc3b2) ([#68900](https://github.com/pingdotgg/t3code/pull/68900)) — docs: simplify AGENTS.md and link the client parity guide: plus the fork section.
- [6253b6a6](https://github.com/pingdotgg/t3code/commit/6253b6a679585c9931a616c56bdec67407a66060) ([#68683](https://github.com/pingdotgg/t3code/pull/68683)) — fix(mcp): tell agents outside T3 how to get a job’s result: kept beside the fork's launch completion notice.
- [1ca4b4f7](https://github.com/pingdotgg/t3code/commit/1ca4b4f7cb64a1711394fa56cbcb3c76325ea323) ([#68710](https://github.com/pingdotgg/t3code/pull/68710)) — fix(github): [Bug Hunter] clone the repository from pasted check run and pull request stack links: added to the fork's stricter page list.
- [892d4ae7](https://github.com/pingdotgg/t3code/commit/892d4ae7662460bcd1477fea8b35994b44fa885f) ([#68930](https://github.com/pingdotgg/t3code/pull/68930)) — fix(server): a dev server no longer keeps every session in a thread alive: kept beside the fork's quota routes, cache and attachment readers.
- [2cfe2d84](https://github.com/pingdotgg/t3code/commit/2cfe2d84f9dcedc4d9180573e839d46e9b988eeb) ([#68731](https://github.com/pingdotgg/t3code/pull/68731)) — fix(forgejo): [Bug Hunter] clone the repository when a user pastes its commit graph URL: added to the fork's stricter page list.
- [ba8da9ca](https://github.com/pingdotgg/t3code/commit/ba8da9ca05b4ffb0642ca83de83030b87a717f03) ([#68705](https://github.com/pingdotgg/t3code/pull/68705)) — fix(mobile-nitro): picking a base branch in New Chat clears the pull request checkout: also keeps the fork's reference worktree in the draft.
- [3dd4e409](https://github.com/pingdotgg/t3code/commit/3dd4e40911398886d7893213c51bb1fd80d5ef4e) ([#67339](https://github.com/pingdotgg/t3code/pull/67339)) — fix(server): keep PRs linked when agents leave a thread open: context budget recomputed for the fork text.
- [ca66edeb](https://github.com/pingdotgg/t3code/commit/ca66edeb4b077b3ac9bee5c4ae75bab50231c6b1) ([#69023](https://github.com/pingdotgg/t3code/pull/69023)) — fix(opencode): tool calls stay in their thread when a model repeats call IDs: fork test updated to the new call ID.
- [c95e5695](https://github.com/pingdotgg/t3code/commit/c95e56959a2ffdb4aca4db96b6a0b989f0a65ef0) ([#65994](https://github.com/pingdotgg/t3code/pull/65994)) — fix(mobile): saving a video on Android no longer fails when you leave the app: manifest keeps the fork's services; **the edits to `.github/scripts/ci-changes.cjs` and `.github/workflows/mobile-nitro-cd.yml` are excluded**. Nitro now compiles `apps/mobile/modules/t3-native-controls/android/src/main/java/com/t3tools/media/` through a link, but the path filter in `fork-nitro-android.yml` does not list that folder. Until it does, start that workflow by hand for a change that only touches those files.
- [813231d3](https://github.com/pingdotgg/t3code/commit/813231d37cb55ad472d171206eaa201f175b9973) ([#65974](https://github.com/pingdotgg/t3code/pull/65974)) — feat(mobile): Cmd+Option+O opens Arrange threads: kept beside the fork's shared-draft chooser.
- [edfaf010](https://github.com/pingdotgg/t3code/commit/edfaf0103da478655746a6cfa63ad30ebb79c785) ([#45121](https://github.com/pingdotgg/t3code/pull/45121)) — feat(mobile): stop a thread dev server from the terminal menu: added to the fork's header menu composer.
- [f3f063cd](https://github.com/pingdotgg/t3code/commit/f3f063cdea7ae45593c291f5f6dc792457c19ec6) ([#69071](https://github.com/pingdotgg/t3code/pull/69071)) — fix(server): a restart note names the interrupted command, not stopped work: new test kept; an older held test stays out.
- [ddf2c512](https://github.com/pingdotgg/t3code/commit/ddf2c5122fb7b20db1b64570010676e9a8400787) ([#68850](https://github.com/pingdotgg/t3code/pull/68850)) — fix(bitbucket): [Bug Hunter] pasted Pipelines addon links clone the repository: added to the fork's Cloud page list.
- [cebe49c4](https://github.com/pingdotgg/t3code/commit/cebe49c4bba90b681e05272bccf97d6b05dadcf9) ([#68843](https://github.com/pingdotgg/t3code/pull/68843)) — fix(web): EPUB previews keep thin lines thin in Qt charts: code only; the fork's preview test file is unchanged.
- [2093c114](https://github.com/pingdotgg/t3code/commit/2093c11489739e0be73e97dfe2adf0ce3514dfff) ([#69137](https://github.com/pingdotgg/t3code/pull/69137)) — fix(mcp): tell agents that t3_thread_launch needs freshly uploaded attachments: context budget recomputed; one eval case the fork does not carry stays out.
- [579f5e59](https://github.com/pingdotgg/t3code/commit/579f5e595fc0b243929e1e7f3b9c57fa1d5b68ee) ([#68919](https://github.com/pingdotgg/t3code/pull/68919)) — fix(contracts): keep file-type images out of the inline quota: keeps the fork's Pi attachment reader.
- [a17b73df](https://github.com/pingdotgg/t3code/commit/a17b73df26691c279d45472b1f97d238e1b130b7) ([#69268](https://github.com/pingdotgg/t3code/pull/69268)) — fix(clients): selecting a thread no longer wraps its title onto a second line: keeps the fork's cache status.
- [75f15a8e](https://github.com/pingdotgg/t3code/commit/75f15a8efc1ef204adab4b4001344f9cfa7da417) ([#69312](https://github.com/pingdotgg/t3code/pull/69312)) — fix(mobile-nitro): searching settings for clone cache finds Worktrees: without a held keyword.
- [f31d7e3f](https://github.com/pingdotgg/t3code/commit/f31d7e3fe4eb1cab3aec14471d2086ac64698400) ([#69316](https://github.com/pingdotgg/t3code/pull/69316)) — docs: streamline contributor guides and correct verification commands: plus the fork section.
- [7955b345](https://github.com/pingdotgg/t3code/commit/7955b345816a4649cde2340c3500fab9080bdf3e) ([#64984](https://github.com/pingdotgg/t3code/pull/64984)) — perf(server): turns starting together share one check for agent servers: unchanged once 892d4ae7 is present.
- [b0681368](https://github.com/pingdotgg/t3code/commit/b068136810c61c5f62b8d91d1fbe9a5b8d76e850) ([#69038](https://github.com/pingdotgg/t3code/pull/69038)) — fix(mobile): iOS Issues filters stay visible after the list refreshes: without the held returning-app state.
- [1b49281b](https://github.com/pingdotgg/t3code/commit/1b49281bfcd0758f5cd6d9bf81af77818f51ed70) ([#69176](https://github.com/pingdotgg/t3code/pull/69176)) — fix(client-runtime): close completed subscription spans cleanly instead of failing with Cause/Done: without the held restart trigger.
- [53072ba5](https://github.com/pingdotgg/t3code/commit/53072ba5caa4bc6790d02789a43d9601a81a3164) ([#69267](https://github.com/pingdotgg/t3code/pull/69267)) — fix(web): hiding GitHub accounts also hides the "Authenticated as" account: keeps the fork's saved rule hosts.
- [cc6afecb](https://github.com/pingdotgg/t3code/commit/cc6afecba5de48972f6e7f42570a7387afea224f) ([#68814](https://github.com/pingdotgg/t3code/pull/68814)) — fix(chat): keep subagent completion notices and work with each reply: the fork's mobile citation lookup now finds folds with the timeline's own grouping.
- [1bf55570](https://github.com/pingdotgg/t3code/commit/1bf5557092cc9d6d5b3719b78a115b11f2e0d7d7) ([#64944](https://github.com/pingdotgg/t3code/pull/64944)) — fix(desktop): Windows thread notifications expire like other toasts and still open their thread: brings the side chat tracking it reads from [#67305](https://github.com/pingdotgg/t3code/pull/67305), which was in the history without its code.
- [15dfb9d2](https://github.com/pingdotgg/t3code/commit/15dfb9d27ca9d52fdb4353fa473b896ae754767a) ([#68947](https://github.com/pingdotgg/t3code/pull/68947)) — perf(web): refresh pending file comments without splitting the file on every edit: falls back to the file text when the editor has no document.
- [a048d2ee](https://github.com/pingdotgg/t3code/commit/a048d2ee8ac6b6a9ade6a7b1bd84d1357e6bea9b) ([#69021](https://github.com/pingdotgg/t3code/pull/69021)) — fix(server): a parent hears of a question its linked task left open: an unrecorded follow-up reports the same message without the excluded analytics stage.
- [107963d8](https://github.com/pingdotgg/t3code/commit/107963d815c76975b0ba31e9d41aa909984ba6a2) ([#69085](https://github.com/pingdotgg/t3code/pull/69085)) — fix(server): a failed rewind no longer overwrites edits made after an earlier failed one: restores all repositories in scope, as the fork did. **Stricter than upstream:** upstream decides by commit time whether a snapshot from an older server belongs to the request; the fork never puts such a snapshot back and keeps it until a later rewind is recorded. Snapshots a failed rewind left also stay after their thread is deleted, because they may be the only copy of someone's edits.
- [b35dd3ba](https://github.com/pingdotgg/t3code/commit/b35dd3bafdf6917868d540e9796d590a718f7832) ([#69130](https://github.com/pingdotgg/t3code/pull/69130)) — fix(web): EPUB previews show the labels in Mermaid flowcharts: the fork's older EPUB test now expects sanitized label HTML; its script, handler and URL checks are unchanged.
- [9c8aba7a](https://github.com/pingdotgg/t3code/commit/9c8aba7aeeb8cc76719a5568a23d958875d61180) ([#69244](https://github.com/pingdotgg/t3code/pull/69244)) — fix(web): timeline minimap previews show a known model mention as its slug: a mention inside curly quotes stays as written, because the fork lacks [#67521](https://github.com/pingdotgg/t3code/pull/67521).

### Already in the fork

These keep the reviewed fork version. The upstream text was not applied over it, so small differences from upstream remain possible.

- [6e03ccd4](https://github.com/pingdotgg/t3code/commit/6e03ccd45938211802222eaac60a485d0f59b28c) ([#68563](https://github.com/pingdotgg/t3code/pull/68563)) — fix(clients): show the message in workflow summaries that start with a GitHub alert
- [093a9553](https://github.com/pingdotgg/t3code/commit/093a9553267597fc8bf9b9ec6c5f5bae9d7d2a60) ([#68594](https://github.com/pingdotgg/t3code/pull/68594)) — perf(shared): skip counting code points when the text already fits
- [82fd7e20](https://github.com/pingdotgg/t3code/commit/82fd7e20437b2181a7c4568ecc290828013b9440) ([#68614](https://github.com/pingdotgg/t3code/pull/68614)) — fix(opencode): the context meter no longer drops to 0 after a step without a model request
- [4825cf10](https://github.com/pingdotgg/t3code/commit/4825cf1098d0f4ad6636a46593e0bd02b42f938e) ([#68627](https://github.com/pingdotgg/t3code/pull/68627)) — fix(web): keep no-break spaces in Mac Japanese and Chinese RTF previews
- [701caf39](https://github.com/pingdotgg/t3code/commit/701caf396373ef10766622b341e46ad947876321) ([#68671](https://github.com/pingdotgg/t3code/pull/68671)) — fix(server): [Bug Hunter] project tools report the default workspace saved in Settings
- [edd2e3ec](https://github.com/pingdotgg/t3code/commit/edd2e3ecd3f99f1f449fd58101f9fbbac9adaee6) ([#67306](https://github.com/pingdotgg/t3code/pull/67306)) — fix(web): running simulators and emulators show at the top of the device picker
- [01eea2b7](https://github.com/pingdotgg/t3code/commit/01eea2b731f5e781e672e6b110377458b3044faa) ([#68631](https://github.com/pingdotgg/t3code/pull/68631)) — fix(mobile-nitro): sort pinned environments first in Chats filter and host cycling
- [ffe0aede](https://github.com/pingdotgg/t3code/commit/ffe0aede9e037d6928acbbb5cd992f59ffc83c71) ([#68672](https://github.com/pingdotgg/t3code/pull/68672)) — fix(shared): count Flutter desktop plugin files as generated in diffs
- [999239f0](https://github.com/pingdotgg/t3code/commit/999239f072ede6e73a4356f57233285bdb13ce70) ([#68692](https://github.com/pingdotgg/t3code/pull/68692)) — fix(shared): keep .mdown and .mkd specs visible when hiding tests
- [bd965da9](https://github.com/pingdotgg/t3code/commit/bd965da95d6c52358b5b2788eb235004a365109b) ([#68943](https://github.com/pingdotgg/t3code/pull/68943)) — fix(shared): OpenCode threads on default reasoning show Default as selected
- [cc3d684a](https://github.com/pingdotgg/t3code/commit/cc3d684a3dafbce9436a686c459cf8149892c07c) ([#68709](https://github.com/pingdotgg/t3code/pull/68709)) — fix(server): usage loads when a Codex archive is zero-filled
- [d878581c](https://github.com/pingdotgg/t3code/commit/d878581c2ffc1eafa6bcdf312e3d54df3511e4fa) ([#68728](https://github.com/pingdotgg/t3code/pull/68728)) — fix(web): [Bug Hunter] Space scrolls expanded Agent tasks instead of editing the draft
- [a0ee862b](https://github.com/pingdotgg/t3code/commit/a0ee862b94106e43db284882be57d5fc925a8b4c) ([#69006](https://github.com/pingdotgg/t3code/pull/69006)) — fix(server): waiting for a queued message ends when it starts behind a newer one
- [5257ccfb](https://github.com/pingdotgg/t3code/commit/5257ccfb3185233c4436e3c9b91bb349aef44f68) ([#69015](https://github.com/pingdotgg/t3code/pull/69015)) — fix(codex): late command results no longer start runs on unloaded threads
- [d02aa59d](https://github.com/pingdotgg/t3code/commit/d02aa59dbcd337cd7ae4c41bddaccdc463f98545) ([#66605](https://github.com/pingdotgg/t3code/pull/66605)) — perf(mobile): reuse ASCII cell strings in Android terminal snapshots
- [05662460](https://github.com/pingdotgg/t3code/commit/05662460eb6f5d9de4d88b92725ed7a3b524fb91) ([#68768](https://github.com/pingdotgg/t3code/pull/68768)) — fix(web): preserve Markdown structure when copying selections in pop-out windows
- [a0f0224f](https://github.com/pingdotgg/t3code/commit/a0f0224f053bc1bab4e0479a58e897f01dbd134f) ([#68744](https://github.com/pingdotgg/t3code/pull/68744)) — fix(desktop): new thread pop-outs no longer open exactly on top of each other
- [18c66009](https://github.com/pingdotgg/t3code/commit/18c66009ff4114e79cf0769756ca3e9710f83d76) ([#68806](https://github.com/pingdotgg/t3code/pull/68806)) — fix(server): pull_request_read keeps the sections a bot's comment leaves open
- [7b6b0dac](https://github.com/pingdotgg/t3code/commit/7b6b0dac7514c83487d3242a50e40c59baf5918e) ([#68805](https://github.com/pingdotgg/t3code/pull/68805)) — fix(web): RTF previews of Doxygen manuals no longer start with "begin body"
- [bac7d9e4](https://github.com/pingdotgg/t3code/commit/bac7d9e40092b8f3c47c558d2b0288cfc9313038) ([#68753](https://github.com/pingdotgg/t3code/pull/68753)) — fix(mobile): disable Save for blank pull request comment edits
- [f74eb0ed](https://github.com/pingdotgg/t3code/commit/f74eb0ed85c4a757c6ae9d9d025d149fb86fc78e) ([#69076](https://github.com/pingdotgg/t3code/pull/69076)) — fix(orchestration): restart recovery no longer switches a thread back to an old provider
- [b95bc45d](https://github.com/pingdotgg/t3code/commit/b95bc45dd65726547ecbcd17350b8723741c7b80) ([#68818](https://github.com/pingdotgg/t3code/pull/68818)) — fix(server): don't wake the parent when it cancels a linked task
- [498863b9](https://github.com/pingdotgg/t3code/commit/498863b9783cb2963440d8b6d0cc7cfcfb8cc36c) ([#68811](https://github.com/pingdotgg/t3code/pull/68811)) — fix(web): the Applications key no longer opens a second menu over chat links
- [ff9976cb](https://github.com/pingdotgg/t3code/commit/ff9976cbc69c0bd70a5e16e670bbeeb0b091b092) ([#68837](https://github.com/pingdotgg/t3code/pull/68837)) — fix(web): RTF previews show small caps
- [7edd19e1](https://github.com/pingdotgg/t3code/commit/7edd19e11590ab2e4bb38017f7b1298b66d554e7) ([#68857](https://github.com/pingdotgg/t3code/pull/68857)) — fix(web): notebook previews show saved GeoJSON instead of the IPython object label
- [1d7d3ce6](https://github.com/pingdotgg/t3code/commit/1d7d3ce6089687a49e4540c6d824e71d0ded02e4) ([#68886](https://github.com/pingdotgg/t3code/pull/68886)) — fix(github): [Bug Hunter] keep dotted path aliases and scoped packages out of team links
- [525a74d7](https://github.com/pingdotgg/t3code/commit/525a74d75516dae8e5407cdf38722e4f0b092c13) ([#68896](https://github.com/pingdotgg/t3code/pull/68896)) — fix(server): new worktrees start when a submodule cannot be fetched
- [dfee0a52](https://github.com/pingdotgg/t3code/commit/dfee0a526e6ec37d74eaf7a15cd796ebd2fccbd1) ([#68922](https://github.com/pingdotgg/t3code/pull/68922)) — fix(web): ignore held or modified Escape and repeated Enter in citation comment editor
- [6134171f](https://github.com/pingdotgg/t3code/commit/6134171f05dc9ba82bcfd656e5834bb1750c1e7d) ([#68890](https://github.com/pingdotgg/t3code/pull/68890)) — fix(shared): show font and image icons for .ttf, .otf, .tif, and .tiff on mobile
- [994f2b76](https://github.com/pingdotgg/t3code/commit/994f2b76f9b4bed3a07c47e1f2907cfaf5a9d02c) ([#69127](https://github.com/pingdotgg/t3code/pull/69127)) — fix(cli): t3 project add explains a refused folder without a stack trace when no server runs
- [0122dac1](https://github.com/pingdotgg/t3code/commit/0122dac141a18618405cc7093d8946d56f508ed9) ([#68933](https://github.com/pingdotgg/t3code/pull/68933)) — fix(web): [Bug Hunter] settings search finds Battery saver in German, Japanese and Russian
- [3327719b](https://github.com/pingdotgg/t3code/commit/3327719b559088d6e32a67885061b12dbd0643d4) ([#68949](https://github.com/pingdotgg/t3code/pull/68949)) — perf(source-control): stop cached PR revisions from retaining large diff hunks
- [2da11872](https://github.com/pingdotgg/t3code/commit/2da118725e0b0ca6af22cf6e72bdae5cb51dc56d) ([#68969](https://github.com/pingdotgg/t3code/pull/68969)) — fix(shared): keep OpenAPI files visible when hiding tests
- [de6c5337](https://github.com/pingdotgg/t3code/commit/de6c5337cb3b059927c668342b93f446babe18a0) ([#68970](https://github.com/pingdotgg/t3code/pull/68970)) — fix(web): [Bug Hunter] hide Open in system browser until a Browser tab has a URL
- [991e4e39](https://github.com/pingdotgg/t3code/commit/991e4e39b9160ba496eb3a875cf90a253a03f08a) ([#68950](https://github.com/pingdotgg/t3code/pull/68950)) — fix(client-runtime): compare PR updatedAt timestamps numerically during list merge
- [b5699483](https://github.com/pingdotgg/t3code/commit/b56994838f170e28acae334ce1d3ce13928b96ca) ([#68953](https://github.com/pingdotgg/t3code/pull/68953)) — perf(acp): skip preview searches beyond the edit limit
- [8732f604](https://github.com/pingdotgg/t3code/commit/8732f604df03d7368e8f0da8f8dec4c613615328) ([#68958](https://github.com/pingdotgg/t3code/pull/68958)) — fix(workflows): a retired run past its timeout no longer stops every schedule
- [4359d503](https://github.com/pingdotgg/t3code/commit/4359d503b7d2b517417248547fcd587adf242e3d) ([#69014](https://github.com/pingdotgg/t3code/pull/69014)) — fix(github): [Bug Hunter] clone the repository from a pasted Contribute page link
- [dcacbb21](https://github.com/pingdotgg/t3code/commit/dcacbb211f09dc6d81af525fc2c302851c48e6ca) ([#69036](https://github.com/pingdotgg/t3code/pull/69036)) — fix(contracts): return null for quiet runs without prior results
- [20bf9468](https://github.com/pingdotgg/t3code/commit/20bf9468bb85a69091d9e3711c49337468c482d5) ([#69046](https://github.com/pingdotgg/t3code/pull/69046)) — fix(web): [Bug Hunter] use singular German verb in Lineage and Side chats running headings
- [ce9a539b](https://github.com/pingdotgg/t3code/commit/ce9a539b3d5b85509bac77cde843b7d2e982aa9c) ([#69042](https://github.com/pingdotgg/t3code/pull/69042)) — fix(web): [Bug Hunter] question option shortcuts ignore presses while a menu, drawer, or dialog is open
- [9d46d340](https://github.com/pingdotgg/t3code/commit/9d46d340eabc749001add3321c48e7c54b0dcac6) ([#69082](https://github.com/pingdotgg/t3code/pull/69082)) — fix(web): ODT previews no longer underline text whose underline was turned off in Word
- [b49b708f](https://github.com/pingdotgg/t3code/commit/b49b708ff27fa3dd1268aa973e6c03a0a917a0f7) ([#69288](https://github.com/pingdotgg/t3code/pull/69288)) — fix(client-runtime): a stalled direct connection no longer blames T3 Connect
- [296a3b0e](https://github.com/pingdotgg/t3code/commit/296a3b0ecdc13baee6ff62bfeaaeedbb5e356058) ([#69103](https://github.com/pingdotgg/t3code/pull/69103)) — fix(web): keep selection and undo when previewing PR and issue edits
- [35b42348](https://github.com/pingdotgg/t3code/commit/35b423480b600613f9948d367e3793069ef80205) ([#69072](https://github.com/pingdotgg/t3code/pull/69072)) — perf(server): speed up repeat Find in Thread searches
- [fb25a70d](https://github.com/pingdotgg/t3code/commit/fb25a70d0cd0a9e3aaa36fc196e77288f325cac8) ([#69099](https://github.com/pingdotgg/t3code/pull/69099)) — fix(web): Ctrl+L selects the browser address even while editing it
- [0e9f2945](https://github.com/pingdotgg/t3code/commit/0e9f2945dbf0d920cae96d42fe239e8a9176f1f8) ([#69321](https://github.com/pingdotgg/t3code/pull/69321)) — fix(server): a scheduled check with no reply no longer hides an unseen failure
- [0b84d60a](https://github.com/pingdotgg/t3code/commit/0b84d60a952ff93135aab7abc58d4eb0afdd442a) ([#69100](https://github.com/pingdotgg/t3code/pull/69100)) — fix(web): Shift+wheel scrolls wide file previews sideways
- [34c811aa](https://github.com/pingdotgg/t3code/commit/34c811aa23d51480d6ca10a301e328cd700b317c) ([#69129](https://github.com/pingdotgg/t3code/pull/69129)) — fix(client-runtime): keep unpinned group members unpinned in search
- [53262c40](https://github.com/pingdotgg/t3code/commit/53262c403de8f89de9374065415b5ec813024d2f) ([#69142](https://github.com/pingdotgg/t3code/pull/69142)) — fix(shared): count pnpm branch lockfiles as generated in diffs
- [649fc67f](https://github.com/pingdotgg/t3code/commit/649fc67fc85e37894ed1ba59d7afa3669cded71a) ([#69140](https://github.com/pingdotgg/t3code/pull/69140)) — fix(source-control): keep exact branch names in head selectors
- [331f7df0](https://github.com/pingdotgg/t3code/commit/331f7df05ff8d678023bbf583e708fa276d7a381) ([#69352](https://github.com/pingdotgg/t3code/pull/69352)) — fix(shared): keep leading spaces in inline grep paths
- [0d2cbebe](https://github.com/pingdotgg/t3code/commit/0d2cbebef118fe9254aba0d24fa1cc26217c2993) ([#69151](https://github.com/pingdotgg/t3code/pull/69151)) — fix(client-runtime): a hung first request no longer stalls connecting in Chrome
- [f017150f](https://github.com/pingdotgg/t3code/commit/f017150f7a4b5e42cda658c1c7be164b23fe22d2) ([#69152](https://github.com/pingdotgg/t3code/pull/69152)) — fix(client-runtime): restart adopted ordered items after Backspace lift
- [c8facfa7](https://github.com/pingdotgg/t3code/commit/c8facfa71678469d45188ef0e1fe55810f6e8d90) ([#69160](https://github.com/pingdotgg/t3code/pull/69160)) — fix(client-runtime): hide unreviewed PRs from review filters
- [8f31ccd3](https://github.com/pingdotgg/t3code/commit/8f31ccd3c3d4ae5e3058c99997f1d955a2d1437f) ([#69175](https://github.com/pingdotgg/t3code/pull/69175)) — fix(web): avoid duplicate rows when reopening a sidebar group

## Range 3: 53072ba5 through 0bee2e3f (25 upstream commits)

Genuine merge of the pinned range; retain the fork's prior exclusions and local adaptations. This range intentionally preserves fork code for the following dependent or policy-specific changes. Exact sources are shown so a later targeted port can recover the functionality instead of treating ancestry as feature parity.

### [2aafd908](https://github.com/pingdotgg/t3code/commit/2aafd90805eca5c3c1cf2c340dcee94425444eec) — fix(opencode): the first message after a pause waits for the model to load (#69491)

**Excluded.** The fork retains earlier OpenCode background-recovery/model replay fixtures. The model-discovery patch changes cold-start and restart replay sequences in those same fixtures; adapt and run real exact-head adapter and text-generation tests before enabling.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `apps/server/src/textGeneration/OpenCode2TextGeneration.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`
- `packages/provider-opencode/src/server/v2/textGeneration.ts`

### [f32ac987](https://github.com/pingdotgg/t3code/commit/f32ac987e9b550beeab647b0427ac2a6af244adf) — fix(clients): a look at Once no longer undoes a schedule type changed on another client (#69495)

**Excluded.** The fork has no scheduledTaskDraftRebase helper and retains its prior draft handling. Revisit together with stale-edit protection and concurrent client edits.

- `apps/web/src/components/settings/ScheduledTasksSettings.browser.test.tsx`
- `packages/client-runtime/src/scheduledTaskDraftRebase.ts`

### [9958e4f0](https://github.com/pingdotgg/t3code/commit/9958e4f079d8d265f5e62a30f3b94fbdeaad52ec) — fix(web): preserve diff scroll anchor across portal sheet close and file headers (#69227)

**Excluded.** The fork uses DOM-based scroll-anchor restoration, not the upstream numeric viewer/file-anchor implementation. Port onto the retained viewer contract; verify portal dialog close and split diff rows.

- `apps/web/src/components/DiffPanel.browser.test.tsx`
- `apps/web/src/components/diffs/useCodeViewScrollRestore.test.ts`
- `apps/web/src/components/diffs/useCodeViewScrollRestore.ts`

### [6409d245](https://github.com/pingdotgg/t3code/commit/6409d245ce58189ce873b931a3079b7d3c8ee2fa) — fix(web): scheduled task form saves after the task moves to a project Settings isn't showing (#69503)

**Excluded.** Requires upstream scheduled task session.task/rebase semantics absent from the retained form. Revisit with #69495, verify cross-client project moves and owner-scoped saves.

- `apps/web/src/components/settings/ScheduledTasksSettings.browser.test.tsx`
- `apps/web/src/components/settings/ScheduledTasksSettings.tsx`

### [f8510c3b](https://github.com/pingdotgg/t3code/commit/f8510c3bdd530ed5aee28864285c1e3e37cd58a2) — fix(web): keep the reading position when moving a file from the dialog to the panel (#69320)

**Excluded.** The fork uses offset-based file reveal persistence rather than upstream ReadingPosition/cancelRestore. Port the dialog-to-panel handoff onto that retained model; test reading position, stale request IDs and remote file picker.

- `apps/web/src/components/files/FilePreviewDialog.tsx`
- `apps/web/src/components/files/FilePreviewPanel.tsx`
- `apps/web/src/rightPanelStore.ts`

### [1824970d](https://github.com/pingdotgg/t3code/commit/1824970de608afae187d5d1c3c4d8ba6840748df) — chore: vouch 7macedo (#69545)

**Excluded.** Upstream contributor-vouch metadata is not imported into the fork's trust policy. Revisit only if the fork owner intentionally requests the contributor trust change.

- `.github/VOUCHED.td`

### [7b2ad9d0](https://github.com/pingdotgg/t3code/commit/7b2ad9d00b150b7fb3a44dbf54d03f0f8e045043) — fix(antigravity): fail background commands when the agent times out (#69336)

**Excluded.** The new test expands earlier omitted lost-background handling in the Antigravity adapter; retain the fork's current account/usage/timeout semantics until the lost-work lifecycle is ported and native adapter tests pass.

- `apps/server/src/orchestration-v2/Adapters/AntigravityAdapter.test.ts`
- `packages/provider-acp/src/server/adapter.ts`

### [5d3b14b3](https://github.com/pingdotgg/t3code/commit/5d3b14b3b412b9d59d2c35394ff6f807727606f7) — fix(server): upgrading a finished wait task still wakes its parent after the parent turn ends (#69367)

**Excluded.** The fork retains earlier omitted delegated wake and recovery story cases. Revisit the one-time wake on policy upgrade with explicit wait/stop/rollback, no duplicate wake and no quota-resume changes.

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/stories/DelegatedTasks.story.ts`
- `apps/server/testkit/story/ThreadCommands.ts`

### Adapted commits

- [4de76bff](https://github.com/pingdotgg/t3code/commit/4de76bffda40029beea14a3949a310d42b345341): defer cold snooze-menu mounting without changing fork snooze rules; retain custom preset controls and test keyboard, mouse, touch and drag paths.
- [f0dd50ac](https://github.com/pingdotgg/t3code/commit/f0dd50ac8703322c307a5b428dba84cca2b0061d): add git:// only for plain Git clone and safe ghq directory layout, preserving strict shell-metacharacter and known-host GH grammar without making the native Git transport eligible for SSH/HTTPS conversion. Tests preserve literal hash components, strip query, and reject unsafe paths and userinfo.
- [1bae853b](https://github.com/pingdotgg/t3code/commit/1bae853bc24707db921c2532cdf451d30e11c3af): recognize repository package and merge queue pages in the fork's stricter extra-route parser, preserving reserved-owner/encoded-path rejection.
- [d8196c96](https://github.com/pingdotgg/t3code/commit/d8196c96b4398d0eabe6b3816dd25bec674382a8): retain the narrow cancelled-script status change independently of the excluded model-discovery and earlier recovery changes, with its exact regression test.
- [cd297825](https://github.com/pingdotgg/t3code/commit/cd297825c8d3057ca994563d722894b6e7d8b93f): preserve the three exact Mermaid/Pandoc visual attributes and the previous EPUB sanitization tests, including filtering document-authored data-epub-index.
- [2b3f0070](https://github.com/pingdotgg/t3code/commit/2b3f00701c68f66aee8f026b59245c7eba6a4444): integrate overlay guard without replacing fork citations, pop-out/window routing, or the pre-existing modal focus rules; Usage keeps hover popovers usable.
- [cbec5eea](https://github.com/pingdotgg/t3code/commit/cbec5eea) and [0bee2e3f](https://github.com/pingdotgg/t3code/commit/0bee2e3f): the old upstream openModal helper is absent in the retained tree. Use the existing fork layer selector and owner-document event routing; Usage and Traffic share the same overlay guard and keep hover popovers usable. PR Escape still honors IME, held keys, modified keys, and open layers.

### [d41a7e49](https://github.com/pingdotgg/t3code/commit/d41a7e497b1413938a021c68f2cfeba5408a71db) — fix(desktop): SnapShots go to the thread pop-out you last worked in (#69502)

**Excluded after exact-head review.** Pop-out routing can resolve the wrong main-thread draft when the intended thread shell is missing or rejected, focus a different working pop-out after capture, or reveal a native pop-out before the renderer has registered its destination. Retain the pre-change SnapShot routing, trusted sender, capture animation and fork behavior. Revisit only with immutable capture target identity and explicit no-fallback tests across missing/rejected, focus changes, closing, and native registration races.

- `apps/desktop/src/app/DesktopLifecycle.test.ts`
- `apps/desktop/src/backend/DesktopBackendPool.test.ts`
- `apps/desktop/src/ipc/methods/snapShot.ts`
- `apps/desktop/src/snapShot/DesktopSnapShot.test.ts`
- `apps/desktop/src/snapShot/DesktopSnapShot.ts`
- `apps/desktop/src/window/DesktopApplicationMenu.test.ts`
- `apps/desktop/src/window/DesktopWindow.test.ts`
- `apps/desktop/src/window/DesktopWindow.ts`
- `apps/web/src/components/ChatView.tsx`
- `apps/web/src/components/desktop/SnapShotCoordinator.browser.test.ts`
- `apps/web/src/components/desktop/SnapShotCoordinator.tsx`
- `apps/web/src/lib/desktopSnapShot.ts`
- `apps/web/src/lib/snapShotAnimation.ts`
- `apps/web/src/threadPopoutStore.ts`
- `packages/contracts/src/ipc.ts`

All other commits in the pinned range are integrated as scoped changes. No change to release workflows, mobile source, quota recovery, or permissions is in this range.

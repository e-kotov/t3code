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

## Range 4 — 40 commits after `0bee2e3f2c97c69f42378a0a1f344b17f18e0871` through `554d7cfc11964e1e21c1a0969101e737d162bb45`

This is a genuine ancestry merge. The following source changes are consciously withheld from the resulting tree, not represented as implemented.

### [2cd61335](https://github.com/pingdotgg/t3code/commit/2cd613357e5323c8d42abb5c95c727c015a2ec08) — fix(server): prevent stuck delegates and unwanted retries after usage limits (#69051)

**Excluded.** Preserve the fork's current usage-limit recovery, account attribution, provider contracts and migration sequence. The owner paused quota-reset work; this 38-path lifecycle change is excluded rather than silently reopening it. Revisit only with explicit authorization and end-to-end account/retry/migration tests.

- `apps/server/src/mcp/OrchestratorMcpService.test.ts`
- `apps/server/src/mcp/OrchestratorMcpService.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`
- `apps/server/src/orchestration-v2/DelegateLaunches.ts`
- `apps/server/src/orchestration-v2/EffectWorker.test.ts`
- `apps/server/src/orchestration-v2/LimitRecoveryRequest.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.test.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/ProviderRuntimeRecoveryService.ts`
- `apps/server/src/orchestration-v2/ProviderTurnStartService.ts`
- `apps/server/src/orchestration-v2/RestartBackgroundNote.ts`
- `apps/server/src/orchestration-v2/RunExecutionService.ts`
- `apps/server/src/orchestration-v2/ThreadManagementService.ts`
- `apps/server/src/orchestration-v2/UsageLimitRecoveryWorker.test.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`
- `apps/server/src/orchestration-v2/usageLimitRecovery.ts`
- `apps/server/src/persistence/Migrations.ts`
- `apps/server/src/persistence/Migrations/192_RunInstanceExecutionOrder.ts`
- `apps/server/src/provider/ClaudeCapabilitiesProbe.test.ts`
- `apps/server/src/provider/ClaudeProvider.ts`
- `apps/server/src/provider/Drivers/ClaudeDriver.ts`
- `apps/server/src/provider/Drivers/ClaudeHome.ts`
- `apps/server/src/provider/Drivers/ClaudeSkills.ts`
- `apps/server/src/provider/ProviderInstanceRegistry.test.ts`
- `apps/server/src/provider/testing/ProviderInstanceRegistryLive.fixture.mjs`
- `apps/server/src/usage/UsageLimitSources.ts`
- `apps/server/stories/DelegatedTasks.story.ts`
- `docs/user/thread-sidebar.md`
- `packages/contracts/src/orchestrationV2.ts`
- `packages/provider-core/src/server/ProviderAdapter.ts`
- `packages/provider-core/src/server/driver.ts`
- `packages/provider-core/src/server/managedProvider.ts`
- `packages/provider-core/src/server/subagentProjection.ts`
- `packages/provider-core/src/server/usageLimits.ts`
- `packages/shared/src/orchestrationV2ThreadError.ts`
- `packages/shared/src/usageLimits.ts`

### [0fbb68de](https://github.com/pingdotgg/t3code/commit/0fbb68de8786ffea3ce452dfac3225545794355e) — fix(client-runtime): prevent adopted resume replacements from hanging (#69361)

**Excluded.** Retain the fork's adopted connection/replacement lifecycle; the upstream resume change depends on an earlier omitted direct/LAN connection flow and conflicts with existing connection stories. Revisit with route-policy and reconnect tests.

- `packages/client-runtime/src/connection/supervisor.ts`
- `packages/client-runtime/stories/ConnectionLifecycle.story.ts`

### [097aa75a](https://github.com/pingdotgg/t3code/commit/097aa75a4bccfcb40103b59d3fb77261035834e9) — fix(clients): a search result for an early message opens at that message in a recently left thread (#69600)

**Excluded.** The upstream environment-thread search change depends on lifecycle and open-window semantics not present in the retained fork's subscription API. Preserve owner-thread search, existing live updates, traffic accounting and subscription lifetime; revisit with open/close/reconnect and early-result navigation tests.

- `packages/client-runtime/src/state/environmentThreads.ts`
- `packages/client-runtime/src/state/threads-sync.test.ts`

### [84476889](https://github.com/pingdotgg/t3code/commit/844768897b38e5ec97ff88527dc38a92228f1f95) — perf(claude): live command output no longer searches every checkout's folder (#69597)

**Excluded.** The Claude live-tail directory discovery change conflicts with the fork's adapter and retained output recovery implementation. Revisit with exact account/directory isolation, working directory, tail restart, and stale output tests.

- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeTaskOutputTail.test.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeTaskOutputTail.ts`

### [ee93157c](https://github.com/pingdotgg/t3code/commit/ee93157c1437f303c524f0891486a131d5090aee) — fix(copilot): stopping or rewinding a thread clears its background shells (#69366)

**Excluded.** The Copilot shell stop/rewind implementation can proceed with restore while an acknowledged shell is still running: its second check excludes stopped IDs, and empty initial running state skips that check. Preserve the current fork restore/cancellation path pending a late-running shell regression.

- `packages/provider-copilot/src/server/adapter.test.ts`
- `packages/provider-copilot/src/server/adapter.ts`

### [cf38a83c](https://github.com/pingdotgg/t3code/commit/cf38a83c81afdbf39d8ebae1eea8279feee3c102) — perf(server): queued messages wait less for the last turn's checkpoint on a busy server (#69595)

**Excluded.** Retain checkpoint capture/restore handling rather than accepting a new background checkpoint scheduling path atop the omitted ignored-file and index restore work. Revisit with staging, ignored files and nested repository isolation tests.

- `apps/server/src/orchestration-v2/CheckpointCaptureService.test.ts`
- `apps/server/src/orchestration-v2/CheckpointService.ts`
- `apps/server/src/vcs/GitVcsDriver.ts`
- `apps/server/src/vcs/VcsDriverRegistry.ts`
- `apps/server/src/vcs/VcsProjectConfig.ts`
- `apps/server/src/vcs/checkpointCaptureIndex.ts`

### [83352603](https://github.com/pingdotgg/t3code/commit/83352603eee1b54632c78d5641ca3630a121845a) — fix(clients): dictation mic no longer disappears when its machine is offline (#69319)

**Excluded.** The offline dictation UI clears the disabled state whenever destinationDisconnected is true, although that state includes operation permission, project, approval and custom-answer restrictions. Preserve fork availability/permission gates and held native composer state; revisit with a non-actionable offline explanation and native/desktop tests.

- `apps/mobile-nitro/src/features/thread/dictation.ts`
- `apps/mobile-nitro/src/features/voice/voiceSession.ts`
- `apps/mobile-nitro/src/state/voice.ts`
- `apps/mobile/src/features/voice-input/VoiceInputProvider.tsx`
- `apps/mobile/src/features/voice-input/useVoiceInputController.ts`
- `apps/mobile/src/features/voice-input/voiceDestination.test.ts`
- `apps/mobile/src/features/voice-input/voiceDestination.ts`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/web/src/components/chat/AssistantCitationChip.browser.test.tsx`
- `apps/web/src/components/chat/ChatComposer.tsx`
- `apps/web/src/components/settings/VoiceSettingsPanel.tsx`
- `apps/web/src/i18n/translations/de.json`
- `apps/web/src/i18n/translations/en.json`
- `apps/web/src/i18n/translations/es.json`
- `apps/web/src/i18n/translations/fr.json`
- `apps/web/src/i18n/translations/ja.json`
- `apps/web/src/i18n/translations/ko.json`
- `apps/web/src/i18n/translations/pl.json`
- `apps/web/src/i18n/translations/pt-BR.json`
- `apps/web/src/i18n/translations/ru.json`
- `apps/web/src/i18n/translations/sv.json`
- `apps/web/src/i18n/translations/zh.json`
- `apps/web/src/speech/useEnvironmentSpeechInput.browser.test.tsx`
- `apps/web/src/speech/useEnvironmentSpeechInput.ts`
- `packages/client-runtime/src/voice-input/destination.ts`
- `packages/client-runtime/src/voice-input/index.ts`

### [7df3dd79](https://github.com/pingdotgg/t3code/commit/7df3dd79a1ae673be440de9a9e76f9917c4c5149) — fix(connect): phones reconnect over the LAN while the internet is down (#69572)

**Excluded.** The Connect LAN fallback would introduce token persistence, route and permission lifecycle changes atop previously omitted direct/LAN connection work. Preserve existing authentication and connection behavior pending complete reconnect/revocation tests.

- `apps/mobile-nitro/src/connection/storage.ts`
- `apps/mobile/src/connection/storage.ts`
- `apps/web/src/connection/storage.ts`
- `packages/client-runtime/src/authorization/service.ts`
- `packages/client-runtime/src/authorization/tokenStore.ts`
- `packages/client-runtime/src/platform/storageDocument.test.ts`
- `packages/client-runtime/src/platform/storageDocument.ts`
- `packages/client-runtime/stories/Authorization.story.ts`
- `packages/client-runtime/testkit/FakePlatform.ts`
- `packages/client-runtime/testkit/story/Connection.ts`

### [f44dc266](https://github.com/pingdotgg/t3code/commit/f44dc266bebe6c2a4387581b5699002aa0a004e8) — docs(agents): tell agents to protect speed, running work and simple UI (#65229)

**Excluded.** Retain fork-owned agent/review instructions and trust policy rather than importing upstream instruction changes into this sync.

- `.coderabbit.config.ts`
- `.github/pull_request_template.md`
- `AGENTS.md`

### [65195cd5](https://github.com/pingdotgg/t3code/commit/65195cd505c79df5a010fcf5871de7a9f557584c) — fix(antigravity): /compact no longer hangs while a background command runs (#69607)

**Excluded.** The Antigravity background-shell compaction change conflicts with previously retained provider outcome and timeout tests. Revisit with exact adapter lifecycle proof; do not broaden account/quota recovery.

- `apps/server/src/orchestration-v2/Adapters/AntigravityAdapter.test.ts`
- `apps/server/src/provider/acp/AntigravityChildWork.ts`
- `apps/server/src/provider/acp/AntigravityTurnOutcome.test.ts`
- `apps/server/src/provider/acp/AntigravityTurnOutcome.ts`

### [6e9e48cc](https://github.com/pingdotgg/t3code/commit/6e9e48ccb4560914e9bd1013ead8555a9d5b0437) — perf(server): database transactions wait for fewer event loop turns (#69596)

**Excluded.** The worker optimization can silently report a successful read-only transaction after its real COMMIT fails: a read-only database permits TEMP writes, including deferred foreign keys. A disposable Node SQLite fixture reproduced a deferred COMMIT failure and rollback. The new fire-and-forget worker end handler catches and discards that failure. Preserve the existing transaction completion contract pending an explicit failing-commit regression and worker reply/error propagation.

- `apps/server/src/orchestration-v2/EventSink.test.ts`
- `apps/server/src/orchestration-v2/EventSink.ts`
- `packages/shared/src/nodeSqliteClient.test.ts`
- `packages/shared/src/nodeSqliteClient.ts`

### [d26efd84](https://github.com/pingdotgg/t3code/commit/d26efd848911447323d206c9d601be94a5daaac2) — docs: trim five contributor READMEs and correct Nitro setup (#69628)

**Excluded.** Retain the fork's mobile/relay contributor READMEs and setup instructions rather than removing fork release/setup information with upstream documentation trimming.

- `apps/mobile-nitro/README.md`
- `evals/mcp-tool-use/README.md`
- `infra/relay/README.md`
- `packages/client-runtime/README.md`
- `packages/terminal-ghostty/src/README.md`

### [e5d4c512](https://github.com/pingdotgg/t3code/commit/e5d4c512968872c038b1e53ecfea56a836cf7e12) — fix(providers): a follow-up no longer lists background work that already ended (#69329)

**Excluded.** The provider background-work settled/lost lifecycle depends on previously omitted recovery and replay changes; retain the fork's existing provider behavior pending end-to-end provider tests.

- `apps/server/replays/Muse.replay.test.ts`
- `apps/server/src/orchestration-v2/Adapters/AcpRegistryAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`
- `apps/server/src/orchestration-v2/Adapters/MuseAdapter.testkit.ts`
- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `apps/server/testkit/fixtures/shared.ts`
- `packages/provider-acp/src/server/adapter.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-muse/src/server/adapter.test.ts`
- `packages/provider-muse/src/server/adapter.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`
- `packages/provider-testing/src/adapterHarness.ts`

### [5322e3fa](https://github.com/pingdotgg/t3code/commit/5322e3fa1ff56f8d47dc9551124990c2195af6d9) — fix: open the selected repository’s diff in multi-repo threads (#69634)

**Excluded.** The multi-repo diff selection implementation conflicts with retained mobile review sections and desktop diff storage. Preserve current fork picker/diff routing, access checks and selected repository semantics until a focused adaptation is tested across both clients.

- `apps/mobile-nitro/src/features/files/threadWorkspace.ts`
- `apps/mobile-nitro/src/features/review/ThreadReviewScreen.tsx`
- `apps/mobile-nitro/src/features/thread/git/GitOverviewScreen.tsx`
- `apps/mobile-nitro/src/features/thread/git/threadGit.ts`
- `apps/mobile-nitro/src/features/thread/git/useThreadGitMenu.ts`
- `apps/mobile/src/features/review/ReviewSheet.tsx`
- `apps/mobile/src/features/review/useReviewSections.ts`
- `apps/mobile/src/features/threads/ThreadGitControls.tsx`
- `apps/mobile/src/features/threads/git/GitOverviewSheet.tsx`
- `apps/mobile/src/features/threads/git/ThreadRepositoryRows.tsx`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/mobile/src/state/thread-git-target.ts`
- `apps/web/src/components/ChatView.tsx`
- `apps/web/src/components/DiffPanel.browser.test.tsx`
- `apps/web/src/components/DiffPanel.tsx`
- `apps/web/src/components/DiffPanelShell.tsx`
- `apps/web/src/components/GitActionsControl.tsx`
- `apps/web/src/components/chat/ThreadDetailsPanel.browser.test.tsx`
- `apps/web/src/components/chat/ThreadDetailsPanel.tsx`
- `apps/web/src/components/chat/ThreadRepositorySections.tsx`
- `apps/web/src/components/chat/useRightPanelActions.ts`
- `apps/web/src/diffPanelStore.test.ts`
- `apps/web/src/diffPanelStore.ts`
- `apps/web/src/lib/openPullRequestLink.browser.test.tsx`
- `packages/client-runtime/src/state/threadRepositories.test.ts`
- `packages/client-runtime/src/state/threadRepositories.ts`

### [90def435](https://github.com/pingdotgg/t3code/commit/90def435a20d6e4d2172737b724c38a1d2a70888) — fix(mobile-nitro): keep the chat still when selecting text on Android (#69265)

**Excluded.** The Android native text-selection scrolling change depends on held native input/search lifecycle behavior and introduces new native plugin/package paths. Retain the last tested native UI; revisit with actual Android editing and selection fixtures.

- `apps/mobile-nitro/Modules/T3Markdown/android/src/main/java/com/margelo/nitro/app/t3markdown/MarkdownBlocks.kt`
- `apps/mobile/app.config.ts`
- `apps/mobile/modules/t3-native-controls/android/src/main/java/expo/modules/t3nativecontrols/T3ScrollViewPackage.kt`
- `apps/mobile/plugins/withAndroidScrollView.cjs`

### [5704ac8d](https://github.com/pingdotgg/t3code/commit/5704ac8d7d1db9c23158076fe4b4033a8efa4cd8) — fix(mobile): iOS no longer crashes drawing SVGs that mask filtered content (#69435)

**Excluded.** Keep the fork's pinned signed native dependency versions and existing SVG patch until an isolated iOS SVG regression and lockfile build can be verified.

- `patches/react-native-svg@15.16.1.patch`
- `pnpm-lock.yaml`

### [6cea9a69](https://github.com/pingdotgg/t3code/commit/6cea9a69f1a5d25bec7ed54161a76d31edef778f) — fix(mobile): Vite upgrades no longer stop over-the-air updates (#65461)

**Excluded.** The OTA Vite peer and workspace changes conflict with the fork's current native dependency resolution and signed build pins. Preserve the lockfile/workspace and OTA release behavior pending actual native build/OTA compatibility proof.

- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`

### [d520631c](https://github.com/pingdotgg/t3code/commit/d520631ca2158b7ebb624789555403e94ee4cf7d) — fix(mobile): prevent Android crashes on nested SVG filters (#69615)

**Excluded.** Keep the fork's existing native SVG patch and signed dependency pins until nested Android SVG filtering is verified in a dedicated native build.

- `patches/react-native-svg@15.16.1.patch`
- `pnpm-lock.yaml`

### [3c51431c](https://github.com/pingdotgg/t3code/commit/3c51431c70e082c3059d3904c0eb15e35bbf0381) — chore(mobile): bump app version to 2.6.4

**Excluded.** Keep fork-controlled release/version identity; do not import upstream mobile version-bump metadata independently of the fork's release workflow.

- `apps/mobile/app.config.ts`

### Adapted and overlap-preserving changes

- [1fad5d0e](https://github.com/pingdotgg/t3code/commit/1fad5d0ed9430d7a50e2147b3dee8b7ed9139468): truncate the handoff title using the fork's existing Unicode-safe grapheme helpers; preserve imported-message schemas, access checks and existing handoff behavior.
- [bcd853b4](https://github.com/pingdotgg/t3code/commit/bcd853b4): replay the independent modifier/middle-click repository-link correction atop the retained multi-repo diff implementation.
- [7cb5e27f](https://github.com/pingdotgg/t3code/commit/7cb5e27f): replay the exact app-owned subagent naming/count optimization over the retained quota, replay and lifecycle files, without importing those excluded changes.
- [e3d00e69](https://github.com/pingdotgg/t3code/commit/e3d00e69): add canonical mobile settings/license aliases, retain fork-defined built-in Tailscale and Device Utilities routes.
- [ff1c5d10](https://github.com/pingdotgg/t3code/commit/ff1c5d10): replay the independent empty-command title correction over the retained Claude recovery/output source.

All remaining commits in this pinned range are scoped integrations. Native Android terminal changes require actual hosted signed native validation; no claim of native GUI validation is made here.

## Range 5 — 40 commits after `554d7cfc11964e1e21c1a0969101e737d162bb45` through `4f52049cd197d98b76f2fe79dfbdc0837bec362b`

This genuine ancestry merge retains the following excluded source changes, not represented as implemented.

### [3edc1ee3](https://github.com/pingdotgg/t3code/commit/3edc1ee33f19285062a49ad247d04c23997a84a8) — chore(settings): label the hidden Labs section "REALLY EARLY BE WARNED" (#69660)

**Excluded.** The fork intentionally removed upstream hiddenSettings.ts and retains its own Labs controls and translation catalog. Importing the upstream hidden-setting rename restores a deleted mount and changes fork labels; preserve the fork's Labs UI.

- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/web/src/i18n/translations/de.json`
- `apps/web/src/i18n/translations/en.json`
- `apps/web/src/i18n/translations/es.json`
- `apps/web/src/i18n/translations/fr.json`
- `apps/web/src/i18n/translations/ja.json`
- `apps/web/src/i18n/translations/ko.json`
- `apps/web/src/i18n/translations/pl.json`
- `apps/web/src/i18n/translations/pt-BR.json`
- `apps/web/src/i18n/translations/ru.json`
- `apps/web/src/i18n/translations/sv.json`
- `apps/web/src/i18n/translations/zh.json`
- `packages/client-runtime/src/hiddenSettings.ts`

### [fef5e73d](https://github.com/pingdotgg/t3code/commit/fef5e73d5402b74b3132d34131c6020e51ccf5ad) — fix(shared): a variable in code no longer becomes a skill chip (#69377)

**Excluded.** The Markdown code/skill change also rewrites dispatch across Claude, Codex, ACP, Pi, Copilot, Cursor and OpenCode and changes Pi's interprocess inline-context argument protocol. It conflicts with the fork's Pi provider adapter and existing composer token/link rules; preserve compatible prompt dispatch pending cross-provider tests.

- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`
- `apps/server/src/orchestration-v2/Adapters/CodexAdapter.ts`
- `apps/server/src/provider/Drivers/ClaudeSkillDispatch.test.ts`
- `apps/server/src/provider/Drivers/ClaudeSkillDispatch.ts`
- `packages/provider-acp-registry/src/server/adapter.ts`
- `packages/provider-acp-registry/src/server/devinAcp.ts`
- `packages/provider-copilot/src/server/adapter.ts`
- `packages/provider-cursor/src/server/skills.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`
- `packages/provider-pi/src/server/adapter.test.ts`
- `packages/provider-pi/src/server/adapter.ts`
- `packages/provider-pi/src/server/mcpExtension.ts`
- `packages/provider-pi/src/server/mcpExtensionSource.test.ts`
- `packages/shared/src/composerInlineTokens.test.ts`
- `packages/shared/src/composerInlineTokens.ts`
- `packages/shared/src/inlineSkills.test.ts`
- `packages/shared/src/inlineSkills.ts`
- `packages/shared/src/markdownLinks.ts`

### [1c8701cb](https://github.com/pingdotgg/t3code/commit/1c8701cb550774b3e7d231e01dce117cd903266a) — feat(chat): let users stop the current turn to send a queued skill (#69653)

**Excluded.** Do not introduce a new queue-promotion contract that interrupts a particular running attempt to send a skill. Retain the fork's current queued send/steer safety and explicit approval controls; revisit with native and desktop stale-attempt, cancellation and ownership tests.

- `apps/mobile-nitro/src/features/thread/QueueSheet.tsx`
- `apps/mobile/src/features/threads/ThreadQueueControl.tsx`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/server/src/mcp/toolkits/thread/handlers.ts`
- `apps/server/src/mcp/toolkits/thread/tools.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/UserFacingErrors.ts`
- `apps/server/stories/SteeringAndStop.story.ts`
- `apps/server/testkit/story/ThreadCommands.ts`
- `apps/web/src/components/chat/QueuedRunsControl.browser.test.tsx`
- `apps/web/src/components/chat/QueuedRunsControl.tsx`
- `apps/web/src/components/chat/queuedMessageEdit.ts`
- `apps/web/src/components/chat/useQueuedRunEdit.ts`
- `apps/web/src/components/chat/useSendQueuedRun.ts`
- `apps/web/src/i18n/translations/de.json`
- `apps/web/src/i18n/translations/en.json`
- `apps/web/src/i18n/translations/es.json`
- `apps/web/src/i18n/translations/fr.json`
- `apps/web/src/i18n/translations/ja.json`
- `apps/web/src/i18n/translations/ko.json`
- `apps/web/src/i18n/translations/pl.json`
- `apps/web/src/i18n/translations/pt-BR.json`
- `apps/web/src/i18n/translations/ru.json`
- `apps/web/src/i18n/translations/sv.json`
- `apps/web/src/i18n/translations/zh.json`
- `packages/client-runtime/src/operations/commands.ts`
- `packages/client-runtime/src/state/threadExecution.ts`
- `packages/contracts/src/orchestrationV2.ts`

### [eb36417d](https://github.com/pingdotgg/t3code/commit/eb36417db80a26f263c492ae58388008dfc9956d) — perf(server): finishing a delegated task no longer counts every message in the parent thread (#69432)

**Excluded.** The delegated-completion optimization changes message ID allocation ordinals from actual message counts to cohort generations. Preserve the current fork's delegated wake/cancellation lifecycle and deterministic ID behavior while omitted earlier completion changes remain; revisit with restart/duplicate generation replay tests.

- `apps/server/src/orchestration-v2/Orchestrator.control-reads.test.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`

### [f0f5d018](https://github.com/pingdotgg/t3code/commit/f0f5d018aa6dc52df7f0175d2dd0dca2b20d8d51) — fix(server): count thread reads and distinguish missing ID errors (#69625)

**Excluded.** Includes new thread-read analytics and event projection, and conflicts with existing MCP access error handling. Explicitly preserve the fork's telemetry policy and access behavior; consider missing-ID wording separately if it can be ported with no analytic events.

- `apps/server/src/mcp/McpHttpServer.ts`
- `apps/server/src/mcp/ToolFailures.ts`
- `apps/server/src/mcp/threadAccess.ts`
- `apps/server/src/mcp/toolkits/core.test.ts`
- `apps/server/src/telemetry/AnalyticsService.test.ts`
- `apps/server/src/telemetry/AnalyticsService.ts`
- `apps/server/src/telemetry/eventProjection.ts`
- `docs/internals/08_product-analytics.md`

### [bb2a0d17](https://github.com/pingdotgg/t3code/commit/bb2a0d176651450cb4569048c93c1e684ff8ac47) — fix(mobile-nitro): keep shared attachments within target environment caps (#69304)

**Excluded.** Attachment-cap changes span Nitro, RN and shared draft state, conflict with fork attachment intake and previously reviewed Android draft reassignment. Preserve no pre-commit destination upload and existing permissions/caps; revisit with native share and failed/changed-target draft tests.

- `apps/mobile-nitro/src/state/composerAttachments.test.ts`
- `apps/mobile-nitro/src/state/composerAttachments.ts`
- `apps/mobile-nitro/src/state/composerDrafts.test.ts`
- `apps/mobile-nitro/src/state/threadRun.ts`
- `apps/mobile/src/lib/composerFiles.test.ts`
- `apps/mobile/src/lib/composerImages.ts`
- `apps/mobile/src/state/composerAttachmentLimits.ts`
- `apps/mobile/src/state/composerDraftOperations.ts`
- `apps/mobile/src/state/thread-task-permissions.test.ts`
- `apps/mobile/src/state/use-composer-attachment-actions.ts`
- `apps/mobile/src/state/use-composer-drafts.test.ts`
- `apps/mobile/src/state/use-composer-drafts.ts`
- `packages/client-runtime/src/state/attachments.ts`

### [2ec91c18](https://github.com/pingdotgg/t3code/commit/2ec91c18481e134f16b847d5a6237f5ebf645abd) — fix(mobile): opening a thread at a message no longer stops one answer too low (#69662)

**Excluded.** This scroll-to-message fix changes the native list package patch and lockfile, both intertwined with held native input/selection lifecycle and signed dependency pins. Preserve the tested versions until isolated native scroll/rotation validation.

- `patches/@legendapp__list@3.9.0.patch`
- `pnpm-lock.yaml`

### [9bdbccaa](https://github.com/pingdotgg/t3code/commit/9bdbccaac5675f2a318cf3b4e77591fcc32b36b1) — fix(mobile-nitro): keep thread timers aligned as seconds tick (#69685)

**Excluded.** Timer layout changes include a Nitro renderer patch and lockfile change conflicting with the fork's native UI/dependency pin. Retain the currently tested native UI until a platform-native layout and dependency build proves the patch.

- `apps/mobile-nitro/src/features/home/ThreadListRow.tsx`
- `apps/mobile-nitro/src/features/thread/ProviderSubagentBar.tsx`
- `apps/mobile-nitro/src/features/thread/SubagentMeta.tsx`
- `apps/mobile-nitro/src/features/thread/ThreadBackgroundWorkScreen.tsx`
- `apps/mobile-nitro/src/features/thread/Timeline.tsx`
- `apps/mobile-nitro/src/features/thread/WorktreeSetupCard.tsx`
- `apps/mobile-nitro/src/ui/fonts.ts`
- `patches/nitro-ui-renderer@0.6.1.patch`
- `pnpm-lock.yaml`

### [57627acb](https://github.com/pingdotgg/t3code/commit/57627acbf6460d07b567003cf9fef8208df13d00) — fix(mobile): respect the Chats environment filter in Live Activities (#69686)

**Excluded.** The live-activity filter change spans mobile registration, relay delivery and cloud activity payloads. Preserve existing authorization, privacy and notification routing pending scoped iOS/Android and relay registration tests.

- `apps/mobile-nitro/src/features/notifications/pushRegistration.ts`
- `apps/mobile/src/features/agent-awareness/liveActivityEnvironment.ts`
- `apps/mobile/src/features/agent-awareness/registrationPayload.ts`
- `apps/mobile/src/features/agent-awareness/remoteRegistration.test.ts`
- `apps/mobile/src/features/agent-awareness/remoteRegistration.ts`
- `infra/relay/src/agentActivity/AgentActivityPublisher.ts`
- `infra/relay/src/agentActivity/ApnsDeliveries.ts`
- `infra/relay/src/agentActivity/MobileRegistrations.ts`
- `infra/relay/src/agentActivity/agentActivityAggregate.ts`
- `infra/relay/src/agentActivity/agentActivityPolicy.test.ts`
- `infra/relay/src/http/Api.ts`
- `infra/relay/stories/AgentActivityAndPush.story.ts`
- `infra/relay/testkit/story/Runner.ts`
- `packages/client-runtime/src/relay/managedRelay.ts`
- `packages/client-runtime/src/state/threadAlertKinds.ts`
- `packages/contracts/src/relay.ts`

### [88f1ef7f](https://github.com/pingdotgg/t3code/commit/88f1ef7f88d6c82b3a2ca330322aa060b4a4b5fd) — fix(opencode): show timed-out and aborted Bash commands correctly (#69413)

**Excluded.** The OpenCode timeout/abort command display depends on retained prior OpenCode recovery/model-discovery lifecycle. Preserve fork adapter and current replay tests pending deliberate integration.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/adapter.test.ts`
- `packages/provider-opencode/src/server/adapter.ts`
- `packages/provider-opencode/src/server/toolItems.ts`

### [e7068b22](https://github.com/pingdotgg/t3code/commit/e7068b22773067a21f19038f86f60bedf1253893) — fix(client-runtime): keep the open thread when a saved connection is replaced (#61061)

**Excluded.** The saved-connection replacement change alters linked environment identity and cross-client thread routing atop earlier excluded LAN/adopted connection changes. Keep existing connection authorization, ownership and routing until reconnect/revocation and thread-identity tests.

- `apps/mobile-nitro/src/features/thread/ThreadAgentsScreen.tsx`
- `apps/mobile-nitro/src/state/threads.ts`
- `apps/mobile/src/features/threads/ThreadAgentsSheet.tsx`
- `apps/mobile/src/state/threads.ts`
- `apps/web/src/components/ChatView.tsx`
- `apps/web/src/components/ThreadRouteView.tsx`
- `apps/web/src/components/chat/ThreadRelationshipsControl.browser.test.tsx`
- `apps/web/src/components/chat/ThreadRelationshipsControl.tsx`
- `apps/web/src/components/chat/ThreadSubagentsPanel.tsx`
- `apps/web/src/state/entities.ts`
- `apps/web/src/state/threads.ts`
- `apps/web/src/threadRoutes.ts`
- `packages/client-runtime/src/state/environmentShells.ts`
- `packages/client-runtime/src/state/olderSettledThreads.ts`
- `packages/client-runtime/src/state/server.ts`
- `packages/client-runtime/src/state/threadFamilies.ts`
- `packages/client-runtime/src/state/threadShell.ts`
- `packages/client-runtime/src/state/threadSubagents.test.ts`
- `packages/client-runtime/src/state/threadSubagents.ts`

### [d5a7bae0](https://github.com/pingdotgg/t3code/commit/d5a7bae0ff919dda5ccd4cf1530fa9cc3d6d1d01) — fix(server): Codex releases that settings or a running process use are no longer deleted (#64173)

**Excluded.** Managed provider release cleanup spans executable discovery, runtime leases, settings and live process checks. Its own documented race admits processes starting after the list are missed; preserve the fork's current install/cleanup behavior pending multi-instance and concurrent process/setting-change tests rather than introducing a new runtime deletion path.

- `apps/server/src/cloud/pinnedRuntime.ts`
- `apps/server/src/provider/AntigravityInstallation.ts`
- `apps/server/src/provider/CodexInstallation.ts`
- `apps/server/src/provider/ProviderInstanceRegistry.test.ts`
- `apps/server/src/provider/ProviderRegistry.test.ts`
- `apps/server/src/provider/managedRelease.ts`
- `apps/server/src/provider/providerInstallation.ts`
- `apps/server/src/server.ts`
- `apps/server/src/serverSettings.ts`

### [c0caa129](https://github.com/pingdotgg/t3code/commit/c0caa1295bbecbe483a37007ba7a6ddf4ef0beb3) — fix(server): macOS no longer scans a new hook file for every background fetch (#64481)

**Excluded.** The persistent executable Git hook moves background-fetch behavior into a reusable state-directory script with new path ownership checks that are platform-dependent. Preserve the current temporary hook and fetched-object isolation pending macOS/Windows symlink, ownership, stale hook and concurrent fetch tests.

- `apps/server/src/vcs/GitVcsDriverCore.test.ts`
- `apps/server/src/vcs/GitVcsDriverCore.ts`

### [21570de4](https://github.com/pingdotgg/t3code/commit/21570de488fa3a8f463df8fc73aa0135d44bb00a) — fix(server): workflow steps survive a restart during setup or while queued (#65120)

**Excluded.** Workflow restart recovery overlaps retained provider runtime recovery, thread launch and earlier omitted recovery story phases. Preserve current workflow lifecycle and active-run safety pending actual interrupted setup/queue restart tests.

- `apps/server/src/orchestration-v2/ProviderRuntimeRecoveryService.ts`
- `apps/server/src/orchestration-v2/ThreadLaunchService.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`
- `apps/server/src/workflows/WorkflowAgentThreads.ts`

### [89e44fde](https://github.com/pingdotgg/t3code/commit/89e44fde11e0fcc5f66c2abe7f0a92379cfc37ca) — fix(server): keep history when a restart cuts off the prompt that carries it (#64194)

**Excluded.** Restart prompt-history recovery relies on earlier held provider restart and continuation behavior. Keep the existing provider turn-start path until lost-prompt replay and idempotency are tested.

- `apps/server/src/orchestration-v2/ProviderTurnStartService.ts`

### [a7490404](https://github.com/pingdotgg/t3code/commit/a74904046c9ffe94044e0b728b0bb9bdd5eed146) — fix(mobile): preserve HTML alignment and headings in Markdown previews (#62834)

**Excluded.** This is not only formatting: it introduces a 923-line mobile native Markdown segmentation, rendered-offset, highlight and selection mapping rewrite without a new regression suite. Preserve fork-native citation selection, selected-text offsets and Find behavior until native selection across alignment boundaries is proven.

- `apps/mobile/src/features/threads/ThreadMarkdownImage.tsx`
- `apps/mobile/src/lib/markdownDocument.ts`
- `apps/mobile/src/native/EnrichedMarkdownText.tsx`
- `apps/mobile/src/native/SelectableMarkdownText.types.ts`

### [af9b6337](https://github.com/pingdotgg/t3code/commit/af9b6337e57ce752192c59d38743456387803f97) — fix(server): show weekly reset on an unstarted Claude session when weekly is spent (#28688)

**Excluded.** The upstream change alters both normalized Claude rate-limit event windows and session resetsAt by borrowing the weekly timestamp. That is not presentation-only and may affect the scheduled wake readers. The owner paused quota reset work; preserve existing quota data semantics.

- `apps/server/src/provider/claudeUsageLimits.test.ts`
- `apps/server/src/provider/claudeUsageLimits.ts`

### [4b382192](https://github.com/pingdotgg/t3code/commit/4b382192b84ae9553c2bed3f1d0343f4b9f3b6d6) — perf(server): limit recovery sweeps no longer decode full thread payloads (#69480)

**Excluded.** This is a usage-limit recovery sweep optimization depending on the explicitly withheld ordinary quota blocker/recovery lifecycle. Preserve the owner's hold rather than importing a new polling/recovery path.

- `apps/server/src/orchestration-v2/ProjectionStore.test.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`

### [e23e24b4](https://github.com/pingdotgg/t3code/commit/e23e24b4a54993bb052c683e681c01980c22f31e) — fix(server): agents can ask for more access on a linked machine (#58152)

**Excluded.** Peer access request behavior changes authorization-adjacent routes atop previously withheld connection/peer permission work. Preserve existing peer consent and grant scope until linked-machine authorization and revocation tests establish safety.

- `apps/server/src/peer/PeerLinkRequests.test.ts`
- `apps/server/src/peer/PeerLinkRequests.ts`
- `packages/client-runtime/src/linkRequest.ts`

### [de73d85b](https://github.com/pingdotgg/t3code/commit/de73d85ba02abc3a9c56ca37865d111ce36d7037) — fix(server): read and link issues on a custom HTTP port (#62736)

**Excluded.** Custom-port GitLab issue routing now parses a local CLI configuration that contains tokens, adds a new YAML dependency/lockfile change and changes login host selection. Preserve existing delegated CLI authentication and credential isolation pending focused exact-host and token-redaction tests.

- `apps/server/src/issue/IssueService.ts`
- `packages/source-control-gitlab/package.json`
- `packages/source-control-gitlab/src/server/GitLabCli.test.ts`
- `packages/source-control-gitlab/src/server/GitLabCli.ts`
- `packages/source-control-gitlab/src/server/GitLabIssueTracker.ts`
- `pnpm-lock.yaml`

### [1599a30e](https://github.com/pingdotgg/t3code/commit/1599a30e0fb41f7a1d0aefd578127e1d48db0814) — fix(server): say when a provider cancels a turn on its own (#63718)

**Excluded.** Provider-originated cancellation changes checkpoint capture, provider turn start and execution lifecycle atop earlier omitted recovery/replay work. Preserve fork stop/cancel and checkpoint semantics until self-cancel and replay/restore tests pass.

- `apps/server/src/orchestration-v2/CheckpointCaptureService.test.ts`
- `apps/server/src/orchestration-v2/CheckpointCaptureService.ts`
- `apps/server/src/orchestration-v2/ProviderTurnStartService.ts`
- `apps/server/src/orchestration-v2/RunExecutionService.ts`
- `packages/client-runtime/src/contractLabels.ts`
- `packages/client-runtime/src/work-log/threadFeed.ts`

### Adapted and overlap-preserving changes

- [c49780ad](https://github.com/pingdotgg/t3code/commit/c49780ad1bd1407be3cd49cf226a78c4bf06dab1): preserve custom SSH usernames using the existing stricter single-token shell grammar and known-GitHub validation, with explicit option/injection and malformed-URL regressions.
- [580d12e2](https://github.com/pingdotgg/t3code/commit/580d12e2c): replay the independent desktop terminal shortcut change in ChatView over retained queue/linked-route behavior.
- [e5eb5ff6](https://github.com/pingdotgg/t3code/commit/e5eb5ff68030e0d8defffd251f92143ce4cd7d65): replay only the version release-link translation changes over held catalog updates; keep the tracing source unchanged, rather than importing an unnecessary telemetry refactor. The existing configured release-repository URL helper remains the source.
- [211dc9b4](https://github.com/pingdotgg/t3code/commit/211dc9b4538535818d03b5cf9a2146b847357d2f): integrate AGY quoted slash-command neutralization without changing quota or account-reset behavior. Added a regression proving that generated citation fields become inert while file paths, URLs and authored comments remain unchanged.

All remaining commits in this pinned range are scoped integrations. No new telemetry, quota reset logic, peer authorization, native selection changes, or queued-run interruption is included. Native and hosted CI validation remain required.

## Range 6 — 40 commits after `4f52049cd197d98b76f2fe79dfbdc0837bec362b` through `9a10f948dd1e0bdd5f146da49907ff94745ee04d`

This genuine ancestry merge retains the following withheld source changes, not represented as implemented.

### [060575cd](https://github.com/pingdotgg/t3code/commit/060575cdd03e20432a004347a04974946fa2659b) — fix(web): keep drafts that start with a heading when dictating after select all (#60865)

**Excluded.** The dictation correction introduces an append-boundary callback across the rich-text editor, voice controller and composer. It conflicts with the fork's rich-text/voice controller and earlier retained offline dictation and citation semantics. Preserve existing draft text, native input and voice insertion until the exact heading/selection, CJK and async transcript tests are in place.

- `apps/web/src/components/ComposerPromptEditorTiptap.tsx`
- `apps/web/src/components/chat/ChatComposer.tsx`
- `apps/web/src/speech/useEnvironmentSpeechInput.ts`
- `apps/web/src/speech/voiceInputSession.ts`
- `packages/client-runtime/src/composerEditor/richText.ts`
- `packages/client-runtime/src/composerEditor/richTextDoc.ts`
- `packages/client-runtime/src/voice-input/controller.ts`

### [ab7cff12](https://github.com/pingdotgg/t3code/commit/ab7cff1286839847661aff0dde9e07fbff8ef46d) — fix(mobile): the work row and pill count every running agent, like the Agents sheet (#59549)

**Excluded.** The proposed whole-thread active-agent counts span both mobile clients, thread families, work log rows and shared agent state, overlapping the fork's manually ordered groups, active-thread subscriptions and earlier held connection replacement. Preserve existing grouping/order and count semantics pending targeted cross-client and background-agent fixtures.

- `apps/mobile-nitro/src/features/thread/ThreadAgentsScreen.tsx`
- `apps/mobile-nitro/src/features/thread/ThreadScreen.tsx`
- `apps/mobile-nitro/src/features/thread/Timeline.tsx`
- `apps/mobile-nitro/src/state/threads.ts`
- `apps/mobile/src/features/threads/ThreadDetailScreen.tsx`
- `apps/mobile/src/features/threads/ThreadFeed.tsx`
- `apps/mobile/src/features/threads/floating-working-control.tsx`
- `apps/mobile/src/state/threads.ts`
- `packages/client-runtime/src/state/threadFamilies.ts`
- `packages/client-runtime/src/state/threadSubagents.ts`
- `packages/client-runtime/src/work-log/threadFeed.ts`

### [aa1a90aa](https://github.com/pingdotgg/t3code/commit/aa1a90aa1572748b592c4abd5fd3469394dc80b3) — fix(attachments): explain voice upload failures and how to retry (#61151)

**Excluded.** Voice-attachment retry/error-state changes span both composers, server upload handling, client attachment state and translation catalogs, and depend on earlier retained share/draft transfer caps. Preserve the fork's explicit destination upload, draft ownership and retry rules pending native attachment/voice transfer and cancellation tests.

- `apps/mobile-nitro/src/features/thread/Composer.tsx`
- `apps/mobile-nitro/src/state/composerAttachments.ts`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/mobile/src/lib/attachmentUpload.test.ts`
- `apps/mobile/src/lib/attachmentUpload.ts`
- `apps/mobile/src/lib/composerAttachmentUploadQueue.ts`
- `apps/mobile/src/state/composer-attachment-uploads.test.ts`
- `apps/server/src/assets/AttachmentUpload.ts`
- `apps/server/src/http.ts`
- `apps/web/src/components/chat/chatViewSend.ts`
- `apps/web/src/components/composerContextPresentation.tsx`
- `apps/web/src/i18n/translations/de.json`
- `apps/web/src/i18n/translations/en.json`
- `apps/web/src/i18n/translations/es.json`
- `apps/web/src/i18n/translations/fr.json`
- `apps/web/src/i18n/translations/ja.json`
- `apps/web/src/i18n/translations/ko.json`
- `apps/web/src/i18n/translations/pl.json`
- `apps/web/src/i18n/translations/pt-BR.json`
- `apps/web/src/i18n/translations/ru.json`
- `apps/web/src/i18n/translations/sv.json`
- `apps/web/src/i18n/translations/zh.json`
- `apps/web/src/lib/attachmentUploadQueue.ts`
- `packages/client-runtime/src/state/attachmentUploads.ts`

### [3817740c](https://github.com/pingdotgg/t3code/commit/3817740cef69458c94b0188c819595481f914817) — fix(mobile): unsent tasks no longer send while you delete them (#64207)

**Excluded.** The multi-client pending-task deletion change alters the Nitro public hold/remove API and attachment disposal, and the RN confirmation/creation lifecycle. Existing fork permission tests cover checkout deletion and reconnect confirmation. No focused Nitro outbox test exists here; retain the previously tested cross-client delivery and attachment deletion semantics pending exact duplicate-confirmation, already-sent, in-flight and stale-shell tests.

- `apps/mobile-nitro/src/features/home/PendingTaskRow.tsx`
- `apps/mobile-nitro/src/state/threadOutbox.ts`
- `apps/mobile/src/features/home/usePendingTaskListActions.ts`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/mobile/src/state/pending-thread-creation.ts`
- `apps/mobile/src/state/threadOutboxDelivery.ts`

### [c41eea9e](https://github.com/pingdotgg/t3code/commit/c41eea9e79ae4cfe52145e12aec61e3dee5b8b60) — fix(mobile): keep raised and lowered numbers distinct in chat Markdown (#61628)

**Excluded.** The subscript/superscript rendering change overlaps the previously retained native Markdown parser/offset rewrite and conflicts with existing mobile document parsing. Preserve selected-text/citation offset behavior until native selection, Markdown and cross-client rendering can be demonstrated.

- `apps/mobile-nitro/src/features/markdown/markdownDocument.test.ts`
- `apps/mobile-nitro/src/features/markdown/markdownDocument.ts`
- `apps/mobile/src/lib/markdownDetails.ts`
- `apps/mobile/src/lib/markdownDocument.ts`
- `apps/mobile/src/lib/markdownHtml.test.ts`
- `packages/shared/src/markdownLinks.ts`

### [37c46bf5](https://github.com/pingdotgg/t3code/commit/37c46bf5a0e7796e465080a1c13e2fe84b0a3e96) — fix(acp): keep the selected provider when picking a model (#61289)

**Excluded.** The ACP provider-preserving option restore changes both model pickers, draft/project/scheduled-task settings and shared selection normalization. The fork has custom model selection/ordering and multi-account behavior; retain it pending exact picker/provider identity tests across RN, Nitro and desktop.

- `apps/mobile-nitro/src/features/modelPicker/ModelPicker.tsx`
- `apps/mobile/src/features/threads/ThreadSettingsSheet.tsx`
- `apps/mobile/src/features/threads/new-task-flow-provider.tsx`
- `apps/mobile/src/lib/modelOptions.ts`
- `apps/web/src/components/chat/ComposerFooterControls.tsx`
- `apps/web/src/components/chat/useComposerSelection.ts`
- `apps/web/src/components/settings/ProjectDefaultsSettings.tsx`
- `apps/web/src/components/settings/ScheduledTasksSettings.tsx`
- `apps/web/src/components/settings/SettingsPanels.tsx`
- `apps/web/src/components/settings/SourceControlWritingSettings.tsx`
- `apps/web/src/components/settings/TextGeneratorsSettings.tsx`
- `apps/web/src/components/settings/VoiceSettingsPanel.tsx`
- `packages/shared/src/model.ts`

### [ceaa2221](https://github.com/pingdotgg/t3code/commit/ceaa222177fa84c88ac385bc206517abb8f05268) — fix(client-runtime): a late T3 Connect list no longer marks an online machine as failed (#64480)

**Excluded.** The T3 Connect discovery status change relies on earlier held linked-connection and adoption lifecycle work. Preserve fork connection identity/route policy and revisit with late-discovery, disconnect and authorization-revocation fixtures.

- `packages/client-runtime/src/relay/discovery.ts`

### [8b49649c](https://github.com/pingdotgg/t3code/commit/8b49649c74331f99dd1c8ce2c579d9eccecdfebc) — fix(test): DesktopBackendRecovery skips where Vite+ file tracking hides executables (#69743)

**Excluded.** The Linux test skip is narrowly keyed to fspy_preload_* in a child readlink of the runner process's executable, but this environment could not demonstrate that kernel condition or raw desktop execution. Keep the existing test mandatory rather than accepting a new skip before the workaround is verified.

- `apps/desktop/src/backend/DesktopBackendRecovery.test.ts`

### [bfe8cb91](https://github.com/pingdotgg/t3code/commit/bfe8cb91384001fdb93e5fa5a2812b397bbe0996) — fix(client-runtime): updated machines stay connected and reordered routes are tried first (#64027)

**Excluded.** The connection replacement route-order change depends on earlier held LAN, linked identity and replacement connection semantics. Preserve existing route ownership, authorization and reconnect behavior until exact revocation/reorder and thread continuity tests pass.

- `packages/client-runtime/src/connection/outdatedHostUpdate.ts`
- `packages/client-runtime/src/connection/registry.ts`

### [014a66a2](https://github.com/pingdotgg/t3code/commit/014a66a2f981e63f012103ceb47665749a054830) — fix(web,mobile): a slower linked server's best search matches are no longer listed last (#63734)

**Excluded.** Global search scoring changes across both mobile clients, desktop palette, shared thread-search and asynchronous query state overlap retained subscription and traffic behavior. Preserve the current fork route ordering, permissions and background traffic controls pending cross-server cancellation, stale result and scope tests.

- `apps/mobile-nitro/src/features/home/HomeScreen.tsx`
- `apps/mobile-nitro/src/features/keyboard/CommandPalette.tsx`
- `apps/mobile-nitro/src/state/threadList.ts`
- `apps/mobile-nitro/src/ui/Pressable.tsx`
- `apps/mobile/src/features/home/HomeScreen.tsx`
- `apps/mobile/src/features/keyboard/CommandPalette.tsx`
- `apps/mobile/src/features/threads/ThreadNavigationSidebar.tsx`
- `apps/mobile/src/state/queries.debounce.test.tsx`
- `apps/mobile/src/state/queries.ts`
- `apps/web/src/components/CommandPalette.tsx`
- `apps/web/src/components/CommandPaletteResults.tsx`
- `apps/web/src/components/CommandPaletteThreadItems.tsx`
- `apps/web/src/components/Sidebar.tsx`
- `apps/web/src/components/sidebar/SidebarSearchResults.tsx`
- `apps/web/src/state/queries.ts`
- `packages/client-runtime/src/state/threadSearch.ts`

### [617ac6a8](https://github.com/pingdotgg/t3code/commit/617ac6a80983eed6d794a86b898451e1d304e9ab) — fix(mobile): agents panel and image links keep working after a sheet is swiped away (#64475)

**Excluded.** The iOS native stack/sheet lifecycle change is intertwined with previously held mobile navigation/input and selection work. Retain the current native navigation code pending actual sheet swipe/dismiss/reopen and text-selection fixtures.

- `apps/mobile/src/features/layout/createWorkspaceStackNavigator.ios.tsx`
- `apps/mobile/src/native/createV5StackNavigator.ios.tsx`

### [1d968389](https://github.com/pingdotgg/t3code/commit/1d96838967fcbb6eadfdd9503b9c0b40a034b8ad) — fix(mobile): keep the cursor after text typed into an accepted prompt (#64897)

**Excluded.** The accepted-prompt cursor change overlaps the fork's custom native composer, secure-paste quarantine and prior held native input race. Preserve current owner/revision guards until actual native cursor/IME tests prove the adaptation.

- `apps/mobile-nitro/src/features/thread/Composer.tsx`
- `apps/mobile/src/features/threads/ThreadComposer.tsx`

### [9aaab4ab](https://github.com/pingdotgg/t3code/commit/9aaab4abe1fda044f5bf73fc3609fa972f58f6dd) — fix(mobile): picking /fork while a paste is still copying no longer forks without it (#64785)

**Excluded.** The mobile /fork /paste-copy interaction changes both native composers and command menu behavior atop retained attachment/draft transfer code. Preserve the fork's existing in-flight paste, destination upload and queued-navigation safety pending native delayed-paste and fork/cancel tests.

- `apps/mobile-nitro/src/features/thread/Composer.tsx`
- `apps/mobile/src/features/threads/ThreadComposer.tsx`
- `apps/mobile/src/features/threads/use-composer-command-menu.select.test.tsx`
- `apps/mobile/src/features/threads/use-composer-command-menu.ts`

### [d50d40c8](https://github.com/pingdotgg/t3code/commit/d50d40c85db826affcd7ae18193d8a83974bd1aa) — fix(server): remove abandoned atomic-write temp folders at startup (#62309)

**Excluded.** Startup cleanup expands stale atomic-write directory removal into state and provider cache folders. The one-hour age and regular-file/nonrecursive checks are narrow but no cross-process live-writer lock exists, so an active paused writer may still lose its working file; preserve existing cleanup scope pending a paused/concurrent writer regression.

- `apps/server/src/config.ts`
- `apps/server/src/usage/UsageService.test.ts`
- `apps/server/src/usage/UsageService.ts`
- `packages/shared/src/atomicWrite.test.ts`
- `packages/shared/src/atomicWrite.ts`

### [9a10f948](https://github.com/pingdotgg/t3code/commit/9a10f948dd1e0bdd5f146da49907ff94745ee04d) — fix(mobile): a draft with a saved secret stays on the machine that saved it (#63738)

**Excluded.** The fork intentionally replaced upstream useSecurePastedKeys.ts with useForkSecurePastedKeys.ts (owner/page/reset-generation guards and native editor quarantine), plus a separate ComposerAddSecretSheet store path. Do not resurrect the omitted hook or reuse a shared boolean import lock across unrelated share/draft operations. Revisit with a dedicated machine-bound secret save hold covering both fork intake paths and delayed-store/retarget/cancel tests.

- `apps/mobile/src/components/ComposerToolbar.tsx`
- `apps/mobile/src/features/threads/ComposerAddSecretSheet.tsx`
- `apps/mobile/src/features/threads/DraftEnvironmentControl.tsx`
- `apps/mobile/src/features/threads/NewTaskDraftScreen.tsx`
- `apps/mobile/src/features/threads/NewTaskRouteScreen.tsx`
- `apps/mobile/src/features/threads/ThreadComposer.tsx`
- `apps/mobile/src/features/threads/new-task-flow-provider.test.tsx`
- `apps/mobile/src/features/threads/new-task-flow-provider.tsx`
- `apps/mobile/src/features/threads/useSecurePastedKeys.ts`
- `apps/mobile/src/state/use-composer-drafts.test.ts`
- `apps/mobile/src/state/use-composer-drafts.ts`

### Adapted and overlap-preserving changes

- [7fcbe835](https://github.com/pingdotgg/t3code/commit/7fcbe835): add forge-specific change-request sigils (GitLab !), retaining the existing fork provider-name implementation rather than importing an unrelated previously omitted helper.
- [7574cfb3](https://github.com/pingdotgg/t3code/commit/7574cfb3): add send-to-user generated text as an exact jump target, keeping fork answered-question rows addressable.
- [4e19b986](https://github.com/pingdotgg/t3code/commit/4e19b986): preserve fork backend/runtime layers while supplying the same desktop lifecycle quit state to backend shutdown and desktop startup.
- [77433707](https://github.com/pingdotgg/t3code/commit/77433707): replay the independent acknowledged-message dispatch lock with its exact duplicate-edit regression, excluding the broader pending-task deletion rewrite.
- [8dbc390e](https://github.com/pingdotgg/t3code/commit/8dbc390e) and [cff465b0](https://github.com/pingdotgg/t3code/commit/cff465b0): replay exact catalog corrections over retained voice/secret/queue catalog changes. Refused Settle still checks the same blockers; remove only the thread-ID prefix and localize the error.
- [7826a9fb](https://github.com/pingdotgg/t3code/commit/7826a9fb): integrate palette copy with existing prompt-link import, keybindings and fork active-thread behavior; preserve existing shortcut documentation and search text copy.
- [1a667ad0](https://github.com/pingdotgg/t3code/commit/1a667ad00f1216f29f24f9b2176e71d31152d59f): adapt literal native folder picker path preservation to the fork's stricter registration and comparison semantics; add relative/absolute/dot-segment tests and retain rejection of unrepresentable registered folder paths.
- [8cb3213f](https://github.com/pingdotgg/t3code/commit/8cb3213f): replay gallery swiping independently of held mobile-agent count changes, using the same scoped resource resolution for each image.

All remaining commits in this pinned range are scoped integrations. No new quota reset logic, peer grants, telemetry, native selection rewrites, test skip or broadened deletion behavior is included. Full hosted and native tests remain required.

## Range 7 — 326960c5 through 44fe72a6 (51 commits)

### [63ff3f04](https://github.com/pingdotgg/t3code/commit/63ff3f041b51437643278ef9091dd22117f8233a) — fix(opencode): ignore late subagent history after the parent unloads (#66017)

**Excluded.** OpenCode late subagent history depends on held history recovery/replay and model discovery. Preserve the current adapter.

- `packages/provider-opencode/src/server/v2/adapter.ts`

### [ccb36da2](https://github.com/pingdotgg/t3code/commit/ccb36da29a00c5a8ae1b4bf7355655cd8b016ee3) — fix(server): the T3 Connect error stays while cloudflared restarts (#69681)

**Excluded.** Connect cloudflared restart reachability and guest renewal tests depend on retained LAN/adopted-route behavior. Preserve current security and routing pending integrated reachability tests.

- `apps/server/src/cloud/ConnectReachability.test.ts`
- `apps/server/src/cloud/ConnectReachability.ts`
- `apps/server/src/cloud/ConnectRenewal.test.ts`
- `apps/server/src/cloud/ManagedEndpointRuntime.ts`
- `apps/server/src/guest/GuestShareService.test.ts`
- `apps/server/src/guest/http.test.ts`

### [38d1bbcc](https://github.com/pingdotgg/t3code/commit/38d1bbcc20b6d1e5377eae0a989a55f7c2b00f39) — perf(web): moving through composer suggestions re-renders two rows, not the composer (#69469)

**Excluded.** Broad composer suggestion performance rewrite overlaps the fork's keyboard/selection, rich text and skill dispatch. Preserve current composer controls pending real browser and native tests.

- `apps/web/src/components/ChatView.browser.test.tsx`
- `apps/web/src/components/chat/ChatComposer.tsx`
- `apps/web/src/components/chat/ComposerCommandMenu.browser.test.tsx`
- `apps/web/src/components/chat/ComposerCommandMenu.tsx`
- `apps/web/src/components/chat/composerCommandKey.test.ts`
- `apps/web/src/components/chat/composerCommandKey.ts`
- `apps/web/src/components/chat/composerMenuHighlight.ts`

### [ff53a344](https://github.com/pingdotgg/t3code/commit/ff53a3445cbe14e48e01f7d4af62a913f9881968) — fix(server): cancelling an approval says you stopped the turn (#69705)

**Excluded.** Approval cancellation reasons change ProviderTurnStartService runtime and history, overlapping prior held recovery. Preserve approval and stop behavior pending exact replay tests.

- `apps/server/src/orchestration-v2/ProviderTurnStartService.ts`

### [78a0b429](https://github.com/pingdotgg/t3code/commit/78a0b429f38b43372cb7710f38359ffaddbe212f) — fix(work-log): edits stopped before approval no longer count as changed files (#69781)

**Excluded.** Cross-provider stopped-before-approval tool execution marker and work-log count change overlaps existing Claude/OpenCode tests and lifecycle. Preserve tool approval/stop/account behavior until validated against all affected harnesses.

- `apps/server/src/orchestration-v2/Adapters/AcpAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`
- `apps/server/src/orchestration-v2/Adapters/CodexAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/CodexAdapter.ts`
- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/client-runtime/src/work-log/presentation.test.ts`
- `packages/client-runtime/src/work-log/presentation.ts`
- `packages/contracts/src/orchestrationV2.ts`
- `packages/provider-acp/src/server/adapter.ts`
- `packages/provider-copilot/src/server/adapter.test.ts`
- `packages/provider-copilot/src/server/adapter.ts`
- `packages/provider-copilot/src/server/projection.ts`
- `packages/provider-muse/src/server/adapter.test.ts`
- `packages/provider-muse/src/server/adapter.ts`
- `packages/provider-opencode/src/server/adapter.test.ts`
- `packages/provider-opencode/src/server/adapter.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`
- `packages/provider-pi/src/server/adapter.test.ts`
- `packages/provider-pi/src/server/adapter.ts`

### [ed3d308c](https://github.com/pingdotgg/t3code/commit/ed3d308cad8e17aa75325875efe7231ef611dad6) — docs(faq): bring back Theo's multi-account answer and setup guide (#69806)

**Excluded.** Upstream multi-account documentation differs from the fork's custom account and quota settings; preserve current documentation.

- `docs/user/faq.md`

### [38a982f3](https://github.com/pingdotgg/t3code/commit/38a982f393139fd1a0a785ae6274799f137cb581) — docs(agents): ask Theo before rewriting Theo's copy (#69808)

**Excluded.** Upstream AGENTS instructions do not replace the fork's own contribution policy.

- `AGENTS.md`

### [7608dba4](https://github.com/pingdotgg/t3code/commit/7608dba4dd45a6adcdacaf9dd9fd4c1aa0d798d6) — fix(server): heavily edited UTF-16 files no longer show as binary in review (#69804)

**Excluded.** This would resurrect the intentionally omitted UTF-16 synthetic diff helper alongside fork GBK/CP949 review and staged-patch logic. Preserve current review/staging behavior pending exact encoding and staged-path tests.

- `apps/server/src/vcs/GitVcsDriverCore.test.ts`
- `apps/server/src/vcs/utf16ReviewDiff.ts`

### [b93242ba](https://github.com/pingdotgg/t3code/commit/b93242ba7f989b2f535a4acc9c00c5d8590f363c) — perf(mobile-nitro): avoid parsing the same file paths twice while streaming (#69505)

**Excluded.** Nitro Markdown file-path parsing overlaps held native selection and rendered offset work. Preserve existing native selection path.

- `apps/mobile-nitro/src/features/markdown/markdownDocument.ts`

### [e452f332](https://github.com/pingdotgg/t3code/commit/e452f332a6ecceeed7722b742d2c8ec0f8f61da2) — fix(mobile-nitro): iOS chat list no longer crashes when a chat arrives during a rotation (#69779)

**Excluded.** iOS rotation patch changes pinned Nitro dependency and native input lifecycle; preserve current signed dependency and require native rotation tests.

- `patches/nitro-ui-renderer@0.6.1.patch`
- `pnpm-lock.yaml`

### [d367c452](https://github.com/pingdotgg/t3code/commit/d367c452072ab371f2734c9ec26d221a80097b0e) — fix(clients): editing another queued message no longer discards the open edit (#69525)

**Excluded.** Cross-client queue-edit changes overlap existing fork composer/draft permissions and acknowledged-message duplicate-delivery lock. Preserve until native queue regression tests pass.

- `apps/mobile-nitro/src/features/thread/QueueSheet.tsx`
- `apps/mobile-nitro/src/state/composerDrafts.test.ts`
- `apps/mobile-nitro/src/state/threadRun.ts`
- `apps/mobile/src/features/threads/ThreadQueueControl.tsx`
- `apps/mobile/src/features/threads/threadQueueControlPresentation.ts`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/mobile/src/state/queued-run-edit.test.ts`
- `apps/mobile/src/state/queued-run-edit.ts`
- `apps/web/src/components/ChatView.tsx`
- `apps/web/src/components/chat/QueuedRunsControl.tsx`
- `apps/web/src/components/chat/useQueuedRunEdit.browser.test.tsx`
- `apps/web/src/components/chat/useQueuedRunEdit.ts`
- `apps/web/src/i18n/translations/de.json`
- `apps/web/src/i18n/translations/en.json`
- `apps/web/src/i18n/translations/es.json`
- `apps/web/src/i18n/translations/fr.json`
- `apps/web/src/i18n/translations/ja.json`
- `apps/web/src/i18n/translations/ko.json`
- `apps/web/src/i18n/translations/pl.json`
- `apps/web/src/i18n/translations/pt-BR.json`
- `apps/web/src/i18n/translations/ru.json`
- `apps/web/src/i18n/translations/sv.json`
- `apps/web/src/i18n/translations/zh.json`
- `packages/client-runtime/src/queuedRunEdit.ts`

### [2ec2d48e](https://github.com/pingdotgg/t3code/commit/2ec2d48e012ec9a50c4168c7f9b9ed60f1fa0f7e) — fix(clients): warn when a composer draft cannot be saved (#69828)

**Excluded.** Draft persistence warnings span client state, editor lifecycle and storage. Preserve the existing no-precommit transfer and relaunch/cancellation guarantees pending targeted failure tests.

- `apps/mobile-nitro/src/state/composerDrafts.test.ts`
- `apps/mobile-nitro/src/state/composerDrafts.ts`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/mobile/src/state/use-composer-drafts.test.ts`
- `apps/mobile/src/state/use-composer-drafts.ts`
- `apps/web/src/composerDraftStore.test.ts`
- `apps/web/src/composerDraftStore.ts`
- `apps/web/src/i18n/translations/de.json`
- `apps/web/src/i18n/translations/en.json`
- `apps/web/src/i18n/translations/es.json`
- `apps/web/src/i18n/translations/fr.json`
- `apps/web/src/i18n/translations/ja.json`
- `apps/web/src/i18n/translations/ko.json`
- `apps/web/src/i18n/translations/pl.json`
- `apps/web/src/i18n/translations/pt-BR.json`
- `apps/web/src/i18n/translations/ru.json`
- `apps/web/src/i18n/translations/sv.json`
- `apps/web/src/i18n/translations/zh.json`
- `apps/web/src/lib/storage.ts`
- `packages/client-runtime/src/state/savedDrafts.ts`

### [fa49e6d4](https://github.com/pingdotgg/t3code/commit/fa49e6d4df7ce362b17f4eff706cd555fcd302a9) — fix(wrapped): the peak spend day is your day, not the UTC day (#69541)

**Excluded.** Wrapped introduces new quarter-hour per-thread spend data across machines and cache changes. Preserve current data scope pending owner authorization and timezone/deduplication tests.

- `apps/server/src/wrapped/WrappedService.ts`
- `packages/client-runtime/src/state/server.ts`
- `packages/client-runtime/src/state/wrapped.ts`
- `packages/contracts/src/wrapped.ts`
- `packages/shared/src/wrappedReport.ts`

### [297ea0ff](https://github.com/pingdotgg/t3code/commit/297ea0ff8400d95e989ef31d47ffa0065101bc49) — fix(mobile-nitro): keep a file attached to an unsent message after a relaunch (#69840)

**Excluded.** Nitro attachment relaunch changes existing fork share and attachment state. Preserve no-precommit destination upload and machine-bound draft safety pending native tests.

- `apps/mobile-nitro/src/state/composerAttachments.test.ts`
- `apps/mobile-nitro/src/state/composerAttachments.ts`
- `apps/mobile-nitro/src/state/composerDrafts.ts`
- `apps/mobile-nitro/src/state/newChat.ts`

### [f5923bde](https://github.com/pingdotgg/t3code/commit/f5923bdea434ba6f1637f0c27a3c5b6e8722e0bd) — fix(claude): resend a message a restart cut off before Claude stored it (#69518)

**Excluded.** Claude restart resend changes turn identity and stored-prompt detection and may duplicate a send; retain current replay/recovery behavior pending exact restart tests.

- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`

### [c92749f9](https://github.com/pingdotgg/t3code/commit/c92749f97613f95ccf15ae9d0fda97b3e9fdb8d2) — fix(mobile-nitro): show a message sent by another agent as a folded Agent bubble (#69854)

**Excluded.** Nitro folded agent bubble resolves another environment's sender shell and links navigation; preserve existing native selection and remote traffic/access behavior pending authorization tests.

- `apps/mobile-nitro/src/features/thread/Timeline.tsx`

### [b2add2d6](https://github.com/pingdotgg/t3code/commit/b2add2d6196ea1ac184850b5da195ee149675ffb) — fix(claude): idle threads compact again after a background report behind your message (#69726)

**Excluded.** Claude idle compaction trigger changes overlap the fork's explicit idle-mode behavior and held quota recovery. Preserve existing idle compaction.

- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`

### [4639b40e](https://github.com/pingdotgg/t3code/commit/4639b40e62ac98316009cc7e1165596d62ee9c88) — fix(server): T3 Connect shows why its TCP check on port 7844 failed (#69577)

**Excluded.** Diagnostic TCP error reporting depends on previously held Connect reachability changes; isolated overlay does not apply to the existing test model. Preserve current diagnostics pending a separate integrated no-new-probe test.

- `apps/server/src/cloud/ConnectReachability.test.ts`
- `apps/server/src/cloud/ConnectReachability.ts`

### [cc335103](https://github.com/pingdotgg/t3code/commit/cc335103e6ee41e146f37a293ce0b231f1c47d6c) — fix(server): answering the chat's question no longer quotes an unrelated scheduled run (#63793)

**Excluded.** Scheduled-run answer quotation overlaps retained ProviderTurnStartService stop/recovery and scheduled-task lifecycle. Preserve current quote behavior until exact role/replay tests.

- `apps/server/src/orchestration-v2/ProviderTurnStartService.ts`
- `apps/server/stories/ProviderSwitch.story.ts`

### [1dbdf0ec](https://github.com/pingdotgg/t3code/commit/1dbdf0ecb34492a1ce0e1a8275990ce4b006fa38) — fix(server): suggest the child thread for a delegate id without its thread: prefix (#65355)

**Excluded.** Expanded delegate-ID lookup checks candidate thread shell and deleted status without a demonstrated equivalent candidate authorization check. Do not broaden thread existence disclosure.

- `apps/server/src/mcp/threadAccess.test.ts`
- `apps/server/src/mcp/threadAccess.ts`

### Adapted and overlap-preserving changes

- [152c1347](https://github.com/pingdotgg/t3code/commit/152c1347): correct file-system block-size accounting without relaxing missing-space treatment or importing managed release cleanup.
- [25e684d6](https://github.com/pingdotgg/t3code/commit/25e684d6): authenticated operator-only Read Aloud stream cancellation; media tokens remain listen-only, regression covers unauthorized, read-only and operator callers.
- [e43b2b65](https://github.com/pingdotgg/t3code/commit/e43b2b65): replay only the configured Claude token diagnostic and fake SDK support; no token value access, login or recovery change.
- [c351a334](https://github.com/pingdotgg/t3code/commit/c351a334): correct read-toggle shortcut hint, keeping fork thread action menu and cache policy state.
- [c3daf22a](https://github.com/pingdotgg/t3code/commit/c3daf22a): extend the fork's native picked-path guard to Windows literal whitespace and normalized dot segments; preserve typed path handling and picker opening.
- [a8786426](https://github.com/pingdotgg/t3code/commit/a8786426): replay exact failure text presentation correction without changing tool approval or file counts.
- [d5ce5eac](https://github.com/pingdotgg/t3code/commit/d5ce5eac): stop transcript discovery when the existing usage scan is canceled; test rejects a canceled listing. This does not add quota recovery or auto-resume.
- [ddc3d933](https://github.com/pingdotgg/t3code/commit/ddc3d933): add only rules and contributors to the stricter fork GitHub route allowlist and test reserved/encoded path owners.
- [462b6874](https://github.com/pingdotgg/t3code/commit/462b6874): preserve the fork's long provider-name layout test while adding upstream Shift+Enter and repeated/modified key tests.

All remaining commits in this pinned range are scoped integrations. No new quota reset logic, peer grants, telemetry, native selection rewrites, test skip or broadened deletion behavior is included. Full hosted and native tests remain required.

## Range 8 — c721598b through 8a83e72a (5 commits)

### [8a83e72a](https://github.com/pingdotgg/t3code/commit/8a83e72a301bfcc070c708da5d277bbee7fee4bd) — fix(ci): catch co-author lines GitHub would ignore before merge (#69893)

**Excluded.** This introduces a new PR-wide GitHub commit comparison and workflow validation gate with its own attribution policy. Preserve the existing fork CI gate and contribution rules until separately reviewed and authorized; the source commit's actual authorship and history remain in the genuine merge ancestry.

- `.github/scripts/co-author-credit.mjs`
- `.github/workflows/ci.yml`
- `AGENTS.md`

### Adapted changes

- [c721598b](https://github.com/pingdotgg/t3code/commit/c721598b4051ad7b1cdb71907163d03c26021eb): prevent thread switch while an IME word is unfinished without changing fork shortcut dispatch.
- [c5cc5fa0](https://github.com/pingdotgg/t3code/commit/c5cc5fa083720543ce3032ce335a764ec6f30c0d): check only visible, non-inert open/closing modal dialog and sheet layers, ignoring hidden mounted layers; preserve existing composer/citation routing, targeted editors, voice setup and ability to stop.
- [63fcb348](https://github.com/pingdotgg/t3code/commit/63fcb34831897dc18e0d0fe96d60afc0be77e37e): use a narrow Enter-only step helper in the existing Find bar, leaving Mod+G solely with the fork's current global chat shortcut. Regression tests cover both.
- [3fb7fadb](https://github.com/pingdotgg/t3code/commit/3fb7fadb643d58de523cb08481f8dc1783f8517e): show already-known read-only list identity while an authorized connected same-issue detail read is pending. Require matching environment/project/tracker/host/scope/key; suppress the preview on an error or missing read permission and never pass it to write routes. Detail access checks and remote requests are unchanged.

Full hosted browser and native tests are required; no new native input or permission behavior is introduced.

### Correction rebind for the combined follow-up

Retain the corrected Range 3 Snapshot hold and native Git checkout-layout behavior. Later desktop signal lifecycle and macOS stray-mouse fixes, terminal menu action, pop-out middle-paste suppression and project picker regressions remain independent, without restoring the held Snapshot routing.

## Range 9 — 30bad5c4 through 637d006f (5 commits)

### [61b7d48f](https://github.com/pingdotgg/t3code/commit/61b7d48f6fa7720ddc9b5b3ce9716e90201f3719) — fix(acp): /compact no longer fails when a harness lists its commands late (#69576)

**Excluded.** This would send /compact when the target harness has not yet advertised commands, and changes compaction-completion recognition. Preserve fork provider/idle compaction and paused quota lifecycle; revisit with exact per-harness command-arrival and compaction lifecycle tests.

- `apps/server/src/orchestration-v2/Adapters/AcpAdapter.test.ts`
- `packages/provider-acp/src/server/adapter.ts`

### [16cb9e2d](https://github.com/pingdotgg/t3code/commit/16cb9e2d4e5d6d4f881e6c5f2c520eafb67162b6) — fix(server): wake snoozed threads when background work needs user action (#69619)

**Excluded.** The upstream groupWakeTime helper is absent in the retained fork; the fork has its own existing inline group snooze and user-action checks. Broadening the shared snoozed predicate also changes auto-settlement candidates: a non-awaited command/monitor that needs user action may otherwise become eligible for settling. Preserve existing snooze, settlement and held lifecycle semantics pending a dedicated exact regression proving visibility without unintended auto-settle or auto-send.

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/ThreadSettlementService.test.ts`

### [637d006f](https://github.com/pingdotgg/t3code/commit/637d006fa9cb5df7799236fb4254ef41c8a5e06c) — fix(web): a queued message keeps its agent when edited while another starts (#69900)

**Excluded.** This relaxes the provider handoff gate while a queued message is edited, assuming queue/provider handoff behavior retained from prior upstream changes. The fork intentionally held broader queued-edit changes and preserves the acknowledged-dispatch lock, existing ownership and provider selection. Revisit with exact concurrent-start/edit/send and provider identity tests.

- `apps/web/src/components/ChatView.tsx`

The two remaining exact upstream fixes are scoped: [30bad5c4](https://github.com/pingdotgg/t3code/commit/30bad5c4) memoizes PR Timeline/Code tab renders while retaining current permission, navigation, comment and review handlers; [5a80220f](https://github.com/pingdotgg/t3code/commit/5a80220f) sends a leading pasted block comment as literal Claude steering text, with the existing slash-command and path regression extended. No new quota, compaction, snooze, settlement, queue or permission behavior is introduced. Full hosted browser and adapter tests are required.

### Compatible extension through 71f01202 (one commit)

[71f01202](https://github.com/pingdotgg/t3code/commit/71f01202c25075e4283c1c88655407c9c217c127) runs the pinned agent-device CLI in its existing launcher process. The fork uses the same prior three device shim files; the command rejection, required config/session, connection preflight and credential stripping remain unchanged. Exact pinned CLI offline help/version parity and synthetic bound arguments, exit and signal behavior were verified. Hosted platform tests remain required; no new device access or permission behavior is introduced.

## Range 10 — 8a280c45 through 8666ec0d (13 commits)

### [f00fdfdd](https://github.com/pingdotgg/t3code/commit/f00fdfdd89cd31d163a3d894aa5915e418456b58) — fix(branches): recover failed pages without duplicate loads (#69574)

**Excluded.** The cross-client branch pagination recovery also changes Nitro draft/workspace inference and scheduled-task save behavior. The incoming defaultWorkspaceMode atom and unread-ref handling conflict with the fork reference-worktree controls and retained default workspace function; the RN regression fixture assumes unrelated partial-save semantics. Retain all affected client, picker, and shared VCS files byte-identical; revisit after a coordinated branch-pagination port exercises failed first/next pages, explicit reference worktree selection, environment/project switches, live scheduled task saves and native client tests. The new upstream vcsRef test is omitted with its unintegrated implementation; existing tests are unchanged.

- `apps/mobile-nitro/src/features/intents/intentsRuntime.ts`
- `apps/mobile-nitro/src/features/newChat/NewChatBranchScreen.tsx`
- `apps/mobile-nitro/src/features/newChat/NewChatScreen.tsx`
- `apps/mobile-nitro/src/features/newChat/newChatContext.ts`
- `apps/mobile-nitro/src/features/settings/ScheduledTaskPickers.tsx`
- `apps/mobile-nitro/src/features/settings/ScheduledTasksScreen.tsx`
- `apps/mobile-nitro/src/features/thread/git/GitBranchesScreen.tsx`
- `apps/mobile/src/features/settings/SettingsScheduledTasksRouteScreen.test.tsx`
- `apps/mobile/src/features/settings/SettingsScheduledTasksRouteScreen.tsx`
- `apps/mobile/src/features/threads/NewTaskContextPickerScreens.tsx`
- `apps/mobile/src/features/threads/git/GitBranchesSheet.pagination.test.tsx`
- `apps/mobile/src/features/threads/git/GitBranchesSheet.tsx`
- `apps/mobile/src/state/queries.ts`
- `apps/web/src/components/BranchToolbarBranchSelector.tsx`
- `apps/web/src/components/settings/ScheduledTasksSettings.tsx`
- `apps/web/src/state/queries.filesystem.test.ts`
- `apps/web/src/state/queries.ts`
- `packages/client-runtime/src/state/vcs.ts`
- `packages/client-runtime/src/state/vcsRef.test.ts`
- `packages/client-runtime/src/state/vcsRef.ts`
- `packages/client-runtime/stories/Vcs.story.ts`
- `packages/client-runtime/testkit/story/Vcs.ts`

### [78c70108](https://github.com/pingdotgg/t3code/commit/78c70108a1e4057b0c0e4e988374b2c1683585ff) — fix(server): a parent hears the answer to a message queued behind a linked task (#69643)

**Excluded.** This broadens peer follow-up tracking to unfinished task runs and restarted sends, binds additional tasks to a parent run and requests completionWake always. Preserve existing remote-task ownership, run binding and wake semantics; revisit with exact queue/restart, parent/child credential/identity and duplicate completion delivery tests under the current fork lifecycle and permission checks.

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/peer/RemoteDelegation.test.ts`
- `apps/server/src/peer/RemoteDelegation.ts`

### [0c059058](https://github.com/pingdotgg/t3code/commit/0c059058067ea3d0fe91d0e02e48e39d6f344ab4) — perf(server): collapse EventSink SQLite writes into atomic batches (#69647)

**Excluded.** This changes EventSink, receipt, outbox, projection, metrics and event/position persistence to atomic batches; EventSink conflicts with the fork and the projection touches retained lifecycle behavior. Preserve existing per-event durability, ordering, receipt/outbox and projection semantics byte-identical; revisit with independent exact fork failure-injection tests covering rollback, interruption, replay, receipt/idempotency and fork-specific run state before adopting the broad persistence refactor.

- `apps/server/src/orchestration-v2/CommandReceiptStore.ts`
- `apps/server/src/orchestration-v2/EffectOutbox.ts`
- `apps/server/src/orchestration-v2/EventSink.test.ts`
- `apps/server/src/orchestration-v2/EventSink.ts`
- `apps/server/src/orchestration-v2/EventStore.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/RunMetrics.test.ts`
- `apps/server/src/orchestration-v2/RunMetrics.ts`
- `apps/server/src/orchestration-v2/TurnItemPositionStore.ts`
- `apps/server/src/persistence/OrchestrationCommandReceipts.ts`
- `apps/server/src/persistence/OrchestrationEventStore.ts`

### [aaed0c43](https://github.com/pingdotgg/t3code/commit/aaed0c432bcd04ff67ed95ebccec4b7706c238ae) — fix(web): pasting a file no longer breaks the word you are typing with an input method (#69125)

**Excluded.** This defers non-image file staging until IME composition completes, before the previously synchronous reservation and question attachment checks. The fork preserves specific picked-file/draft and cancelled-question restoration semantics; the new async wait can cross draft or question resolution and currently has no upstream regression covering that boundary. Retain existing file staging and image composition wait; revisit with exact tests for IME commit/timeout, target switch, canceled question, capacity, repeated pasted names and send ordering.

- `apps/web/src/components/chat/useComposerAttachmentIntake.ts`

### [2b2db5b4](https://github.com/pingdotgg/t3code/commit/2b2db5b41ed14f17c584f497d220194a88da3780) — fix(web): settling or snoozing a thread again right after undoing it is no longer ignored (#69909)

**Excluded.** This replaces per-sidebar settle/snooze in-flight guards with pending triage command wrapping and changes overlapping undo navigation. The fork uses planSettle and distinct preserved group navigation, not the upstream planForwardNavigation, and this conflicted. Retain existing manual triage, group navigation and paused automatic wake work; revisit independently with settle/undo/settle, snooze/undo/snooze, grouped multi-selection, cancellation and scoped thread navigation tests.

- `apps/web/src/components/Sidebar.tsx`
- `apps/web/src/state/threads.ts`

### [dcf9eb2a](https://github.com/pingdotgg/t3code/commit/dcf9eb2af5268fc13a8809131279d7cb38ba199d) — fix(client-runtime): hide earlier moved copies after archive or delete (#69623)

**Excluded.** Independent review found that traversal relies on the optional `movedFrom` thread-shell contract and server projection introduced by the previously held [bcd6211d5d](https://github.com/pingdotgg/t3code/commit/bcd6211d5d). The actual fork schema/server do not contain this field; a synthetic fixture cannot prove real data availability, and the incoming source would fail typechecking. Preserve existing client shell visibility and navigation; revisit after the missing lineage contract and authorization/projection semantics are independently reviewed, with genuine multi-environment repeat-move, archive/delete, offline and stale-shell tests.

- `packages/client-runtime/src/state/threadShell.test.ts`
- `packages/client-runtime/src/state/threadShell.ts`

### Compatible and overlap-preserving changes

- [8a280c45](https://github.com/pingdotgg/t3code/commit/8a280c45e0b2754a83a08ee76d52be71efcd1496): recognize en-dash line ranges in shared file link, Markdown and composer position matching; retain existing fork machine-reference and link access boundaries.
- [d2e64870](https://github.com/pingdotgg/t3code/commit/d2e6487045597eac7601be7837503b8e280b368d): defer real-time desktop audio context until an alert is still relevant; keep web gesture handling, same-sound coalescing and existing alert eligibility.
- [e4d54e0b](https://github.com/pingdotgg/t3code/commit/e4d54e0b515ce0024cc0768c7252dff50d8a5e35): remove the elevated media dialog z-index so subsequently opened dialogs use ordinary modal stacking; retain fork Escape and IME handling.
- [523418fe](https://github.com/pingdotgg/t3code/commit/523418feea8d59079ecbb20a15b71205b01b8667): contain Settings layout to address the older Chromium mask painting defect.
- [30fb3c7d](https://github.com/pingdotgg/t3code/commit/30fb3c7dc01a5ee4603ce4e83f94b86fff7fe62a): prevent the default Escape when canceling drawing to keep the preview open.
- [4d64be3f](https://github.com/pingdotgg/t3code/commit/4d64be3f18a5f1497c3848f3ed7e0501983e40ab): recognize only screen/all color-scheme media prefixes on existing SVG favicon parsing, retaining the remote/non-SVG pass-through.
- [8666ec0d](https://github.com/pingdotgg/t3code/commit/8666ec0dd4e6c42000b6ba03a1c482cc3c1845ea): immediately mark the hidden composer editor inert during Settings or Usage navigation, preserving its existing fork draft and speech-input controls.

All 13 commits are represented by genuine ancestry, with six behavioral exclusions and seven compatible integrations. No new quota reset, native input, deletion, permission, telemetry, release, or CI behavior is introduced. Full hosted browser/native and integration checks remain required.

## Range 11 — c41db0a1 through 186f76ad (21 commits)

Genuine contiguous upstream ancestry from 8666ec0d through 186f76ad; twelve behavioral exclusions preserve exact prior fork source.

### [1fba22d1](https://github.com/pingdotgg/t3code/commit/1fba22d10769f187d409224cb71c82cad9361015) — fix(provider-core): keep unsupported accounts quiet through a failed read (#69739)

**Excluded.** Unsupported-limit retention is keyed by auth type and endpoint without exact account provenance. Preserve existing probe/error semantics and paused quota recovery; revisit with account-switch, reset-evidence and failed-read tests.

- `packages/provider-core/src/server/managedProvider.test.ts`
- `packages/provider-core/src/server/managedProvider.ts`
- `packages/provider-core/src/server/usageLimits.test.ts`
- `packages/provider-core/src/server/usageLimits.ts`

### [23da0cbf](https://github.com/pingdotgg/t3code/commit/23da0cbfedf938ec2fb57f229dce96c7222661ac) — fix(server): agents no longer read that a one-way sender's machine is linked (#70007)

**Excluded.** Prompt identity wording assumes the receiverLabel wire field from previously held handoff identity work; conflict resolution could resurrect incompatible handoff fixtures. Preserve current handoff identity contract; revisit with exact provenance and one-way sender wording tests.

- `apps/server/src/mcp/linkOrigin.test.ts`
- `apps/server/src/peer/handoff/ThreadHandoff.test.ts`
- `packages/contracts/src/orchestrationV2.test.ts`
- `packages/contracts/src/orchestrationV2.ts`

### [c708f612](https://github.com/pingdotgg/t3code/commit/c708f6122a18e22508a74bc573147d930d4ca980) — fix(shared): resolve thread links after script punctuation (#69654)

**Excluded.** GFM punctuation parser changes assume previously held micromark parser/resources and scanRawHtmlAnchors, overlapping fork remark destination offsets. Retain the existing parser and revisit with raw/encoded, Markdown, sandbox, UNC and path-punctuation corpus tests.

- `packages/shared/src/threadLinks.test.ts`
- `packages/shared/src/threadLinks.ts`

### [735200e9](https://github.com/pingdotgg/t3code/commit/735200e99d2fc4ccb79e3db2b2946447b315d821) — fix(claude): project task_progress steps into nested subagent chats (#69698)

**Excluded.** Claude task_progress synthetic steps add state to restored nested task run ownership and conflict with fork adapter lifecycle. Retain existing lifecycle; revisit with resume, interruption, duplicate completion and ownership tests.

- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`

### [8871f444](https://github.com/pingdotgg/t3code/commit/8871f4448e0e50cfb75cc3f97bf2cdc39669101d) — fix(server): skip malformed failed runs during usage limit recovery (#66019)

**Excluded.** Recovery changes SQL projection settled-run and readable error selection, touching the paused quota-reset feature and overlapping the later projection refactor. Preserve recovery and wake eligibility; revisit bad rows, ordinary failure/read and settlement tests without changing wake eligibility.

- `apps/server/src/orchestration-v2/ProjectionRecovery.test.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`

### [2993a6ec](https://github.com/pingdotgg/t3code/commit/2993a6ec14b245f2cba42c85ce9a056f0edf68f4) — fix(web): Escape closes a full-screen HTML page right after it opens (#69677)

**Excluded.** HTML popup ref clears/restores native selection each ref lifecycle through an unmemoized callback, intersecting fork citation and owner-window focus. Retain existing focus and selection; revisit Safari first-height, citation, IME, close/remount and user focus tests.

- `apps/web/src/components/chat/HtmlRenderDialog.tsx`

### [b3ee6c99](https://github.com/pingdotgg/t3code/commit/b3ee6c9916e5da6f8cdfe8c2b7f7ebd71495dc4f) — fix(web): the mouse wheel no longer gets stuck on an open tooltip (#70032)

**Excluded.** Tooltip scroll detection uses global Element/getComputedStyle, not necessarily the popout's document realm, and closes previously scrollable content. Preserve existing tooltip behavior; revisit both popout and main selection, Ctrl-wheel and scrollable-content tests.

- `apps/web/src/components/ui/shared-tooltip.tsx`
- `apps/web/src/components/ui/tooltip.browser.test.tsx`
- `apps/web/test/browserSetup.ts`
- `apps/web/vite.config.ts`

### [405b83f1](https://github.com/pingdotgg/t3code/commit/405b83f1418ada395569509b3d6144036ff4c358) — fix(server): load saved usage scans larger than Node's string limit (#70018)

**Excluded.** New streaming saved-usage parser changes malformed-document behavior: depth-only parsing may accept unmatched brackets or empty members, and `Object.assign` with parsed `__proto__` can expose inherited files. Preserve prior decoder and cache on-disk semantics; revisit exact malformed, truncation, duplicate-key, prototype-key, UTF-8/chunk boundary and huge-cache tests.

- `apps/server/src/usage/UsageService.test.ts`
- `apps/server/src/usage/UsageService.ts`
- `apps/server/src/usage/usageScanCache.test.ts`
- `apps/server/src/usage/usageScanCache.ts`

### [8587e46a](https://github.com/pingdotgg/t3code/commit/8587e46aa2468eb137dd2a1ce81248ffb9a9aa3a) — fix(server): skip Codex release pruning when active.json is missing (#69755)

**Excluded.** Prune active.json protection conflicts with fork-managed locking, leases and symlink checks. Existing AGY guard is present and the Codex readRecord before delete prevents deletion on missing pointer through Effect.ignore. Retain current pruning safeguards; revisit exact lock/race and missing-pointer tests.

- `apps/server/src/provider/AntigravityInstallation.ts`
- `apps/server/src/provider/CodexInstallation.ts`

### [63eb1b7f](https://github.com/pingdotgg/t3code/commit/63eb1b7f605580e6a7929678de6084f5cc3f1b02) — fix(desktop): browser fields take typing after a sign-in frame goes away (#70031)

**Excluded.** Native focus IPC after a sign-in frame uses throwaway focus frames and local-vs-relayed tracking. Sensitive auth and focus behavior are unproven; preserve existing signals pending real Electron cross-origin sign-in frame, local/agent input and host typing tests.

- `apps/desktop/src/preview/DesktopBrowserHost.ts`
- `apps/desktop/src/preview/GuestProtocol.ts`
- `apps/desktop/src/preview/Manager.ts`
- `apps/desktop/src/preview/PickPreload.ts`

### [989c1f8b](https://github.com/pingdotgg/t3code/commit/989c1f8bb30bce92f849602d2b59b48c4ac096f2) — fix(server): a background subagent's updates are saved once, not once per run (#69965)

**Excluded.** Run projection persistence, deduplication and routing changes overlap held recovery and fork lifecycle. Preserve exact existing projection semantics; revisit failure-injection, restart, duplicate event and run identity tests.

- `apps/server/src/orchestration-v2/ProjectionStore.test.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/RunExecutionService.ts`
- `apps/server/src/orchestration-v2/runExecutionRouting.test.ts`

### [bed44a4c](https://github.com/pingdotgg/t3code/commit/bed44a4cfd9a3c7771a17ab1a57918406e9d2277) — fix(server): hide untouched Antigravity per-model limits on pay-as-you-go accounts (#58148)

**Excluded.** Removes full Antigravity buckets and changes unsupported/probeFailed and identity-log behavior; overlaps held unsupported-account and paused quota work. Retain pooled windows and identity semantics; revisit PAYG/subscription, stale/auth failure, account switches, zero windows and recovery tests.

- `apps/server/src/provider/antigravityUsageLimits.test.ts`
- `apps/server/src/provider/antigravityUsageLimits.ts`

### Compatible and overlap-preserving changes

- [c41db0a1](https://github.com/pingdotgg/t3code/commit/c41db0a10a821e35a0187c3400f4069d8ca630bf): xAI voice catalog reports existing authorization errors rather than generic success/failure; no credential storage or access change.
- [af0b58ee](https://github.com/pingdotgg/t3code/commit/af0b58ee88bdd9b6b0ff5eb60748b6dababa9b4c): wait for the provider retry row before opening its details in the existing browser fixture.
- [a81c980e](https://github.com/pingdotgg/t3code/commit/a81c980e0601a9ec181e85e69d51efe0be07f1ab): preserve sidebar drag width on an interrupt or double-click; merge existing fork resize tests with the two upstream resize cases.
- [0d1731a4](https://github.com/pingdotgg/t3code/commit/0d1731a44c1425b37e196fbb6e8b95de4f920853): empty duplicate commit (no changed paths); earlier af0b58ee already contains the substantive test.
- [61c93591](https://github.com/pingdotgg/t3code/commit/61c935915081140bbd00d82c2c81b9ac37e6fa02): avoid guest hover preload requests to the owner's server; preserve existing navigation/auth boundaries.
- [18152825](https://github.com/pingdotgg/t3code/commit/18152825ca2c992d550a70f1820138b0bb88add2): keep browser preview navigation tied to the evaluated tab rather than trusting result tabId; retain existing preview permission checks.
- [aa375117](https://github.com/pingdotgg/t3code/commit/aa375117219772923c135f9dcfe58d3103f36507): reset responsive HTML preview height as width changes.
- [95aae237](https://github.com/pingdotgg/t3code/commit/95aae2378f49f034a7170d00bf7e75219d8d2830): preserve side chats and unsent/sending draft work when closing tabs; keep existing deletion constraints.
- [186f76ad](https://github.com/pingdotgg/t3code/commit/186f76ade33697597301e4e568455f527b9779f1): keep Scroll to end available during Find in thread.

All 21 commits are represented by genuine ancestry: eight substantive compatible integrations, one empty duplicate, and twelve behavioral exclusions. No new quota wake, permission, native focus or CI policy changes are introduced. Hosted checks remain required.

## Range 12 — 2c6acd63 through e2d6c7e0 (8 commits)

Base: `af3c88b2945a16b2ded7d636bbc14018a9e3f5aa`; genuine upstream pin: `e2d6c7e0bd5be82fb650f7b5cd307322b67dc698`.

### Behavioral exclusions

#### [6095422e](https://github.com/pingdotgg/t3code/commit/6095422e28a6d9396fe198a003e5b825042134a4) — Related threads Space focus (#69793)

**Excluded.** Its selector assumes earlier upstream focus changes and a thread-details card marker absent in the fork. Retain the current keyboard focus and related-thread controls until a scoped browser test proves pointer/keyboard focus, Space and Shift+Space, typing, citation and window return without importing held thread-family behavior.

- `apps/web/src/components/ChatView.logic.ts`
- `apps/web/src/components/chat/ThreadRelationshipsControl.tsx`

#### [87e3e530](https://github.com/pingdotgg/t3code/commit/87e3e530a140ac7b6ed83ea5373412af59888d45) — ACP reused tool call identity (#63698)

**Excluded.** The same patch changes the native identity of permission-question items, not just tool rows. Retain current ACP runtime request identity and adapter lifecycle; revisit with reused tool IDs, stored permission question identity, reconnect, stale replies and exact turn ownership tests.

- `apps/server/src/orchestration-v2/Adapters/AcpAdapter.test.ts`
- `packages/provider-acp/src/server/adapter.ts`

#### [e2d6c7e0](https://github.com/pingdotgg/t3code/commit/e2d6c7e0bd5be82fb650f7b5cd307322b67dc698) — OpenCode reconnect deduplication (#70110)

**Excluded.** Reconnect reconstruction now rewrites answer and closing-text state while skipping settled items based on ordinal and call state. This overlaps held OpenCode history, recovery and late subagent lifecycle changes. Preserve existing replay state and the independently compatible answered-question suppression below. Revisit with actual multi-turn/interrupted streams, partial text, settled and active tool/subagent calls, and final answer recovery tests.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

### Compatible and overlap-preserving changes

- [2c6acd63](https://github.com/pingdotgg/t3code/commit/2c6acd636a83b2f9f7bae4f3e114fb2f8a49b92d): generated-file classification adds five lockfile names.
- [317b7f89](https://github.com/pingdotgg/t3code/commit/317b7f897cd506694b2732e529b2ca8bf1cdfcd2): recognise five new repository page routes only through existing validated public Forgejo/Gitea root-mounted URL handling. Retain encoded-dash rejection, strict owner and repository checks, and existing terminal-only additional routes.
- [340ae9cd](https://github.com/pingdotgg/t3code/commit/340ae9cdeb6db9f26e24ed2da7a4efbe248c1f78): cache resolved reveal line by contents, requested line and completeness; clear on unmount or missing content. Retain the fork offset model and earlier held dialog-to-panel handoff.
- [55b86f9f](https://github.com/pingdotgg/t3code/commit/55b86f9fad8e2e0cb61a880831b31305313aa791): stop offering npm updates for a stray Windows executable; retain existing native package ownership fallback and existing tests.
- [66bcea1f](https://github.com/pingdotgg/t3code/commit/66bcea1fd1188c72a4e3e80ec5200d39f0f8a41e): skip raw answered-question tool rows during OpenCode backfill, matching existing live event behavior. Active form and permission reconciliation is unchanged.

All eight commits are accounted for: five compatible or adapted integrations and three behavioral exclusions. No new permission, provider wake, release, or CI policy changes are introduced.

## Range 13 — d4788d46 through 66d04c35 (25 commits)

Base: `5b95ead97f32cf8daf3e280885ca97cc4c97102f`; genuine upstream pin: `66d04c35d038e3b0f08bf8a393946b791774042e`.

### Behavioral exclusions

#### [d4788d46](https://github.com/pingdotgg/t3code/commit/d4788d46f3d8629cfd58acdb420256b6909b0cc8) — fix(server): keep layout worktrees while another checkout holds the thread's branch (#69792)

**Excluded.** The worktree-resume patch assumes the upstream resumeBranch model, which the fork does not use; current cleanup and failed-creation rollback cannot be changed safely without exact branch occupancy, detached/worktree and rollback tests. Retain all worktree lifecycle behavior; GitVcsDriverCore receives only the independent status correction below.

- `apps/server/src/vcs/GitVcsDriver.ts`
- `apps/server/src/vcs/GitVcsDriverCore.ts`
- `apps/server/src/workspace/TaskFolders.test.ts`
- `apps/server/src/workspace/TaskFolders.ts`

#### [4badb9a6](https://github.com/pingdotgg/t3code/commit/4badb9a6e11f9f17047e4a552d4ee4b5a89fe91c) — fix(opencode): Stop during a reconnect no longer adds a second run (#70123)

**Excluded.** Stop/reconnect run ownership depends on previously held OpenCode recovery and late event lifecycle changes. Preserve existing Stop behavior; revisit with actual concurrent stop/reconnect, stale callback and run-generation tests.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [5f8fd363](https://github.com/pingdotgg/t3code/commit/5f8fd3630633d0fbd6e6055e11a7a73031d2df31) — fix(test): EventSink atomic batch test no longer flakes when the WAL checkpoint timer fires (#70143)

**Excluded.** The test assumes the previously withheld atomic EventSink implementation and observeWorkerRequests fixture. Retain the current per-event durability tests; revisit only with the full reviewed atomic rollback/receipt/outbox port.

- `apps/server/src/orchestration-v2/EventSink.test.ts`

#### [76acec41](https://github.com/pingdotgg/t3code/commit/76acec41330cd0f5a44c3ed010cc460368666bfa) — fix(server): report guest requests resolved after a restart (#70133)

**Excluded.** Guest restart resolution adds a new guest snapshot and changes startup milestones and projection recovery. Preserve current guest authorization, notification and restart behavior pending exact revocation, expired share, pending guest and startup-race tests. ProjectionStore receives only the independent awareness query optimization below.

- `apps/server/src/milestones/OrchestrationMilestones.ts`
- `apps/server/src/orchestration-v2/GuestShare.test.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/server.ts`
- `apps/server/src/serverRuntimeStartup.test.ts`
- `apps/server/src/serverRuntimeStartup.ts`

#### [fed93c3e](https://github.com/pingdotgg/t3code/commit/fed93c3e8eea4a4f0cfd3854e7463444fce49a1b) — fix(opencode): a usage limit reached while reconnecting keeps its reset time (#70140)

**Excluded.** The reconnect quota-reset recovery change overlaps the owner's explicit hold on quota-reset work and earlier excluded OpenCode recovery. Retain existing quota handling until the owner authorizes that feature and exact account/reset provenance is proven.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [5a1954c5](https://github.com/pingdotgg/t3code/commit/5a1954c53ddeef6918a20f1e4c3a48522a67157d) — fix(desktop): stop Linux second launches overwriting app registration (#69807)

**Excluded.** The Linux startup registration changes when pre-ready side effects run relative to single-instance ownership, cloud startup and initialization. Preserve current fork desktop registration/launch behavior pending actual Linux second-instance and registration tests.

- `apps/desktop/src/app/DesktopClerk.test.ts`
- `apps/desktop/src/app/DesktopClerk.ts`
- `apps/desktop/src/app/DesktopPreReadyPlatform.test.ts`
- `apps/desktop/src/app/DesktopPreReadyPlatform.ts`
- `apps/desktop/src/main.ts`

#### [19fd4169](https://github.com/pingdotgg/t3code/commit/19fd416982da64a4097321a12dc5010b39d5dd78) — fix(server): tasks scheduled by agents follow the start from remote setting (#70139)

**Excluded.** Agent-scheduled tasks gain different start-from-origin behavior. This is a scheduled execution policy change intertwined with remote task routing and held workflow lifecycle; preserve current origin/permission behavior pending explicit policy and remote/local provenance tests.

- `apps/server/src/mcp/OrchestratorMcpService.test.ts`
- `apps/server/src/mcp/OrchestratorMcpService.ts`

#### [e4fa0835](https://github.com/pingdotgg/t3code/commit/e4fa08354fb8f3b97b885087bd497744c62937c4) — fix(web): [Bug Hunter] Space scrolls the focused prompt stash instead of editing the draft (#69814)

**Excluded.** The prompt stash focus selector relies on prior upstream focus narrowing, including the related-thread change held in Range 12. Preserve existing composer key/focus behavior pending keyboard, mouse, IME, citation and window-return tests.

- `apps/web/src/components/ChatView.logic.ts`
- `apps/web/src/components/chat/ComposerBanner.tsx`

#### [07feea22](https://github.com/pingdotgg/t3code/commit/07feea22ee8b904fa6f862794616a8631f161b31) — perf(server): pack thread moves faster in repos with many small files (#69829)

**Excluded.** The handoff pack changes LFS discovery to full binary stream parsing and affects thread-move transfer accounting. Preserve prior handoff Git safety and protocol pending actual large/binary repository, pointer/ignored file, memory-bound and cancellation tests.

- `apps/server/src/peer/handoff/HandoffGit.test.ts`
- `apps/server/src/peer/handoff/HandoffGit.ts`

#### [a055b874](https://github.com/pingdotgg/t3code/commit/a055b874ce39aaa49602affa3c96d2c37a16d7d5) — fix(mobile): swipe action buttons are no longer clipped in short thread rows (#70146)

**Excluded.** The native/RN swipe layout port assumes a different lastAction structure and can produce negative compact dimensions on very short rows. Retain existing fork swipe UI pending actual native iOS/Android and RN short-row/accessibility tests.

- `apps/mobile-nitro/Modules/T3UIKit/ios/HybridSwipeActionsView.swift`
- `apps/mobile/src/features/home/thread-swipe-actions.tsx`

#### [1c9911bd](https://github.com/pingdotgg/t3code/commit/1c9911bd22df7d10db366ea01d2758fa50581d6d) — perf(server): skip unrelated machines when confirming a thread move (#69817)

**Excluded.** The thread-move peer lookup changes live peer selection/probing and link summary semantics. Preserve existing machine identity, permission and link checks pending exact linked/unlinked/revoked machine and handoff ownership tests.

- `apps/server/src/peer/PeerLinks.ts`
- `apps/server/src/peer/PeerMcpClient.test.ts`
- `apps/server/src/peer/handoff/ThreadHandoff.test.ts`
- `apps/server/src/peer/handoff/ThreadHandoff.ts`

#### [1c1acfe8](https://github.com/pingdotgg/t3code/commit/1c1acfe88b87cd0a30db9af30d0cff543f59fd2e) — perf(server): speed up No project moves over slow links (#69830)

**Excluded.** Compressed scratch transfer changes advertised capability, tar/attachment transport and thread-handoff fallback. Preserve existing no-project handoff, archive boundaries and peer access scope pending exact old/new compatibility, malformed archive, cancellation and ownership tests.

- `apps/server/src/environment/ServerEnvironment.ts`
- `apps/server/src/peer/PeerMcpClient.ts`
- `apps/server/src/peer/handoff/HandoffScratch.ts`
- `apps/server/src/peer/handoff/ThreadHandoff.test.ts`
- `apps/server/src/peer/handoff/ThreadHandoff.ts`
- `packages/contracts/src/environment.ts`

#### [8c52d9a5](https://github.com/pingdotgg/t3code/commit/8c52d9a5727bf4e198651effa1c8de38a4778d0e) — fix(server): avoid repeating a daily workflow after a restart in a new time zone (#70178)

**Excluded.** Time-zone handling changes durable daily workflow slot identity and automatic restart deduplication. Retain existing scheduling behavior pending explicit DST, timezone move, previous-slot, interrupted-run and duplicate-run tests.

- `apps/server/src/workflows/WorkflowEngine.ts`
- `apps/server/src/workflows/Workflows.test.ts`

#### [54475149](https://github.com/pingdotgg/t3code/commit/544751499300d1171ad3e79759d4fa5e1de7c18f) — fix(server): Windows service restarts when an accented computer name differs in case (#70165)

**Excluded.** Windows Task Scheduler enumeration through COM introduces case-insensitive task matching and retries mutating task commands after failure. Retain current boot/service launcher behavior until native Windows identity, non-ASCII names, ambiguous task names and failure/restart tests establish the same scope.

- `apps/server/src/cloud/bootService.test.ts`
- `apps/server/src/cloud/bootService.ts`
- `apps/server/src/cloud/serviceProtocol.ts`
- `apps/server/src/serviceLauncher.ts`

#### [47d258a6](https://github.com/pingdotgg/t3code/commit/47d258a61418c21ce1e41ac7fde6c46c888b2642) — fix(opencode): a subagent woken by its background shell keeps that turn (#70175)

**Excluded.** Background-shell wake handling introduces delayed reports and changes pending subagent state before final owner validation. Preserve earlier held OpenCode background/late-subagent lifecycle pending exact wake, stale ownership, parent unload and later turn tests.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

### Compatible and overlap-preserving changes

- [a594e16d](https://github.com/pingdotgg/t3code/commit/a594e16db91fe8ba2f58bde59044c42d009e3546): reuse the existing same-guest still-image capture for an explicitly selected annotation, preserving crop and lifecycle; add the upstream throttled-guest regression.
- [7d184208](https://github.com/pingdotgg/t3code/commit/7d1842083d01ef34c69dd6ff8c72ff6e8fb4e826): wait for the actual scroll event before closing the diff sheet, retaining the fork's zero-offset, line hit-test and scope-change assertions.
- [2e46b34c](https://github.com/pingdotgg/t3code/commit/2e46b34cdd23dcab99e9992e53f0e8914cd7440f): keep streaming in the Find scroll-to-end browser test until the paused viewport is left behind; preserve all final checks.
- [8b8a02cb](https://github.com/pingdotgg/t3code/commit/8b8a02cbd5887f345d1b7faf186c7a8b61c19f3a): resume GitLab issue pagination by offset across page-size changes; preserve earlier numeric cursor compatibility and existing API authorization.
- [b7d923e0](https://github.com/pingdotgg/t3code/commit/b7d923e04661d3ce4fb889b7bb600d8fa5d50af4): exclude zero-stat binary entries if Git status proves the path clean regardless of whether refresh was skipped; preserve the fork's pinned diff, refresh-on-next-read, status iterable and worktree behavior.
- [5e71f281](https://github.com/pingdotgg/t3code/commit/5e71f281667958feffd22cbda46f63db963e2adc): recognize singular milestone detail routes via the existing strict public Forgejo/Gitea parser, not a broader permissive root regex; add guarded positive/negative fixtures.
- [8533afb8](https://github.com/pingdotgg/t3code/commit/8533afb87655459ed5d91a89a0dcb052dad32b8f): increase the existing bounded ACP option display cap from 64 to 256, retaining descriptor and text bounds, selected choice handling and runtime permission gates.
- [b1da4780](https://github.com/pingdotgg/t3code/commit/b1da47800944ed2a5393484534b63092fb4afe7c): focus the composer on an ordinary printable key at the suggested-prompt hint; retain Space activation and exclude IME/modifier events. Add browser regression for typed input.
- [53edc233](https://github.com/pingdotgg/t3code/commit/53edc233fcd8d9901141a5cd17c9f8e5c03697b8): render ODT/ODP small caps with scoped sanitized styling while retaining inherited text resets, link-level small-caps overrides, Symbol behavior, frame splitting and fork Word line-type handling; add ODT regression.
- [66d04c35](https://github.com/pingdotgg/t3code/commit/66d04c35d038e3b0f08bf8a393946b791774042e): omit issue links from the internal agent-awareness-only query, which never consumes them; full thread shells retain issue links, as the upstream regression verifies.

All 25 commits are accounted for: ten compatible or adapted integrations and fifteen behavioral exclusions. Existing quota, permission, scheduling, release and cross-machine transfer controls remain unchanged.

## Range 14 — 1716e23b through eff2e1e1 (25 commits)

Base: `9b108e6cd4d692a77853bb3036ded6043a51a804`; genuine upstream pin: `eff2e1e1c53a4c27ea0b3600e53c52a757242b48`.

### Behavioral exclusions

#### [dc645127](https://github.com/pingdotgg/t3code/commit/dc645127ee4c8b2762caf0ab1bf9f4c36f3f98d3) — perf(server): releasing a session no longer reads every subagent's provider thread (#69841)

**Excluded.** The projection/session-release optimization changes which provider threads are read during ownership/recovery, intersecting held release/lifecycle work. Preserve existing session release and subagent ownership; revisit with partial/late/released session, restart and concurrent run attribution tests.

- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/ProviderSessionManager.test.ts`
- `apps/server/src/orchestration-v2/ProviderSessionManager.ts`

#### [6a72b16f](https://github.com/pingdotgg/t3code/commit/6a72b16fba3527bccc6aedfb4192bc88a2859d81) — fix(clients): a search result newer than the saved copy opens at that message (#69810)

**Excluded.** Adds cached-thread unconfirmed state across all clients and citation/jump timing. It overlaps the fork's live-background detail readers, Traffic categorization and citation/selection behavior. Retain current sync and jump semantics pending exact cached-newer, disconnect/reconnect, foreground/background and native citation tests.

- `apps/mobile-nitro/src/features/thread/ThreadScreen.tsx`
- `apps/mobile/src/features/threads/ThreadDetailScreen.tsx`
- `apps/web/src/components/chat/citationProcedure.test.ts`
- `apps/web/src/components/chat/citationProcedure.ts`
- `packages/client-runtime/src/state/environmentThreads.ts`
- `packages/client-runtime/src/state/threadDetail.ts`
- `packages/client-runtime/src/state/threadState.ts`
- `packages/client-runtime/src/state/threads-sync.test.ts`

#### [b091998a](https://github.com/pingdotgg/t3code/commit/b091998a7bc0cdf4c06ab3f6ead30d2b063fcf65) — fix(web): remote environment pairing links show reachable URLs and QR codes (#69847)

**Excluded.** Remote pairing links now derive endpoints from prepared and relay discovery state and omit host-only addresses. Keep existing pairing/access and relay routing until exact linked/unlinked/revoked machine, WSL address and credential-scoped QR tests establish safety.

- `apps/web/src/components/settings/ConnectionsSettings.tsx`
- `packages/client-runtime/src/environmentAccess.test.ts`
- `packages/client-runtime/src/environmentAccess.ts`

#### [2ef0aa6b](https://github.com/pingdotgg/t3code/commit/2ef0aa6b5d863506b2934be8040373e10780e382) — fix(opencode): listing models in a new folder no longer starts an idle server (#69885)

**Excluded.** The new OpenCode model discovery path changes provider registry startup, workspace selection, driver interfaces and server process reuse. It overlaps prior held cold-start and recovery behavior. Retain existing model discovery and provider lifecycle pending exact inactive/active provider and account policy tests.

- `apps/server/src/mcp/OrchestratorMcpService.ts`
- `apps/server/src/provider/ProviderRegistry.test.ts`
- `apps/server/src/provider/ProviderRegistry.ts`
- `packages/provider-copilot/src/server/driver.ts`
- `packages/provider-core/src/server/driver.ts`
- `packages/provider-opencode/src/server/driver.test.ts`
- `packages/provider-opencode/src/server/driver.ts`
- `packages/provider-opencode/src/server/v2/OpenCode2Server.ts`
- `packages/provider-opencode/src/server/v2/OpenCode2Service.ts`

#### [25b125bf](https://github.com/pingdotgg/t3code/commit/25b125bfe2499c0aa7aa3f6eb9be9e02bc9e2652) — fix(antigravity): preserve usage cursor for incomplete planner steps (#69824)

**Excluded.** Antigravity incomplete planner accounting changes the saved usage cursor and multi-read attribution. Retain existing accounting and the owner's explicit quota-reset hold pending exact interrupted/restarted step, account mapping and no duplicate token-count tests.

- `apps/server/src/provider/acp/AntigravityTurnOutcome.test.ts`
- `apps/server/src/provider/acp/AntigravityTurnOutcome.ts`

#### [f3f8f982](https://github.com/pingdotgg/t3code/commit/f3f8f9820f5e3f2c06c6e716d7b1567ff291eb7e) — fix(shared): an unclosed file link no longer swallows or corrupts the next chip (#70221)

**Excluded.** Rewrites shared inline token parsing, touching fork file link and citation token handling. Retain existing parser pending full escaped/unclosed, machine-aware path, citation and all-client composer corpus tests.

- `packages/shared/src/composerInlineTokens.test.ts`
- `packages/shared/src/composerInlineTokens.ts`

#### [5ba2ff5f](https://github.com/pingdotgg/t3code/commit/5ba2ff5f2929657bfbb2303e4580832e36cb29d5) — fix(web): editing an issue's title no longer discards the description you are typing (#69864)

**Excluded.** The issue editor changes edit/save state identity and removes a description key while overlapping prior fork race protections. Preserve current edits and focus; revisit with simultaneous field saves, reopening during save, issue/environment switches and stale-result tests.

- `apps/web/src/components/issue/IssueDetailPanel.browser.test.tsx`
- `apps/web/src/components/issue/IssueDetailPanel.tsx`

#### [67949218](https://github.com/pingdotgg/t3code/commit/67949218eaacc114109c912010a1f775cc15f9b1) — fix(web): keep Cite available after a touch long press (#69832)

**Excluded.** Touch citation selection changes toolbar lifecycle and selection event handling across touch/down/up and document focus, overlapping custom fork citation selection. Preserve existing behavior pending native touch, mouse, long-press, cancellation and quote-link tests.

- `apps/web/src/components/ChatView.browser.test.tsx`
- `apps/web/src/components/chat/AssistantSelectionToolbar.tsx`
- `apps/web/src/lib/selectionActions.browser.test.ts`
- `apps/web/src/lib/selectionActions.ts`

#### [22e8fcad](https://github.com/pingdotgg/t3code/commit/22e8fcadeb8e3d533041ec586d1deccb97459571) — fix(server): threads started by agents without a base follow the start from remote setting (#70227)

**Excluded.** Changes agent-created thread origin policy for missing base, following the previously held agent schedule-origin change. Preserve current remote/local origin and access semantics until explicitly reviewed with owner/environment/provenance tests.

- `apps/server/src/mcp/toolkits/project/handlers.test.ts`
- `apps/server/src/mcp/toolkits/project/handlers.ts`

#### [93867e62](https://github.com/pingdotgg/t3code/commit/93867e627ef6a63bc7792db1539a6c196ddacafd) — fix(server): a second tab no longer pauses updates in the tab you are looking at (#69895)

**Excluded.** Changes WebSocket RPC activity lease identity to a per-socket random identifier. This crosses the fork's background session updates and Traffic reader ownership. Preserve existing client/scope identity until exact concurrent tabs, reconnect, teardown and foreground/background ownership tests establish no stale or lost readers.

- `apps/server/src/ws.ts`

#### [777da68f](https://github.com/pingdotgg/t3code/commit/777da68f71f8ab07bacaf4cd8992cc34503d8cfb) — fix(mobile): leaving a voice recording on Android no longer blanks the app (#69800)

**Excluded.** Changes an Expo Audio native patch and lockfile, requiring Android native recording cancellation/lifecycle proof and coordinated dependency validation. Retain existing tested audio patch and locked versions.

- `patches/expo-audio@58.0.12.patch`
- `pnpm-lock.yaml`

#### [9bf4e55b](https://github.com/pingdotgg/t3code/commit/9bf4e55bd7f03c805e43b791a77ba9beb1723c7e) — perf(server): skip finished runs when requesting an environment link (#69927)

**Excluded.** Changes the peer-link request's active-run read/filtering contract and assumes prior thread-management behavior. Preserve existing request ownership and scope pending malformed history, active run replacement and linked/unlinked/revoked tests.

- `apps/server/src/peer/PeerLinkRequests.test.ts`
- `apps/server/src/peer/PeerLinkRequests.ts`

#### [eff2e1e1](https://github.com/pingdotgg/t3code/commit/eff2e1e1c53a4c27ea0b3600e53c52a757242b48) — fix(server): let workflow pullRequests.act pin merges to expectedHeadSha (#69736)

**Excluded.** Extends the workflow PR action API and expected-head parameter, affecting automated forge operation behavior. Preserve current workflow authorization and merge semantics pending dedicated exact head-pinning, stale/changed head, permission-denied and workflow replay tests.

- `apps/server/src/workflows/WorkflowForge.test.ts`
- `apps/server/src/workflows/WorkflowForge.ts`
- `apps/server/src/workflows/forgeApi.ts`

### Compatible and overlap-preserving changes

- [1716e23b](https://github.com/pingdotgg/t3code/commit/1716e23b4a66a24e040dd26bd77661a04d0891ec): bounded commit/PR context diff fallback on the existing typed Git timeout, retaining fork temporary index, hardened flags, byte cap and original filename regressions.
- [f6439ff0](https://github.com/pingdotgg/t3code/commit/f6439ff0289689e886d2b57b6e2dc686ea868869): modified Escape does not close HTML previews; exact frame/host/script and generated asset hunks retain existing held focus behavior.
- [bb66717b](https://github.com/pingdotgg/t3code/commit/bb66717bbc282983609c5810b095330d5c0c351a): retain explicitly typed viewport dimensions when choosing Responsive.
- [88ba0b59](https://github.com/pingdotgg/t3code/commit/88ba0b5979863c82d4de3f4e4510158c0bf978f3): hide only the cleared empty-HTML progress placeholder; preserve extra MIME fallback, error output and fork notebook rendering.
- [516a1830](https://github.com/pingdotgg/t3code/commit/516a1830659e14b478fb90bb25c21d92f6a9ea9f): find camel-case dimension icon names.
- [5fb76cc3](https://github.com/pingdotgg/t3code/commit/5fb76cc31c610623067601d2aa7145610ee51fe1): avoid persisting a partially loaded older usage cache during shutdown; retain the fork's existing decoder and adapt the interruption fixture to its readFileString operation.
- [13ac287a](https://github.com/pingdotgg/t3code/commit/13ac287af8b7cb4aafca8b27510fa65bb480b83b): already equivalent in the fork: first and latest typed human instructions precede later automated prompts and assistant replies; existing original/correction regression retained.
- [b8a5ac84](https://github.com/pingdotgg/t3code/commit/b8a5ac8419cfedd3379b4b06380f38b73d71bc7b): suspend Find shortcut while an open menu or dialog owns focus, preserving the fork's existing context-menu guard and thread-details exception.
- [7a6d7015](https://github.com/pingdotgg/t3code/commit/7a6d7015ab560d122a567ca6b53b49a93483e0ce): classify mobile-nitro changes as mobile-only in desktop release notes; no publish, signing, dispatch or release gate changes.
- [2e27e5fb](https://github.com/pingdotgg/t3code/commit/2e27e5fbc0891bb6671262105006c46a32ff13d4): avoid reapplying unchanged terminal color inputs while menus open; preserve terminal ownership, lifecycle and existing fork persistence.
- [f35ab605](https://github.com/pingdotgg/t3code/commit/f35ab6058aa2094e96af80f3c12124be110e90a6): consume existing safe-area side insets for Nitro recent searches; native folded-device layout remains unverified.
- [71dcd73d](https://github.com/pingdotgg/t3code/commit/71dcd73dbc1ea9b982587862152410d8feebdfdf): clear an old voice model test transcript and draft ref before a new test starts.

All 25 commits are accounted for: eleven compatible or adapted integrations, one equivalent behavior already present, and thirteen behavioral exclusions. Existing quota, permission, scheduling, release and cross-machine transfer controls remain unchanged.

## Range 15 — 4fb027f9 through f1f621b2 (22 commits)

Genuine merge of upstream ancestry while retaining the fork for specifically identified excluded behavior. The fresh candidate integrates the eight compatible changes below.

### Behavioral exclusions

#### [4fb027f9](https://github.com/pingdotgg/t3code/commit/4fb027f9ebe7ebc04e567298d14ef1a4321c51d3) — fix(opencode): settle backgrounded shell commands that exit before tool.success (#69915)

**Excluded.** Rewrites background shell command tracking and settlement after an early exit, crossing prior held OpenCode recovery and Stop behavior. Keep the existing adapter and test state until exact early exit, duplicate success, reconnect, cancellation and pending-work settlement are proven together.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [b7b6aa67](https://github.com/pingdotgg/t3code/commit/b7b6aa6743cfdabdbf27f38fe721d5b6c18e8609) — fix(server): moving a thread works after another moved thread's folder was deleted (#70124)

**Excluded.** Changes discovery of Git worktree folders during cross-environment thread moves, overlapping held handoff lifecycle. Retain the current file-transfer and scope behavior until deleted/missing worktrees, stale paths and wrong-environment fixtures pass.

- `apps/server/src/peer/handoff/HandoffGit.test.ts`
- `apps/server/src/peer/handoff/HandoffGit.ts`

#### [89989488](https://github.com/pingdotgg/t3code/commit/8998948892063d3d3e8aaa2213f79f4b71ac5cc9) — fix(server): thread reads and context handoffs no longer pass on raw DEL characters (#69889)

**Excluded.** Replaces raw DEL in MCP thread responses and stored handoff context, including paging, encoded titles and quoting. Existing MCP and handoff implementations differ from the patch; retain current behavior pending scope, offset, byte budget, redaction and quoting tests on the fork.

- `apps/server/src/mcp/OrchestratorMcpService.activity.test.ts`
- `apps/server/src/mcp/OrchestratorMcpService.ts`
- `apps/server/src/mcp/toolkits/thread/handlers.ts`
- `apps/server/src/orchestration-v2/ContextHandoffBudget.test.ts`
- `apps/server/src/orchestration-v2/ContextHandoffDelivery.ts`

#### [7edd175d](https://github.com/pingdotgg/t3code/commit/7edd175dc5f859651af673575564ee271ff19a46) — fix(desktop): account devices list T3 Code instead of Electron (#69878)

**Excluded.** Rewrites desktop request headers for the account device identity, including User-Agent normalization. Preserve existing authentication and network metadata until exact origin, credential and remote-header isolation are demonstrated.

- `apps/desktop/src/window/DesktopWindow.ts`
- `apps/desktop/src/window/RemoteRequestHeaders.test.ts`
- `apps/desktop/src/window/RemoteRequestHeaders.ts`

#### [ed10b5a8](https://github.com/pingdotgg/t3code/commit/ed10b5a8a5ada491c7e4f209f5fb0921a3abb6b8) — fix(server): restart the Windows service when its task file is UTF-8 (#70169)

**Excluded.** Changes Windows service task decoding and relaunch protocol, dependent on prior held Windows service scheduler changes. Retain existing service lifecycle until Windows task encoding, restart, cancellation and launcher compatibility tests pass.

- `apps/server/src/cloud/bootService.test.ts`
- `apps/server/src/cloud/bootService.ts`
- `apps/server/src/cloud/serviceProtocol.ts`
- `apps/server/src/serviceLauncher.test.ts`
- `apps/server/src/serviceLauncher.ts`

#### [1a5e4555](https://github.com/pingdotgg/t3code/commit/1a5e45554cac5236a75bedf7d2cdfcbe88b67841) — fix(acp-registry): stop starting signed-out agents on every health check (#69466)

**Excluded.** Changes ACP registry driver health checks and signed-out startup/backoff behavior. Preserve existing provider authentication and reconnect lifecycle pending signed-out, simultaneous check, sign-in and recovery fixtures.

- `packages/provider-acp-registry/src/server/driver.test.ts`
- `packages/provider-acp-registry/src/server/driver.ts`

#### [e275e315](https://github.com/pingdotgg/t3code/commit/e275e315ccf5009731b7b3d9565d6387a731d5e4) — fix(server): agents check T3 tools first when asked about the running T3 Code app (#70255)

**Excluded.** Changes model-facing orchestration instructions, evaluation cases and agent context budget. Preserve existing instructions and budget pending dedicated owner-approved evaluation; no change to tool behavior or authority.

- `apps/server/src/provider/agentContextBudget.json`
- `evals/mcp-tool-use/cases/orchestration.ndjson`
- `packages/provider-core/src/server/orchestrationInstructions.ts`

#### [5e2ca4e2](https://github.com/pingdotgg/t3code/commit/5e2ca4e26062d3118b132866cbf61207d377dc78) — fix(claude): allow SessionStart hooks and copy notices after synthetic stop in prepared compaction (#69904)

**Excluded.** Changes Claude prepared compaction completion and hook/copy notice handling. Keep existing fork idle/compaction semantics until synthetic stop, SessionStart, hook failure and restart behavior are reviewed together.

- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/claudePreparedCompaction.ts`

#### [bebf9ae4](https://github.com/pingdotgg/t3code/commit/bebf9ae484aad69114d70c61d301b72f1e06dc30) — fix(server): continue a snoozed thread's turn when the snooze ends before the next start (#70257)

**Excluded.** Changes automatic turn continuation when a snooze ends before a later start. Retain existing snooze and auto-settle behavior and explicit quota-reset hold pending exact wake provenance and concurrent restart tests.

- `apps/server/src/orchestration-v2/ProviderRuntimeRecoveryService.ts`

#### [495f2470](https://github.com/pingdotgg/t3code/commit/495f2470ee734b8f8de5a1e453d8809f64ac5731) — perf(server): skip finished runs when checking whether a thread can move (#69973)

**Excluded.** Changes thread handoff active-run lookup and movement eligibility. Retain existing handoff validation pending exact current-run, malformed history, concurrent transition and scope tests.

- `apps/server/src/peer/handoff/ThreadHandoff.test.ts`
- `apps/server/src/peer/handoff/ThreadHandoff.ts`

#### [fb7f7903](https://github.com/pingdotgg/t3code/commit/fb7f7903cdc33b23542188e2ff4b633fde9e85ce) — fix(client-runtime): stop tool approval revocations showing unsupported setting errors (#69977)

**Excluded.** Changes reporting and acceptance of tool approval revocation failures and reintroduces a settings queue absent from the fork. Preserve existing approval state and error reporting pending exact partial revocation, stale settings, denied and retry tests.

- `packages/client-runtime/src/settingsSaveQueue.test.ts`
- `packages/client-runtime/src/settingsSaveQueue.ts`

#### [017755fb](https://github.com/pingdotgg/t3code/commit/017755fbcbafe8c292ecfd5ca7120a98996bbc6a) — fix(mobile): count workflow agents and remove the duplicate Agents pill (#69641)

**Excluded.** Reworks background workflow-agent projection, both mobile navigation and Agents UI, shared thread state, and web presentation. Preserve fork mobile sheets, thread menu, counts and workflow behavior pending native navigation, agent attribution, live projection and thread-switch tests. Only independent drag cleanup and steer label hunks are integrated in the two overlapping web paths below.

- `apps/mobile-nitro/src/features/thread/ThreadAgentsScreen.tsx`
- `apps/mobile-nitro/src/features/thread/ThreadScreen.tsx`
- `apps/mobile-nitro/src/navigation/createSheetStackNavigator.tsx`
- `apps/mobile-nitro/src/navigation/routePresentations.ts`
- `apps/mobile/src/components/ui/SheetHeader.android.tsx`
- `apps/mobile/src/components/ui/SheetHeader.tsx`
- `apps/mobile/src/components/ui/SheetHeader.types.ts`
- `apps/mobile/src/features/threads/ThreadAgentsSheet.tsx`
- `apps/mobile/src/features/threads/ThreadDetailScreen.tsx`
- `apps/mobile/src/features/threads/ThreadFeed.tsx`
- `apps/mobile/src/features/threads/floating-working-control.tsx`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/server/src/orchestration-v2/ProjectionStore.test.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/WireProjection.test.ts`
- `apps/web/src/components/ChatView.tsx`
- `apps/web/src/components/chat/MessagesTimeline.logic.ts`
- `apps/web/src/components/chat/MessagesTimeline.tsx`
- `apps/web/src/components/chat/ReadOnlyThreadTimeline.tsx`
- `apps/web/src/i18n/translations/de.json`
- `apps/web/src/i18n/translations/en.json`
- `apps/web/src/i18n/translations/es.json`
- `apps/web/src/i18n/translations/fr.json`
- `apps/web/src/i18n/translations/ja.json`
- `apps/web/src/i18n/translations/ko.json`
- `apps/web/src/i18n/translations/pl.json`
- `apps/web/src/i18n/translations/pt-BR.json`
- `apps/web/src/i18n/translations/ru.json`
- `apps/web/src/i18n/translations/sv.json`
- `apps/web/src/i18n/translations/zh.json`
- `apps/web/src/state/entities.ts`
- `packages/client-runtime/src/state/subagentRuntime.ts`
- `packages/client-runtime/src/state/threadDetail.ts`
- `packages/client-runtime/src/state/threadSubagents.test.ts`
- `packages/client-runtime/src/state/threadSubagents.ts`
- `packages/client-runtime/src/work-log/threadFeed.ts`
- `packages/shared/src/orchestrationV2PendingBackgroundWork.ts`

#### [d199e8bd](https://github.com/pingdotgg/t3code/commit/d199e8bd3b5c66e1f577542df25528217923a11e) — fix(server): Antigravity threads follow rules in ~/.gemini/config/AGENTS.md and GEMINI.md (#69939)

**Excluded.** Extends Antigravity global instruction discovery to another configuration path. Retain existing provider identity, instruction scope and file access until exact per-account roots, precedence and unavailable-file tests establish behavior; quota recovery remains paused.

- `apps/server/src/provider/antigravityAuthSupport.test.ts`
- `apps/server/src/provider/antigravityAuthSupport.ts`

#### [0dfe5db8](https://github.com/pingdotgg/t3code/commit/0dfe5db862837dbf5cb2a577f57645acb8f5b7aa) — fix(opencode): a failed background subagent is named and linked in its notice (#70259)

**Excluded.** Changes OpenCode background agent failure notices and link delivery, dependent on the held background settlement chain. Preserve existing adapter and timeline row until exact linked thread identity, failure, reconnect and deduplication tests pass.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `apps/web/src/components/chat/V2LifecycleRow.tsx`
- `packages/provider-opencode/src/server/v2/adapter.ts`

### Compatible and overlap-preserving changes

- [f447321f](https://github.com/pingdotgg/t3code/commit/f447321f18b92b5e24441c4ca75d29a077036f12): Freeze already displayed message phrase matches after command-palette interaction so a late match cannot change the highlighted thread; retain existing fork search order and jump shortcuts.
- [0139a6dd](https://github.com/pingdotgg/t3code/commit/0139a6dd3b7e16bd59696f67becd22c065b84c22): Advertise Space and Shift+Space on the existing background-work scroll region; existing composed-path key claim prevents the composer consuming those keys.
- [8ec1e30c](https://github.com/pingdotgg/t3code/commit/8ec1e30ce5bc217a68f9eb05b841d77b95637d22): Clear drag highlights on drag end in existing app windows, preserving all other fork drop targets and attachment behavior. Only this patch is applied on the overlapping ChatView path.
- [52ebb9a4](https://github.com/pingdotgg/t3code/commit/52ebb9a46d91ea60ca379d6bdd573dd11013273b): Preserve the unread label for a pending steer below an already delivered steer in shared grouping and web timeline; existing mobile callers use the same grouping. Only this patch is applied on the overlapping timeline path.
- [4fbe7703](https://github.com/pingdotgg/t3code/commit/4fbe77036cf9a77e2bcd53068676135d95e41d74): Use equivalent color-mix emphasis colors rather than relative RGB on light-dark colors; retain the fork contrast boost and current diff preview.
- [89ee6624](https://github.com/pingdotgg/t3code/commit/89ee662461b6d6709d7824b80015eadad612df9a): Set four neutral palette values to explicit zero hue to avoid blue/yellow neutral mixes in older Chromium.
- [8a078c92](https://github.com/pingdotgg/t3code/commit/8a078c9297e99e3196d2a88c275cadd2ef0ea58f): Strip plus and parenthesized numeric Markdown list markers from workflow summaries; include existing unit-test cases.
- [f1f621b2](https://github.com/pingdotgg/t3code/commit/f1f621b2e73ba77ad7c25002926b280ba6b5e955): Format PR comment counts using the selected app locale; keep the pending placeholder.

All 22 commits are accounted for: eight compatible integrations and fourteen behavioral exclusions. Existing quota, permission, scheduling, release and cross-machine transfer controls remain unchanged.

## Range 16 — e0515198 through ad49dc16 (21 commits)

Genuine merge of upstream ancestry while retaining the fork for specifically identified excluded behavior. The fresh candidate integrates the ten compatible changes below.

### Behavioral exclusions

#### [e0515198](https://github.com/pingdotgg/t3code/commit/e0515198b2a17a910af9e7c40842548679339e1c) — perf(client-runtime): overlap T3 Connect shell preload with socket open (#69944)

**Excluded.** T3 Connect shell preload overlaps earlier held relay/pairing/session-cache changes; retain existing remote handshake and shell cache until stale credential, disconnect, duplicate snapshot and partial-connect cases are verified.

- `packages/client-runtime/src/state/environmentShells.ts`
- `packages/client-runtime/src/state/shellSnapshotHttp.ts`
- `packages/client-runtime/stories/ShellSync.story.ts`

#### [0f330203](https://github.com/pingdotgg/t3code/commit/0f330203de1744e39c28177639a6262dad04f95a) — fix(server): defer pending context handoffs past provider wake-up turns (#69905)

**Excluded.** Changes pending handoff delivery and run-start ordering on provider wake-up, dependent on prior held handoff and wake behavior. Preserve existing queue, permission and wake lifecycle pending exact handoff provenance, simultaneous start and failed-start regression tests.

- `apps/server/src/orchestration-v2/ContextHandoffDelivery.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/ProviderTurnStartService.ts`
- `apps/server/stories/ProviderTurnStart.story.ts`
- `apps/server/testkit/story/StubAdapter.ts`

#### [19d85c27](https://github.com/pingdotgg/t3code/commit/19d85c27c0f533b72f688cb2ed7f31effdfb0b2f) — perf(server): checkpoints no longer spend seconds on ignore checks in large repositories (#69947)

**Excluded.** Optimizes ignore checks using two separate Git processes and a changed checkpoint test fixture; prior ignored/staged restore cases remain held. Preserve the existing single check and full capture until real Git fixtures verify tracked ignored entries, newly ignored files, nested repositories, errors and changes during capture.

- `apps/server/src/vcs/GitVcsDriver.test.ts`
- `apps/server/src/vcs/checkpointCaptureIndex.ts`

#### [f35defff](https://github.com/pingdotgg/t3code/commit/f35defffbac53cf9f82dda92c43a759ebd9a6d01) — fix(web): Diff files start below a wrapped toolbar (#70322)

**Excluded.** Changes wrapping diff-toolbar layout and test dependent on previously held 5322e3fa multi-repository selection and header wrapping. Existing fork controls do not wrap; retain current header and tests until the layout and selection are adapted together. Only the independent high-contrast color hunk is integrated in the overlapping CSS.

- `apps/web/src/components/DiffPanel.browser.test.tsx`
- `apps/web/src/components/DiffPanelShell.tsx`
- `apps/web/src/index.css`

#### [07c6a255](https://github.com/pingdotgg/t3code/commit/07c6a25563a96d0a18eb0ef31a462d84267140c9) — perf(mobile): threads load about 3x faster on launch with many machines (#70306)

**Excluded.** Large mobile and web cache, restore, relay and grouped shell-update change overlaps previously held relay/session and mobile lifecycle dependencies. Keep existing storage, credential isolation and thread ordering pending actual native cold start, identity, interruption, disconnect, offline and permission tests.

- `apps/mobile-nitro/src/connection/cache.ts`
- `apps/mobile-nitro/src/connection/platform.ts`
- `apps/mobile-nitro/src/connection/runtime.ts`
- `apps/mobile-nitro/src/features/home/HomeScreen.tsx`
- `apps/mobile-nitro/src/index.tsx`
- `apps/mobile-nitro/src/state/cloud.ts`
- `apps/mobile-nitro/src/state/registry.ts`
- `apps/mobile-nitro/src/state/relaySessionRestore.ts`
- `apps/mobile-nitro/src/state/threadList.ts`
- `apps/mobile/src/connection/environment-cache-store.test.ts`
- `apps/mobile/src/connection/environment-cache-store.ts`
- `apps/mobile/src/connection/platform.ts`
- `apps/mobile/src/features/cloud/CloudAuthProvider.test.ts`
- `apps/mobile/src/features/cloud/cloudAccountService.ts`
- `apps/mobile/src/features/cloud/relaySessionRestore.ts`
- `apps/mobile/src/persistence/mobile-storage.ts`
- `apps/mobile/src/startup.ts`
- `apps/mobile/src/state/atom-registry.ts`
- `apps/mobile/src/state/thread-row-permissions-atom.ts`
- `apps/mobile/src/state/use-pending-new-tasks.ts`
- `apps/web/src/connection/platform.ts`
- `apps/web/src/connection/storage.ts`
- `packages/client-runtime/benchmarks/reactivityAndCache.test.ts`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/connection/driver.ts`
- `packages/client-runtime/src/connection/supervisor.test.ts`
- `packages/client-runtime/src/connection/supervisor.ts`
- `packages/client-runtime/src/connection/wakeups.ts`
- `packages/client-runtime/src/platform/index.ts`
- `packages/client-runtime/src/platform/jsonRowReader.ts`
- `packages/client-runtime/src/platform/serverConfigDecoding.test.ts`
- `packages/client-runtime/src/platform/serverConfigDecoding.ts`
- `packages/client-runtime/src/platform/serverConfigDigest.ts`
- `packages/client-runtime/src/platform/serverConfigReuse.ts`
- `packages/client-runtime/src/platform/shellCacheDecoding.ts`
- `packages/client-runtime/src/relay/cloudAccountService.ts`
- `packages/client-runtime/src/relay/discovery.test.ts`
- `packages/client-runtime/src/relay/discovery.ts`
- `packages/client-runtime/src/relay/index.ts`
- `packages/client-runtime/src/relay/managedRelayState.test.ts`
- `packages/client-runtime/src/relay/managedRelayState.ts`
- `packages/client-runtime/src/relay/relaySessionRestore.ts`
- `packages/client-runtime/src/rpc/session.ts`
- `packages/client-runtime/src/state/cachePersistence.ts`
- `packages/client-runtime/src/state/connections.ts`
- `packages/client-runtime/src/state/environmentServers.ts`
- `packages/client-runtime/src/state/environmentShells.ts`
- `packages/client-runtime/src/state/groupedUpdates.ts`
- `packages/client-runtime/src/state/presentation.test.ts`
- `packages/client-runtime/src/state/server.ts`
- `packages/client-runtime/src/state/session.ts`
- `packages/client-runtime/src/state/shell.ts`
- `packages/client-runtime/src/state/steadyShells.test.ts`
- `packages/client-runtime/src/state/steadyShells.ts`
- `packages/client-runtime/stories/RpcSession.story.ts`
- `packages/client-runtime/stories/ShellSync.story.ts`

#### [56e1ab69](https://github.com/pingdotgg/t3code/commit/56e1ab69f638cdb37a4baf09d7ce540d22615956) — perf(server): checkpoints in repos with many submodules finish several times faster (#69978)

**Excluded.** Changes checkpoint reuse, recursive submodule capture and capture-time ordering. Overlaps prior held checkpoint and ignore/restore work; retain full existing capture and explicit optional size cap pending real nested submodule, concurrent edit, failure, restored file and line-ending tests.

- `apps/server/src/vcs/GitVcsDriver.test.ts`
- `apps/server/src/vcs/GitVcsDriver.ts`

#### [c3d28963](https://github.com/pingdotgg/t3code/commit/c3d28963b2c8c2fa24ea8829613008160b7af5d5) — fix(chat): let side chats continue without a project when their folder is missing (#70332)

**Excluded.** Changes side-chat workspace validity and projectless continuation across surfaces; retain fork destination/project validation and policy enforcement until missing-folder, explicit projectless, remote destination and authorization regressions are verified.

- `apps/mobile-nitro/src/features/thread/ThreadWorkspaceSheet.tsx`
- `apps/mobile/src/features/threads/ThreadWorkspaceSheet.tsx`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`
- `apps/server/src/project/ThreadWorkspaceService.ts`
- `apps/web/src/components/ChatView.tsx`
- `apps/web/src/components/chat/ThreadWorkspaceDialog.tsx`
- `packages/contracts/src/orchestrationV2.ts`

#### [10275ad1](https://github.com/pingdotgg/t3code/commit/10275ad160dcccbabef9838931aaf2e5729579ad) — fix(client-runtime): an open scheduled task form keeps a value put back to what it opened with (#70331)

**Excluded.** Depends on prior excluded f32ac987 scheduled-task draft rebase helper, absent from fork, and changes rebased schedule persistence across clients. Retain existing editor behavior pending full conflict, remote update, schedule type, permissions and native editor tests.

- `apps/mobile-nitro/src/features/settings/scheduledTaskDraft.test.ts`
- `apps/mobile-nitro/src/features/settings/scheduledTaskDraft.ts`
- `apps/mobile/src/features/settings/scheduled-task-editor-state.test.ts`
- `apps/mobile/src/features/settings/scheduled-task-editor-state.ts`
- `apps/web/src/components/settings/ScheduledTasksSettings.browser.test.tsx`
- `apps/web/src/components/settings/ScheduledTasksSettings.tsx`
- `apps/web/src/components/settings/scheduledTasksSettings.logic.test.ts`
- `packages/client-runtime/src/scheduledTaskDraftRebase.ts`

#### [ed121603](https://github.com/pingdotgg/t3code/commit/ed121603dce585e039e5057c5ae09e4ca9f3b9a7) — fix(server): unarchiving an old thread no longer restarts the agent (#70073)

**Excluded.** Changes quota recovery state when unarchiving a stale thread. Respect explicit hold on quota-reset work; retain existing behavior until the owner reauthorizes this scope and exact archive/snooze/reset provenance and retry tests pass.

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/stories/ThreadLifecycle.story.ts`

#### [d7286569](https://github.com/pingdotgg/t3code/commit/d72865694f96dc3c77f27acf20d5b44d9f127cd0) — fix(server): outside MCP clients can use the issue tools they are shown (#44954)

**Excluded.** Changes external MCP issue-tool authorization and OAuth scope. Retain existing permissions and scope until explicitly authorized and caller-role, denied and wrong-environment fixtures pass.

- `apps/server/src/auth/McpOAuth.test.ts`
- `apps/server/src/auth/McpOAuth.ts`
- `apps/server/src/mcp/toolkits/issues/handlers.test.ts`
- `apps/server/src/mcp/toolkits/issues/handlers.ts`

#### [ad49dc16](https://github.com/pingdotgg/t3code/commit/ad49dc16b87e309e4b267507a85ca9fbbd06d311) — fix(server): show how outside callers reach T3 tools in analytics (#70308)

**Excluded.** Changes analytics dimensions for external callers and transport. Preserve locked-off fork telemetry and no new reporting or caller metadata pending explicit separate review.

- `apps/server/src/cli/thread.ts`
- `apps/server/src/mcp/McpHttpServer.ts`
- `apps/server/src/mcp/McpInvocationContext.ts`
- `apps/server/src/mcp/toolkits/core.test.ts`
- `apps/server/src/telemetry/AnalyticsService.test.ts`
- `apps/server/src/telemetry/AnalyticsService.ts`
- `apps/server/src/telemetry/ProviderDimensions.ts`
- `docs/internals/08_product-analytics.md`

### Compatible integrations

- [a8ef5f84](https://github.com/pingdotgg/t3code/commit/a8ef5f842b80ed7f169c725f76b0417399d0bc46): clear the existing preview relay’s debugger domains, download and focus state on release; retain generation guard and omit the earlier held pressedLocally helper.
- [9c0b0092](https://github.com/pingdotgg/t3code/commit/9c0b00920016aecf68ea5a5f3f65779b09c7373c): read only the already visible ancestor run IDs when preparing inherited model credits for PR descriptions.
- [e113ca8a](https://github.com/pingdotgg/t3code/commit/e113ca8a829c25fad0a357746efbb05be594b1f9): clear only the selected issue URL fields when opening its linked PR.
- [bce3dd19](https://github.com/pingdotgg/t3code/commit/bce3dd19790e4ed40c3f6df7a3fd486c6ea8b2e0): claim thread opens only when the thread actually becomes visible; preserve visit throttling and shared ledger ownership.
- [48bdf819](https://github.com/pingdotgg/t3code/commit/48bdf8192613d0d2a3cd38bbfb4932bb9c24c8bc): keep suggested placeholder text visibly distinct at high contrast.
- [345aa90e](https://github.com/pingdotgg/t3code/commit/345aa90eb7d53a9a6b1158c89d9cb60b6cb6882a): apply static recording cursor style through the existing Electron preload webFrame API and remove the style on cleanup.
- [0718e0e3](https://github.com/pingdotgg/t3code/commit/0718e0e37d030c531792790093f828cf390f758a): honor explicit refresh for same-revision HTML/audio/video previews; retain the fork PDF revision and grant-transition behavior because remounting on a waiting prior PDF grant can pin an expired URL. Revisit PDF refresh only with delayed-grant and native/PDF.js source tests. No asset authorization or automatic refresh changes.
- [a20200e6](https://github.com/pingdotgg/t3code/commit/a20200e6aed068d1494521febca914b1910e21d6): prevent React Native Android view flattening crash when a clipped user message is measured.
- [ab4ffa50](https://github.com/pingdotgg/t3code/commit/ab4ffa50e9207cf50d0d631d3cc33a172e512e23): block pending-question digit shortcuts during palette opening in the owner window, preserving existing escape-layer guard.
- [ffea889f](https://github.com/pingdotgg/t3code/commit/ffea889fa1ae065e4516860cffaabaf187cf30aa): recognize six conventional generated lockfile names in diff classification.

All 21 commits are accounted for: ten compatible or adapted integrations and eleven explicit behavioral exclusions. Existing permission, quota, scheduling, release, telemetry and cross-machine transfer controls remain unchanged.

## Range 17 — 6fa84840 through b4159c7b (110 commits)

Genuine merge of upstream ancestry while retaining the fork for specifically identified excluded behavior. The fresh candidate integrates 55 compatible or contextually adapted changes, with one equivalent behavior already present. The 54 exclusions below retain exact existing source on exclusive paths; on overlapping paths only the independent accepted hunks are applied.

### Behavioral exclusions

#### [6fa84840](https://github.com/pingdotgg/t3code/commit/6fa848409ff7fbe9aca3197e12979fd78acd2c22) — fix(opencode): a turn ends as interrupted when the server dies before answering its last message (#70338)

**Excluded.** Changes OpenCode interruption and terminal settlement when the server dies. Retain the fork’s existing recovery behavior pending exact early-exit, reconnect, failed-answer and newer-turn tests.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [43a8cc64](https://github.com/pingdotgg/t3code/commit/43a8cc64f9f715a2a56639d7c9cde90da9b5a491) — perf(server): a client's messages no longer queue one by one for compression (#69969)

**Excluded.** Reworks socket framing and compression queue, crossing the fork desktop Traffic physical-frame accounting and earlier held relay behavior. Retain existing framing until ordered messages, backpressure, reconnect and exact traffic accounting pass.

- `apps/server/src/rpcFrameSocket.test.ts`
- `apps/server/src/rpcFrameSocket.ts`
- `apps/server/src/server.ts`
- `apps/server/src/ws.test.ts`
- `apps/server/src/ws.ts`
- `packages/shared/src/socketFrameParts.ts`

#### [20680a0a](https://github.com/pingdotgg/t3code/commit/20680a0adbda74ccffe29f5025fc9983f3464c75) — fix(server): batched messages no longer hold up pings or desktop clients (#70370)

**Excluded.** Depends on the held socket-batching implementation and changes ping/desktop delivery timing. Keep existing framing, ordering and traffic accounting until the coupled changes are verified.

- `apps/server/src/rpcFrameSocket.test.ts`
- `apps/server/src/rpcFrameSocket.ts`
- `apps/server/src/ws.test.ts`

#### [c0411928](https://github.com/pingdotgg/t3code/commit/c0411928a7b3eb9a5fd9a7c453b6f3f7dc2a555c) — fix(provider-muse): a finished workflow no longer stays running after Stop (#70373)

**Excluded.** Changes Muse workflow Stop owner/alias and command settlement, relying on previously held workflow stop behavior. Retain existing owner checks until same-owner, wrong-owner, interrupted and already-finished fixtures pass.

- `packages/provider-muse/src/server/adapter.test.ts`
- `packages/provider-muse/src/server/adapter.ts`

#### [6d6c40a6](https://github.com/pingdotgg/t3code/commit/6d6c40a616eb793165a9cf45107d79f0aa4580ba) — feat(mobile): see which commit the app is running from Settings → About (#70375)

**Excluded.** Changes React mobile Metro build identity and About update display. Retain fork release identity and update availability gates pending exact fork endpoint, release build and native About tests.

- `apps/mobile/metro.base.js`
- `apps/mobile/metro.config.js`
- `apps/mobile/src/features/settings/SettingsAboutRouteScreen.tsx`
- `apps/mobile/src/features/updates/app-updates.ts`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/mobile/src/types/mobile-build-info.d.ts`

#### [8e884b77](https://github.com/pingdotgg/t3code/commit/8e884b7715e3c8d109e990d2aac781fb7011e7ed) — fix(server): a remote task's result no longer reopens a finished turn (#70325)

**Excluded.** Changes remote delegated result terminal settlement, overlapping held remote task and wake changes. Preserve current turn lifecycle until delayed, duplicate, cancelled and newer-run results are tested.

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/RemoteDelegatedTask.test.ts`

#### [2d1a6c01](https://github.com/pingdotgg/t3code/commit/2d1a6c01ea47442df7a4904f09a9062b260b220b) — fix(server): threads an agent launches on a linked machine stay visible (#70324)

**Excluded.** Changes linked-machine MCP origin, scope and agent context budget. Preserve current authorization and instruction budget pending explicit scope, provenance and wrong-environment tests.

- `apps/server/src/mcp/McpHttpServer.ts`
- `apps/server/src/mcp/McpToolAccess.ts`
- `apps/server/src/mcp/advertisedJsonSchema.ts`
- `apps/server/src/mcp/linkOrigin.test.ts`
- `apps/server/src/mcp/toolkits/project/handlers.ts`
- `apps/server/src/mcp/toolkits/project/tools.ts`
- `apps/server/src/peer/PeerForwarding.test.ts`
- `apps/server/src/provider/agentContextBudget.json`

#### [0f2251d3](https://github.com/pingdotgg/t3code/commit/0f2251d3580bd442ab4fe924a92db4c790cfb173) — fix(web): popped-out threads keep following and paging while the main window is hidden (#70371)

**Excluded.** Changes LegendList/timeline follow and paging across popped-out windows, including dependency patches. Retain fork citations, scrolling and sidebar mounts pending real view, hidden-window and reconnect tests.

- `apps/web/src/components/chat/MessagesTimeline.browser.test.tsx`
- `apps/web/src/components/chat/MessagesTimeline.tsx`
- `apps/web/src/components/chat/useTimelineFollow.ts`
- `apps/web/src/components/chat/useTimelinePositionRestore.test.ts`
- `apps/web/src/components/chat/useTimelinePositionRestore.ts`
- `docs/internals/10_web-ui.md`
- `patches/@legendapp__list@3.9.0.patch`
- `pnpm-lock.yaml`

#### [54dde33d](https://github.com/pingdotgg/t3code/commit/54dde33dc86c97f65c5a4d6bcb1e860f8b52c30f) — feat(mobile-nitro): see which commit the app is running from Settings → About (#70380)

**Excluded.** Changes Nitro bundle build identity, release identity script and About link. Keep fork release/endpoint behavior pending paired React/Nitro signed build and native About verification.

- `apps/mobile-nitro/app.json`
- `apps/mobile-nitro/bundler/buildCommit.ts`
- `apps/mobile-nitro/scripts/ios-release-identity.ts`
- `apps/mobile-nitro/src/build-commit.d.ts`
- `apps/mobile-nitro/src/features/settings/AboutScreens.tsx`
- `apps/mobile/src/features/settings/SettingsAboutRouteScreen.tsx`
- `knip.jsonc`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/appCommit.ts`

#### [12f0da8e](https://github.com/pingdotgg/t3code/commit/12f0da8eba8afccabdaa3a3414587f747df6b9c5) — fix(server): a settle script no longer runs while a damaged thread may use its worktree (#70292)

**Excluded.** Changes damaged-thread settlement script/worktree lifecycle. Preserve current settle policy pending exact damaged state, concurrent use, failed repair and workspace ownership tests.

- `apps/server/src/orchestration-v2/ProjectionStore.test.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/ThreadSettlementService.ts`

#### [46b54950](https://github.com/pingdotgg/t3code/commit/46b54950f7bdf7f5ac0403166ddd34f1d337ea77) — fix(opencode): report executed model on completed turns (#70126)

**Excluded.** Changes executed-model attribution for OpenCode completion; depends on earlier held recovery and history behavior. Retain current account/model attribution pending exact completed, resumed and interrupted events.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `apps/server/testkit/fixtures/opencode2_simple/output.ts`
- `packages/provider-opencode/src/server/adapter.test.ts`
- `packages/provider-opencode/src/server/adapter.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [b6aa8814](https://github.com/pingdotgg/t3code/commit/b6aa88149a3f3cfef17a7370e86c15fe6d70c3c1) — fix(shared): [Bug Hunter] search for decimal and version numbers like 3.14 or 1.2.3 in the Browser address bar (#70127)

**Excluded.** Changes browser address classification for version and decimal-looking input, intersecting earlier held private-host parsing behavior. Retain existing navigation until literal/private host, schemes and search-routing fixtures pass.

- `packages/shared/src/preview.test.ts`
- `packages/shared/src/preview.ts`

#### [38eb07b7](https://github.com/pingdotgg/t3code/commit/38eb07b7a3d2f381d23fa6a289f543ae83deb7b3) — fix(opencode): background commands started during a reconnect show their real status (#70374)

**Excluded.** Changes OpenCode background-command reconnect status. Preserve existing adapter lifecycle pending correlated task, duplicate callback, stop and reconnect tests.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [506aaf99](https://github.com/pingdotgg/t3code/commit/506aaf99c18b5ba1509814f15c69e15b75e8b4ca) — perf(server): a turn's baseline no longer waits for the folder scan (#69638)

**Excluded.** Changes checkpoint baseline capture ordering relative to folder scan, overlapping prior held capture/restore optimizations. Retain full existing capture and explicit optional size limit pending concurrent edit and restore fixtures.

- `apps/server/src/orchestration-v2/CheckpointService.test.ts`
- `apps/server/src/orchestration-v2/CheckpointService.ts`

#### [d759d3de](https://github.com/pingdotgg/t3code/commit/d759d3de5ac69f0c5774ef03f6121c55eb2bed08) — fix(mobile-nitro): preserve prompts when cloning into existing projects (#70121)

**Excluded.** Changes Nitro project clone prompt navigation/reassignment. Retain existing draft and destination validation pending native navigation, existing project, cancellation and authorization tests.

- `apps/mobile-nitro/src/features/projects/AddProjectScreens.tsx`
- `apps/mobile-nitro/src/features/projects/addProject.ts`

#### [2c04c4c3](https://github.com/pingdotgg/t3code/commit/2c04c4c3b9648ab5196563fb984c39e8cacb00e7) — fix(mobile-nitro): overflowing horizontal rows scroll to their end (#70043)

**Excluded.** Changes Nitro native horizontal row scrolling/engine and dependency patch. Retain existing native behavior pending actual scrolling, focus, gesture and signed build tests.

- `apps/mobile-nitro/src/features/thread/AttachmentStrip.tsx`
- `apps/mobile-nitro/src/features/thread/ThreadWorkflowGroup.tsx`
- `apps/mobile-nitro/src/features/workflows/WorkflowsScreen.tsx`
- `patches/nitro-ui-layout-starlight@0.6.1.patch`
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`

#### [83821b37](https://github.com/pingdotgg/t3code/commit/83821b37d6dcaf962ddbf22facaa6535b3fbf43e) — fix(opencode): keep completed replies intact after reconnecting (#70164)

**Excluded.** Changes OpenCode completed replay and history after reconnect, dependent on prior held lifecycle. Preserve current history and settlement until duplicate, stale and interrupted reconnect cases pass.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [26d5ea2a](https://github.com/pingdotgg/t3code/commit/26d5ea2a22f85bd075277026674b160f214838b5) — fix(server): moving a thread no longer stalls or fails after its branch is deleted (#70335)

**Excluded.** Changes thread move Git handoff after branch deletion. Retain existing handoff/worktree validation pending missing branch, wrong environment, concurrent move and cleanup tests. Only independent accepted hunks are applied on overlapping paths.

- `apps/server/src/peer/handoff/HandoffGit.test.ts`
- `apps/server/src/peer/handoff/HandoffGit.ts`

#### [70f5a9f9](https://github.com/pingdotgg/t3code/commit/70f5a9f96ff54088e2e8d275a1280e0a80a21f36) — fix(server): Claude accounts that share a projects folder keep the session on switch (#70118)

**Excluded.** Changes Claude account identity/session reuse when project folders overlap. Preserve fork account/credential separation pending identity, account switch, project env and reconnect tests.

- `apps/server/src/provider/Drivers/ClaudeDriver.ts`
- `apps/server/src/provider/Drivers/ClaudeHome.test.ts`
- `apps/server/src/provider/Drivers/ClaudeHome.ts`
- `docs/user/providers-claude.md`

#### [323ffda8](https://github.com/pingdotgg/t3code/commit/323ffda83df0d3b3daabd02a267a294297d3efe2) — fix(server): agents no longer read unmeasured machine pressure as calm (#70405)

**Excluded.** Changes machine pressure reporting, telemetry and MCP schema. Preserve current telemetry lock and agent schema pending separate review of unknown samples and authorization.

- `apps/server/benchmarks/WireTransferBenchmarkLayers.integration.ts`
- `apps/server/src/mcp/toolkits/environment/handlers.test.ts`
- `apps/server/src/mcp/toolkits/environment/handlers.ts`
- `apps/server/src/mcp/toolkits/environment/tools.ts`
- `apps/server/src/resourceTelemetry/HostResources.ts`
- `apps/server/src/ws.test.ts`

#### [928ee80c](https://github.com/pingdotgg/t3code/commit/928ee80cac1ca3dd93ff20bb5f22a8b2c4cade8a) — fix(server): report the correct resolution for older guest requests (#70419)

**Excluded.** Changes guest request resolution reporting, overlapping prior held guest restart behavior. Retain current guest lifecycle until old request, stale response, cancellation and role tests pass.

- `apps/server/src/milestones/OrchestrationMilestones.test.ts`
- `apps/server/src/orchestration-v2/GuestShareDecider.ts`

#### [bd7e2bbc](https://github.com/pingdotgg/t3code/commit/bd7e2bbc29c4e114a7542bfde18f80294a24123b) — perf(server): resolving a path waits for the event loop once instead of once per folder (#69330)

**Excluded.** Changes global realpath resolution behavior and lockfile, spanning file-access boundaries. Retain existing filesystem path resolution pending symlink, permission, missing path and concurrent path changes.

- `apps/server/src/workspace/effectRealPath.test.ts`
- `patches/@effect__platform-node-shared@4.2.2.patch`
- `pnpm-lock.yaml`

#### [541c38fc](https://github.com/pingdotgg/t3code/commit/541c38fc5634f4f87d18ce24ef48cacc243e4ee2) — fix(server): recover threads hidden by false delegation claims (#70432)

**Excluded.** Changes peer delegation claims and persisted recovery/provenance, dependent on prior held delegation changes. Preserve current authorization until stale/false claims, concurrent start and role tests pass.

- `apps/server/src/auth/EnvironmentAuth.ts`
- `apps/server/src/auth/McpOAuth.ts`
- `apps/server/src/environment/ServerEnvironment.ts`
- `apps/server/src/mcp/McpInvocationContext.ts`
- `apps/server/src/mcp/toolkits/thread/handlers.ts`
- `apps/server/src/mcp/toolkits/thread/tools.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/RemoteDelegatedTask.test.ts`
- `apps/server/src/orchestration-v2/remoteDelegatedTask.ts`
- `apps/server/src/peer/PeerMcpClient.ts`
- `apps/server/src/peer/RemoteDelegation.test.ts`
- `apps/server/src/peer/RemoteDelegation.ts`
- `packages/contracts/src/environment.ts`
- `packages/contracts/src/orchestrationV2.ts`
- `packages/contracts/src/orchestratorMcp.ts`
- `packages/shared/src/t3McpToolPresentation.ts`

#### [7f344528](https://github.com/pingdotgg/t3code/commit/7f344528b60b1de460e8cb8176f68f7be6e2403b) — feat: hold phone alerts for finished turns while you're at your computer (#70434)

**Excluded.** Adds desktop-presence notification suppression, background policy and telemetry across clients. Retain existing notification, KeepAwake and relay behavior until explicit review and native visibility/disconnect/delivery tests pass. Only independent iPad question sizing hunk is integrated in overlapping ThreadDetailScreen. Only independent accepted hunks are applied on overlapping paths.

- `apps/mobile-nitro/src/features/settings/NotificationsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/ScopedSettingSwitch.tsx`
- `apps/mobile/src/features/settings/SettingsNotificationsRouteScreen.tsx`
- `apps/mobile/src/features/threads/ThreadDetailScreen.tsx`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/server/src/background/BackgroundPolicy.ts`
- `apps/server/src/background/KeepAwake.ts`
- `apps/server/src/environment/ServerEnvironment.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/policy/fixtures/current.json`
- `apps/server/src/relay/AgentAwarenessRelay.test.ts`
- `apps/server/src/relay/AgentAwarenessRelay.ts`
- `apps/server/src/serverRuntimeStartup.test.ts`
- `apps/web/src/components/settings/PhoneAlertHoldSetting.tsx`
- `apps/web/src/components/settings/SettingsPanels.tsx`
- `apps/web/src/components/settings/settingsSearch.ts`
- `apps/web/src/components/settings/useAvailableSettingsSearchItems.ts`
- `apps/web/src/connection/clientMetadata.ts`
- `apps/web/src/i18n/translations/de.json`
- `apps/web/src/i18n/translations/en.json`
- `apps/web/src/i18n/translations/es.json`
- `apps/web/src/i18n/translations/fr.json`
- `apps/web/src/i18n/translations/ja.json`
- `apps/web/src/i18n/translations/ko.json`
- `apps/web/src/i18n/translations/pl.json`
- `apps/web/src/i18n/translations/pt-BR.json`
- `apps/web/src/i18n/translations/ru.json`
- `apps/web/src/i18n/translations/sv.json`
- `apps/web/src/i18n/translations/zh.json`
- `apps/web/src/lib/backgroundActivityReporter.ts`
- `docs/user/remote-access.md`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/phoneAlertHold.ts`
- `packages/contracts/src/environment.ts`
- `packages/contracts/src/settings.ts`

#### [9b6c2816](https://github.com/pingdotgg/t3code/commit/9b6c2816db9ecccab3e9f9ebec92a815ab472851) — fix(server): side chats and subagents move with their parent across projects (#70440)

**Excluded.** Changes cross-project movement of parent, side-chat and subagent threads. Preserve existing workspace and authorization validation pending exact ownership, target, failed movement and concurrent lifecycle tests.

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/ThreadManagementService.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`
- `apps/server/src/project/ThreadWorkspaceService.ts`
- `docs/user/thread-sidebar.md`

#### [758f962d](https://github.com/pingdotgg/t3code/commit/758f962dae294ccb065864fe5a0b7fe0a97cc067) — perf(server): skip projection reads for archived child threads (#70213)

**Excluded.** Skips projection reads for archived child threads in provider/session lifecycle. Preserve existing read and lifecycle behavior pending archived, restored and changing child-state tests. Only independent accepted hunks are applied on overlapping paths.

- `apps/server/src/orchestration-v2/ProviderSessionManager.test.ts`
- `apps/server/src/orchestration-v2/ProviderSessionManager.ts`

#### [fbe592ac](https://github.com/pingdotgg/t3code/commit/fbe592ace0a79c8c0a238bf5b15843191929d417) — fix(server): tell the sending agent when background work refuses its message (#70439)

**Excluded.** Changes remote delegation send refusal, queue and notification delivery. Keep existing delivery and permissions until refusal, duplicate, stale, interrupted and wrong-scope cases are tested.

- `apps/server/src/mcp/OrchestratorMcpService.ts`
- `apps/server/src/orchestration-v2/NotificationMailbox.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/peer/RemoteDelegation.test.ts`
- `apps/server/src/peer/RemoteDelegation.ts`
- `apps/server/stories/QueueAndHolds.story.ts`
- `packages/contracts/src/orchestratorMcp.ts`

#### [164e0b74](https://github.com/pingdotgg/t3code/commit/164e0b7474591c5f6fdf690657b3f050f4a37a6c) — fix(server): returning to a provider after a rewind no longer shows an extra context handoff (#70239)

**Excluded.** Changes provider handoff after rewind; overlaps earlier held handoff/rewind lifecycle. Retain current provenance and history until rewind, provider switch and failed handoff tests pass.

- `apps/server/src/orchestration-v2/ProviderTurnStartService.ts`
- `apps/server/stories/ProviderSwitch.story.ts`

#### [ef0b4ab5](https://github.com/pingdotgg/t3code/commit/ef0b4ab507a36ea845bfc4aec613229d20221268) — perf(server): sending a message no longer counts every message in the thread (#70233)

**Excluded.** Changes orchestration message-count shortcut and persistence control reads. Retain full existing read behavior pending exact count, concurrent update, malformed/legacy history and permission tests.

- `apps/server/src/orchestration-v2/Orchestrator.control-reads.test.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`

#### [83042300](https://github.com/pingdotgg/t3code/commit/830423002443e7a5513b1b05e4629726ffef4f37) — perf(mobile): an idle Android app no longer wakes on every screen refresh (#70457)

**Excluded.** Changes Android native frame scheduling and lifecycle/power behavior. Retain existing native scheduler pending idle, foreground, animation and gesture tests.

- `apps/mobile/modules/t3-native-controls/android/build.gradle`
- `apps/mobile/modules/t3-native-controls/android/src/main/java/expo/modules/t3nativecontrols/IdleFrames.kt`
- `apps/mobile/modules/t3-native-controls/android/src/main/java/expo/modules/t3nativecontrols/T3IdleFramesPackage.kt`
- `apps/mobile/modules/t3-native-controls/android/src/main/java/expo/modules/t3nativecontrols/T3NativeControlsModule.kt`
- `apps/mobile/modules/t3-native-controls/android/src/test/java/expo/modules/t3nativecontrols/IdleFramesTest.kt`
- `apps/mobile/src/App.tsx`
- `apps/mobile/src/lib/idleFrames.ts`

#### [6bbdef93](https://github.com/pingdotgg/t3code/commit/6bbdef9362e4101d5eaae7342c297cac68d46404) — fix(client-runtime): prompt links open your project on a self-hosted Forgejo (#70276)

**Excluded.** Broadens prompt link routing with anyHost during startup/hosted links; changes host/port vouching and clone trust. Preserve strict existing project and host routing pending wrong-host, port, unknown and startup cases.

- `apps/mobile-nitro/src/features/prompt-links/newTaskPromptLink.ts`
- `apps/mobile/src/features/prompt-links/newTaskPromptLink.ts`
- `apps/web/src/components/promptLinks/HostedPromptLinkLanding.tsx`
- `apps/web/src/routes/_chat.new.tsx`
- `docs/user/prompt-links.md`
- `packages/client-runtime/src/promptLinks.test.ts`
- `packages/client-runtime/src/promptLinks.ts`

#### [e44f031a](https://github.com/pingdotgg/t3code/commit/e44f031a1130c4d1adbbf31c89f7d67a00c1c519) — fix(web): a reopened thread opens where it stays when a short old copy catches up (#70518)

**Excluded.** Changes short-cache resync viewport/linked thread syncing projection and timeline. Retain fork citation and scroll behavior pending actual stale/short cache, minimap and linked/thread-switch fixtures.

- `apps/web/src/components/chat/LinkedThreadPane.tsx`
- `apps/web/src/components/chat/MessagesTimeline.browser.test.tsx`
- `apps/web/src/components/chat/MessagesTimeline.logic.ts`
- `apps/web/src/components/chat/MessagesTimeline.tsx`
- `apps/web/src/components/chat/ReadOnlyThreadTimeline.tsx`
- `apps/web/src/components/chat/ThreadTimeline.tsx`
- `apps/web/src/state/entities.ts`
- `apps/web/src/state/linkedThreadView.ts`

#### [9ed15ebc](https://github.com/pingdotgg/t3code/commit/9ed15ebc47d9f639541004bb7aa436b7636d6439) — fix: Labs no longer hides a section behind a secret search phrase (#70534)

**Excluded.** Removes hidden Settings across clients, conflicting with fork Labs and existing removal of shared hidden-settings helper. Retain current fork Labs until explicit UI redesign and parity tests.

- `apps/mobile-nitro/src/features/settings/LabsScreen.tsx`
- `apps/mobile-nitro/src/features/settings/SettingsScreen.tsx`
- `apps/mobile-nitro/src/state/preferences.logic.test.ts`
- `apps/mobile-nitro/src/state/preferences.logic.ts`
- `apps/mobile/src/features/layout/workspace/WorkspaceToolbar.tsx`
- `apps/mobile/src/features/settings/SettingsRouteScreen.tsx`
- `apps/mobile/src/features/settings/ThreadSettingsSections.tsx`
- `apps/mobile/src/features/settings/useHiddenSettings.ts`
- `apps/mobile/src/i18n/translations/de.json`
- `apps/mobile/src/i18n/translations/en.json`
- `apps/mobile/src/i18n/translations/es.json`
- `apps/mobile/src/i18n/translations/fr.json`
- `apps/mobile/src/i18n/translations/ja.json`
- `apps/mobile/src/i18n/translations/ko.json`
- `apps/mobile/src/i18n/translations/pl.json`
- `apps/mobile/src/i18n/translations/pt-BR.json`
- `apps/mobile/src/i18n/translations/ru.json`
- `apps/mobile/src/i18n/translations/sv.json`
- `apps/mobile/src/i18n/translations/zh.json`
- `apps/mobile/src/persistence/mobile-preferences.ts`
- `apps/web/src/components/settings/LabsSettingsPanel.tsx`
- `apps/web/src/components/settings/SettingsSidebarNav.tsx`
- `apps/web/src/components/settings/settingsSearch.test.ts`
- `apps/web/src/components/settings/settingsSearch.ts`
- `apps/web/src/components/settings/useAvailableSettingsSearchItems.ts`
- `apps/web/src/i18n/translations/de.json`
- `apps/web/src/i18n/translations/en.json`
- `apps/web/src/i18n/translations/es.json`
- `apps/web/src/i18n/translations/fr.json`
- `apps/web/src/i18n/translations/ja.json`
- `apps/web/src/i18n/translations/ko.json`
- `apps/web/src/i18n/translations/pl.json`
- `apps/web/src/i18n/translations/pt-BR.json`
- `apps/web/src/i18n/translations/ru.json`
- `apps/web/src/i18n/translations/sv.json`
- `apps/web/src/i18n/translations/zh.json`
- `packages/client-runtime/package.json`
- `packages/client-runtime/src/hiddenSettings.ts`
- `packages/contracts/src/settings.ts`

#### [ededc82f](https://github.com/pingdotgg/t3code/commit/ededc82fb36ab3d8acfe400e02f0487ae1a889bf) — perf(mobile): cut cold launch and reconnect time across iOS and Android (#70499)

**Excluded.** Broad native/mobile startup, cache, storage, auth, relay and grouped shell/session change depends on withheld 07c6a255. Preserve fork multi-machine state, credential and native lifecycle until cold launch, reconnect, offline and permission tests.

- `apps/mobile-nitro/src/features/settings/EnvironmentScreen.tsx`
- `apps/mobile-nitro/src/state/environments.ts`
- `apps/mobile/index.ts`
- `apps/mobile/metro.base.js`
- `apps/mobile/src/App.tsx`
- `apps/mobile/src/connection/background-activity.ts`
- `apps/mobile/src/connection/catalog-store.ts`
- `apps/mobile/src/connection/environment-cache-store.test.ts`
- `apps/mobile/src/connection/environment-cache-store.ts`
- `apps/mobile/src/connection/environment-owned-data-cleanup.ts`
- `apps/mobile/src/connection/runtime.ts`
- `apps/mobile/src/connection/storage.test.ts`
- `apps/mobile/src/connection/storage.ts`
- `apps/mobile/src/features/agent-awareness/remoteRegistration.test.ts`
- `apps/mobile/src/features/agent-awareness/remoteRegistration.ts`
- `apps/mobile/src/features/cloud/CloudAuthProvider.test.ts`
- `apps/mobile/src/features/cloud/cloudAccountService.ts`
- `apps/mobile/src/features/cloud/dpop.ts`
- `apps/mobile/src/features/connection/ConnectDeviceApprovalCoordinator.tsx`
- `apps/mobile/src/features/connection/permissionUpdateNotice.ts`
- `apps/mobile/src/features/home/HomeRouteScreen.tsx`
- `apps/mobile/src/features/home/HomeScreen.tsx`
- `apps/mobile/src/features/home/home-launch-splash.test.ts`
- `apps/mobile/src/features/home/home-launch-splash.ts`
- `apps/mobile/src/features/home/swipe-row-activation.ts`
- `apps/mobile/src/features/home/thread-swipe-actions.tsx`
- `apps/mobile/src/features/home/useThreadListActions.test.ts`
- `apps/mobile/src/features/home/useThreadListActions.ts`
- `apps/mobile/src/features/layout/workspace/WorkspaceRootScreen.android.tsx`
- `apps/mobile/src/features/layout/workspace/WorkspaceToolbar.tsx`
- `apps/mobile/src/features/layout/workspace/workspace-selection-store.ts`
- `apps/mobile/src/features/observability/observe.ts`
- `apps/mobile/src/features/settings/EnvironmentRoutesSection.tsx`
- `apps/mobile/src/features/settings/components/SettingsEnvironmentFilterHeader.tsx`
- `apps/mobile/src/features/settings/settings-environment-filter.tsx`
- `apps/mobile/src/features/threads/NewTaskDraftScreen.tsx`
- `apps/mobile/src/features/threads/NewTaskRouteScreen.tsx`
- `apps/mobile/src/features/threads/ThreadNavigationSidebar.tsx`
- `apps/mobile/src/features/threads/new-task-flow-provider.test.tsx`
- `apps/mobile/src/features/threads/new-task-flow-provider.tsx`
- `apps/mobile/src/features/threads/thread-list-items.tsx`
- `apps/mobile/src/features/threads/threadList.ts`
- `apps/mobile/src/features/threads/use-new-task-project-defaults.ts`
- `apps/mobile/src/features/threads/use-new-task-project-scopes.ts`
- `apps/mobile/src/features/voice-input/VoiceInputProvider.tsx`
- `apps/mobile/src/features/voice-input/voiceDestination.test.ts`
- `apps/mobile/src/features/voice-input/voiceDestination.ts`
- `apps/mobile/src/i18n/I18nProvider.tsx`
- `apps/mobile/src/i18n/savedLanguage.ts`
- `apps/mobile/src/launch-reads-entry.ts`
- `apps/mobile/src/lib/launch-splash.ts`
- `apps/mobile/src/lib/launchDatabase.ts`
- `apps/mobile/src/lib/launchPaintGate.test.ts`
- `apps/mobile/src/lib/launchPaintGate.ts`
- `apps/mobile/src/lib/launchReads.ts`
- `apps/mobile/src/lib/launchSettled.ts`
- `apps/mobile/src/lib/launchURL.ts`
- `apps/mobile/src/lib/liveFetch.ts`
- `apps/mobile/src/lib/makeLiveFetch.test.ts`
- `apps/mobile/src/lib/makeLiveFetch.ts`
- `apps/mobile/src/lib/projectFaviconDatabaseCache.test.ts`
- `apps/mobile/src/lib/projectFaviconDatabaseCache.ts`
- `apps/mobile/src/lib/storage.test.ts`
- `apps/mobile/src/native/NativeWorkspaceColumns.ios.tsx`
- `apps/mobile/src/native/deviceHinge.ios.ts`
- `apps/mobile/src/native/deviceHinge.ts`
- `apps/mobile/src/native/hinge-memory.test.ts`
- `apps/mobile/src/native/hinge-memory.ts`
- `apps/mobile/src/native/native-layout-metrics.tsx`
- `apps/mobile/src/native/nativeWebSocket.ios.test.ts`
- `apps/mobile/src/native/nativeWebSocket.ios.ts`
- `apps/mobile/src/native/nativeWebSocket.ts`
- `apps/mobile/src/persistence/imperative.ts`
- `apps/mobile/src/persistence/layer.ts`
- `apps/mobile/src/persistence/mobile-database.test.ts`
- `apps/mobile/src/persistence/mobile-database.testkit.ts`
- `apps/mobile/src/persistence/mobile-database.ts`
- `apps/mobile/src/persistence/mobile-preferences.ts`
- `apps/mobile/src/persistence/mobile-secure-storage.ts`
- `apps/mobile/src/reactCompilerCoverage.test.ts`
- `apps/mobile/src/startup.ts`
- `apps/mobile/src/state/assets.test.ts`
- `apps/mobile/src/state/assets.ts`
- `apps/mobile/src/state/atom-registry.ts`
- `apps/mobile/src/state/auth.ts`
- `apps/mobile/src/state/client-cache-state.ts`
- `apps/mobile/src/state/composer-attachment-uploads.test.ts`
- `apps/mobile/src/state/composer-attachment-uploads.ts`
- `apps/mobile/src/state/launch-fresh.ts`
- `apps/mobile/src/state/preferences.test.ts`
- `apps/mobile/src/state/presentation.ts`
- `apps/mobile/src/state/projectClones.ts`
- `apps/mobile/src/state/server.ts`
- `apps/mobile/src/state/shell.ts`
- `apps/mobile/src/state/startup-shells.test.ts`
- `apps/mobile/src/state/startup-shells.ts`
- `apps/mobile/src/state/thread-row-permissions-atom.ts`
- `apps/mobile/src/state/thread-row-permissions.test.ts`
- `apps/mobile/src/state/thread-row-permissions.ts`
- `apps/mobile/src/state/threadOutboxDelivery.permissions.test.ts`
- `apps/mobile/src/state/threadOutboxDelivery.test.ts`
- `apps/mobile/src/state/threadOutboxDelivery.ts`
- `apps/mobile/src/state/threads.ts`
- `apps/mobile/src/state/use-composer-drafts.ts`
- `apps/mobile/src/state/use-pending-new-tasks.ts`
- `apps/mobile/src/state/use-thread-pr.demand.test.tsx`
- `apps/mobile/src/state/use-thread-pr.ts`
- `apps/mobile/src/state/vcs.ts`
- `apps/mobile/src/widgets/useSubscriptionUsage.test.ts`
- `apps/mobile/src/widgets/useSubscriptionUsage.ts`
- `docs/internals/04_environment-auth.md`
- `docs/internals/09_connection-runtime.md`
- `packages/client-runtime/benchmarks/routingAndFailover.test.ts`
- `packages/client-runtime/src/authorization/remote.ts`
- `packages/client-runtime/src/authorization/service.ts`
- `packages/client-runtime/src/connection/compatibility.ts`
- `packages/client-runtime/src/connection/driver.ts`
- `packages/client-runtime/src/connection/headerAddressStore.ts`
- `packages/client-runtime/src/connection/index.ts`
- `packages/client-runtime/src/connection/layer.ts`
- `packages/client-runtime/src/connection/model.ts`
- `packages/client-runtime/src/connection/outdatedHostUpdate.test.ts`
- `packages/client-runtime/src/connection/resolver.ts`
- `packages/client-runtime/src/connection/routes.ts`
- `packages/client-runtime/src/connection/supervisor.test.ts`
- `packages/client-runtime/src/connection/supervisor.ts`
- `packages/client-runtime/src/environment/endpoint.ts`
- `packages/client-runtime/src/environmentPage.test.ts`
- `packages/client-runtime/src/environmentPage.ts`
- `packages/client-runtime/src/platform/homeShellRow.ts`
- `packages/client-runtime/src/platform/hostYield.test.ts`
- `packages/client-runtime/src/platform/hostYield.ts`
- `packages/client-runtime/src/platform/index.ts`
- `packages/client-runtime/src/platform/jsonRowReader.ts`
- `packages/client-runtime/src/platform/launchQuiet.test.ts`
- `packages/client-runtime/src/platform/launchQuiet.ts`
- `packages/client-runtime/src/platform/persistence.ts`
- `packages/client-runtime/src/platform/runEach.ts`
- `packages/client-runtime/src/platform/serverConfigDecoding.test.ts`
- `packages/client-runtime/src/platform/serverConfigDecoding.ts`
- `packages/client-runtime/src/platform/serverConfigDigest.ts`
- `packages/client-runtime/src/platform/serverConfigReuse.ts`
- `packages/client-runtime/src/platform/storageDocument.ts`
- `packages/client-runtime/src/projectFaviconCache.test.ts`
- `packages/client-runtime/src/projectFaviconCache.ts`
- `packages/client-runtime/src/relay/cloudAccountService.ts`
- `packages/client-runtime/src/relay/discovery.test.ts`
- `packages/client-runtime/src/relay/discovery.ts`
- `packages/client-runtime/src/relay/managedRelay.test.ts`
- `packages/client-runtime/src/relay/managedRelay.ts`
- `packages/client-runtime/src/relay/managedRelayState.test.ts`
- `packages/client-runtime/src/relay/relaySessionRestore.ts`
- `packages/client-runtime/src/rpc/client.ts`
- `packages/client-runtime/src/rpc/http.test.ts`
- `packages/client-runtime/src/rpc/http.ts`
- `packages/client-runtime/src/rpc/session.ts`
- `packages/client-runtime/src/state/assets.ts`
- `packages/client-runtime/src/state/auth.ts`
- `packages/client-runtime/src/state/connections.ts`
- `packages/client-runtime/src/state/environmentServers.ts`
- `packages/client-runtime/src/state/environmentShells.ts`
- `packages/client-runtime/src/state/environmentStreams.ts`
- `packages/client-runtime/src/state/groupedUpdates.ts`
- `packages/client-runtime/src/state/presentation.test.ts`
- `packages/client-runtime/src/state/relayDiscovery.ts`
- `packages/client-runtime/src/state/server.test.ts`
- `packages/client-runtime/src/state/server.ts`
- `packages/client-runtime/src/state/shell.test.ts`
- `packages/client-runtime/src/state/shell.ts`
- `packages/client-runtime/src/state/shellPullRequests.ts`
- `packages/client-runtime/src/state/threadSettled.ts`
- `packages/client-runtime/src/state/threadShell.test.ts`
- `packages/client-runtime/src/state/threadShell.ts`
- `packages/client-runtime/src/state/threadTagFilter.ts`
- `packages/client-runtime/src/state/vcs.ts`
- `packages/client-runtime/stories/Authorization.story.ts`
- `packages/client-runtime/stories/ConnectionLifecycle.story.ts`
- `packages/client-runtime/stories/RpcSession.story.ts`
- `packages/client-runtime/stories/ServerLifecycle.story.ts`
- `packages/client-runtime/stories/ShellSync.story.ts`
- `packages/client-runtime/testkit/FakePlatform.ts`
- `packages/client-runtime/testkit/story/Server.ts`
- `packages/shared/src/url.test.ts`
- `packages/shared/src/url.ts`

#### [9f55f87a](https://github.com/pingdotgg/t3code/commit/9f55f87ab2c6a412d6e3f14b17b31259aaa3b650) — fix(cursor): keep invalid model option combinations from being picked (#70552)

**Excluded.** Changes Cursor model availability and selection constraints across MCP, clients, schemas and capability handling. Preserve existing selection and permissions pending exact provider/account and invalid-choice tests.

- `apps/mobile-nitro/src/features/modelPicker/ModelPicker.tsx`
- `apps/mobile-nitro/src/features/modelPicker/modelOptions.ts`
- `apps/mobile/src/lib/providerOptions.ts`
- `apps/server/src/mcp/OrchestratorMcpService.test.ts`
- `apps/server/src/mcp/OrchestratorMcpService.ts`
- `apps/server/src/mcp/toolkits/thread/handlers.ts`
- `packages/client-runtime/src/modelTraits.ts`
- `packages/contracts/src/model.ts`
- `packages/provider-cursor/src/server/sdkModel.test.ts`
- `packages/provider-cursor/src/server/sdkModel.ts`
- `packages/provider-cursor/src/server/status.ts`
- `packages/shared/src/model.test.ts`
- `packages/shared/src/model.ts`

#### [e4ce310b](https://github.com/pingdotgg/t3code/commit/e4ce310b98b55dc830040307cacc35a28489c00c) — fix(server): keep newer goals through settlement (#70283)

**Excluded.** Changes settlement goal persistence and command transaction route, overlapping held atomic EventSink work. Retain current settlement until concurrent goal updates, rollback and lost-write tests.

- `apps/server/src/orchestration-v2/EventSink.test.ts`
- `apps/server/src/orchestration-v2/EventSink.ts`

#### [94b76bb2](https://github.com/pingdotgg/t3code/commit/94b76bb2bee99a26c7dcb2268c51940f30b9df45) — perf(server): opening a file on a shared thread no longer decodes every message (#70293)

**Excluded.** Changes guest attachment projection filtering on shared-thread file access. Retain current scope/redaction checks pending forked, guest, malformed and wrong-scope inputs.

- `apps/server/src/guest/GuestShareService.test.ts`
- `apps/server/src/guest/GuestShareService.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`

#### [1ee1cbd7](https://github.com/pingdotgg/t3code/commit/1ee1cbd7dff259d38bc7a22a953f85e72d4566ab) — fix(server): Grok Build secret cards no longer close after 2 minutes (#70557)

**Excluded.** Extends remote secret-card request lifetime. Preserve existing approval/secret lifecycle until exact caller scope, cancellation, timeout and restart behavior are validated.

- `apps/server/src/mcp/McpHttpServer.test.ts`
- `apps/server/src/mcp/McpHttpServer.ts`

#### [9555725a](https://github.com/pingdotgg/t3code/commit/9555725aaf175b69a584130e04db9a2f7ce4730a) — fix(cursor): show reconnects and compaction, and count usage correctly (#70556)

**Excluded.** Changes Cursor reconnect, compaction and usage; overlaps held lifecycle, idle policy and TPS. Preserve current provider state/usage until exact reconnect, compaction and accounting tests. Only independent accepted hunks are applied on overlapping paths.

- `packages/provider-cursor/src/server/CursorAgentSdk.test.ts`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorkerProtocol.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/fakeCursorRunner.ts`
- `packages/provider-cursor/src/server/runUsage.ts`

#### [45bd5b45](https://github.com/pingdotgg/t3code/commit/45bd5b459f2d868cedcd0444ef5f2900984d67a9) — fix(cursor): follow-up turns reuse MCP connections (#70561)

**Excluded.** Changes MCP connection reuse, leases and SDK patch/lock. Retain current authorization/session cleanup until policy, lease, cancellation, reconnect and wrong-session checks. Only independent accepted hunks are applied on overlapping paths.

- `docs/user/providers-grok.md`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/mcpLeaseCache.ts`
- `patches/@cursor__sdk@1.7.0.patch`
- `pnpm-lock.yaml`

#### [3f0b6b98](https://github.com/pingdotgg/t3code/commit/3f0b6b985d4ac521f9fe423745e27d9027806c9f) — fix(desktop): reject stale remote update offers (#70282)

**Excluded.** Changes remote update offers, target version and retry API. Preserve fork release/updater behavior pending exact platform, stale-offer and signed update tests.

- `apps/desktop/src/updates/DesktopRemoteUpdates.ts`
- `apps/desktop/src/updates/DesktopUpdates.ts`
- `apps/desktop/src/updates/remoteUpdateFlow.ts`
- `apps/desktop/src/window/DesktopApplicationMenu.test.ts`

#### [1580f9a8](https://github.com/pingdotgg/t3code/commit/1580f9a846315175e42e3c5e4a0682284f5ca12c) — perf(mobile): use a native OkHttp WebSocket and 24 parallel requests per host on Android (#70523)

**Excluded.** Changes Android native WebSocket implementation, lifecycle and request parallelism. Retain current auth/socket behavior pending native backpressure, reconnect, cancellation and identity tests.

- `apps/mobile/modules/t3-web-socket/android/build.gradle`
- `apps/mobile/modules/t3-web-socket/android/src/main/java/expo/modules/t3websocket/Sockets.kt`
- `apps/mobile/modules/t3-web-socket/android/src/main/java/expo/modules/t3websocket/T3WebSocketModule.kt`
- `apps/mobile/modules/t3-web-socket/android/src/test/java/expo/modules/t3websocket/SocketsTest.kt`
- `apps/mobile/src/native/nativeWebSocket.ios.test.ts`
- `apps/mobile/src/native/nativeWebSocket.ios.ts`
- `apps/mobile/src/native/nativeWebSocket.ts`
- `apps/mobile/src/native/nativeWebSocketClient.test.ts`
- `apps/mobile/src/native/nativeWebSocketClient.ts`
- `oxlint-plugin-t3code/legacy-mock-soup-allowlist.json`

#### [ff5577de](https://github.com/pingdotgg/t3code/commit/ff5577de349d604058b96b977d168e432019ff0c) — fix(cursor): a message Cursor has not read yet survives a restart (#69967)

**Excluded.** Persists unread Cursor messages through wake/restart. Preserve current queue/recovery until exact dedup, interruption, settlement and startup retry tests. Only independent accepted hunks are applied on overlapping paths.

- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`

#### [7af51ccf](https://github.com/pingdotgg/t3code/commit/7af51ccf426f564ec9640e502e2485f558bcc25d) — fix(cursor): Grok Build agents get their instance and repository environment variables (#70562)

**Excluded.** Changes repository/instance environment injection and runtime permissions. Preserve credential isolation and current policy pending explicit environment, wrong-instance and scope verification. Only independent accepted hunks are applied on overlapping paths.

- `apps/server/src/orchestration-v2/RuntimePolicy.ts`
- `docs/user/source-control.md`
- `packages/provider-core/src/server/failure.ts`
- `packages/provider-cursor/src/server/CursorAgentSdk.test.ts`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.test.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorker.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/driver.test.ts`
- `packages/provider-cursor/src/server/driver.ts`
- `packages/provider-cursor/src/server/textGeneration.test.ts`
- `packages/provider-cursor/src/server/textGeneration.ts`
- `packages/provider-cursor/src/server/workerEnvironment.ts`
- `packages/provider-cursor/src/server/workspaceMcpServers.ts`

#### [2837e6c7](https://github.com/pingdotgg/t3code/commit/2837e6c7a30e64872e912fdc47f6a25b4a842350) — fix(cursor): Grok Build subagents run through delegate_task and instructions survive restarts (#70549)

**Excluded.** Changes Cursor/Grok delegation, persistent instructions and capabilities. Preserve existing delegation authority and recovery pending role, provenance, restart and cancellation tests. Only independent accepted hunks are applied on overlapping paths.

- `packages/provider-core/src/server/orchestrationInstructions.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/capabilities.ts`
- `packages/provider-cursor/src/server/deliveredInstructions.ts`
- `packages/provider-cursor/src/server/fakeCursorRunner.ts`

#### [f5de6008](https://github.com/pingdotgg/t3code/commit/f5de6008c37dc9de2b30f0328f700e0ecf08f94f) — fix(cursor): show Grok Build web searches and fetches in threads (#70570)

**Excluded.** Expands Cursor/Grok web search/fetch events and SDK patch/lock. Preserve tool provenance/redaction/lifecycle pending exact events, scope and cancellation tests. Only independent accepted hunks are applied on overlapping paths.

- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/webTools.ts`
- `patches/@cursor__sdk@1.7.0.patch`
- `pnpm-lock.yaml`

#### [c079b1be](https://github.com/pingdotgg/t3code/commit/c079b1bea878d2d80603aafeaf2818c638acd607) — fix(cursor): show Grok Build usage when account history is missing (#70565)

**Excluded.** Changes provider usage recording, pricing, aggregation and schema. Preserve fork quota/account/TPS accounting until exact provider pricing, missing history and attribution tests.

- `apps/server/src/usage/UsageService.test.ts`
- `apps/server/src/usage/UsageService.ts`
- `apps/server/src/usage/recordedTurnUsage.ts`
- `apps/server/src/usage/usageAggregation.ts`
- `apps/server/src/usage/usagePricing.ts`
- `packages/contracts/src/usage.ts`
- `packages/provider-core/src/server/usage.ts`
- `packages/provider-cursor/src/server/CursorUsageAccounts.ts`
- `packages/shared/src/usageMerge.ts`

#### [3bbbf46d](https://github.com/pingdotgg/t3code/commit/3bbbf46d6fe52cd0b4965555933d49c076290b68) — fix(cursor): T3 instructions survive compaction in Grok Build (#70559)

**Excluded.** Changes request context, persisted instruction compaction and SDK patch/lock across held chain. Preserve existing instruction budget, persistence and idle policy pending exact evaluation. Only independent accepted hunks are applied on overlapping paths.

- `packages/provider-core/src/server/orchestrationInstructions.ts`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorker.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorkerProtocol.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/deliveredInstructions.ts`
- `packages/provider-cursor/src/server/requestContext.ts`
- `patches/@cursor__sdk@1.7.0.patch`
- `pnpm-lock.yaml`

#### [9c5a7279](https://github.com/pingdotgg/t3code/commit/9c5a7279263766fa03b7205e257e126af0446863) — fix(cursor): stop showing short rate limits as usage limits (#70574)

**Excluded.** Changes rate-limit failure classification and may affect quota wake. Respect paused quota reset work; retain current classification pending explicit reauthorization and exact retry/reset tests. Only independent accepted hunks are applied on overlapping paths.

- `docs/internals/03_providers.md`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.test.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/adapterContract.test.ts`
- `packages/provider-cursor/src/server/limitFailure.ts`
- `packages/provider-cursor/src/server/textGeneration.ts`

#### [9fbca842](https://github.com/pingdotgg/t3code/commit/9fbca8421b7adb994f15c59b14db4d6c57d2970a) — feat(cursor): Grok Build asks for approval in restricted modes (#70564)

**Excluded.** Adds restricted-mode approvals/tool state and new contract across SDK worker. Preserve existing permission policy until dedicated authorization review and denied/stale/partial approval tests. Only independent accepted hunks are applied on overlapping paths.

- `docs/user/permission-modes.md`
- `docs/user/providers-grok.md`
- `packages/provider-cursor/src/server/CursorAgentSdk.test.ts`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.test.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorker.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorkerProtocol.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/adapterContract.test.ts`
- `packages/provider-cursor/src/server/approvals.ts`
- `packages/provider-cursor/src/server/capabilities.ts`

#### [f5fdde62](https://github.com/pingdotgg/t3code/commit/f5fdde626a6ae6bbfb80e56519e8308f7358eaa1) — fix(cursor): show images Grok Build generates or reads (#70571)

**Excluded.** Changes generated/read image artifact exposure. Preserve current file and asset authorization until path, scope, credentials and wrong-environment tests. Only independent accepted hunks are applied on overlapping paths.

- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/generatedImages.ts`

#### [5f1ba510](https://github.com/pingdotgg/t3code/commit/5f1ba51031b4bfd63dad4552a3821cec8bf4a30b) — fix(desktop): retire Tailscale Serve when local environment is disabled (#70301)

**Excluded.** Changes Tailscale Serve route retirement; fork does not have the same disableRetiredTailscaleServe anchor. Preserve current network route lifecycle pending trusted destination, existing route ownership and disable/restart tests.

- `apps/desktop/src/backend/DesktopServerExposure.test.ts`
- `apps/desktop/src/backend/DesktopServerExposure.ts`

#### [a8dea884](https://github.com/pingdotgg/t3code/commit/a8dea884480683a04b8071f1aab5091a40ae3d21) — feat(cursor): Grok Build forks keep their full conversation (#70576)

**Excluded.** Changes full conversation fork, command policy, SDK, adapter and capabilities. Preserve existing conversation history/authorization pending provenance, permission and restart tests. Only independent accepted hunks are applied on overlapping paths.

- `apps/server/src/orchestration-v2/CommandPolicy.test.ts`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorker.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorkerProtocol.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/capabilities.ts`
- `packages/provider-cursor/src/server/cursorFork.ts`
- `packages/provider-cursor/src/server/driver.ts`
- `packages/provider-cursor/src/testing.ts`

#### [85b34374](https://github.com/pingdotgg/t3code/commit/85b3437402a715a5928654720abe41b1c72e9953) — fix(cursor): generated titles and branch names use attached images (#70581)

**Excluded.** Adds image attachments to title/branch text generation, SDK/lock/workspace patch. Preserve current media scope and model selection pending restricted inputs, cost, scope and attachment tests.

- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.test.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.ts`
- `packages/provider-cursor/src/server/textGeneration.test.ts`
- `packages/provider-cursor/src/server/textGeneration.ts`
- `patches/@cursor__sdk@1.7.0.patch`
- `pnpm-lock.yaml`
- `pnpm-workspace.yaml`

### Compatible integrations

- [2215f8ab](https://github.com/pingdotgg/t3code/commit/2215f8ab58e1d9603eb66f6d236e46417735069b): report CSS viewport for zoomed headless browser (#70090).
- [6df99d1c](https://github.com/pingdotgg/t3code/commit/6df99d1c488ece393e8f2fb035ee6be5d3922ccd): expand file labels only when folder names collide (#70093).
- [efbc915e](https://github.com/pingdotgg/t3code/commit/efbc915e3c2f1c61f567a0135ffa304ed7683b9c): build only the hunks a review guide excerpt needs (#70091).
- [d2b94a1a](https://github.com/pingdotgg/t3code/commit/d2b94a1a8d8b8f6647de4badde390891037a591c): a thread's error stays visible when other threads have errors too (#70344).
- [f5d83fa5](https://github.com/pingdotgg/t3code/commit/f5d83fa5b90e3257b772c398efbdbbc056fad918): avoid tokenizing discarded text in large transcript records (#70087).
- [d619d174](https://github.com/pingdotgg/t3code/commit/d619d174589f0f167be6e885059ecd3be840151e): skip ignore rules when a required literal is missing (#70075).
- [36ee694b](https://github.com/pingdotgg/t3code/commit/36ee694bff53179a767e1f3e13748d7245e31fb4): stop marking successful commands as failed when output quotes errors (#70113).
- [c89d5a98](https://github.com/pingdotgg/t3code/commit/c89d5a98a3fa1ef9b941230d341d62ac46a5de41): holding Enter on Snooze no longer selects the first preset (#70129).
- [9ed86969](https://github.com/pingdotgg/t3code/commit/9ed86969b9f1295bd7b6690a63648c9fd453dbc3): messages like "1." or "#" no longer show an empty bubble (#70041).
- [c4915e42](https://github.com/pingdotgg/t3code/commit/c4915e4222386b5942529ff5aa308ccfffbd9f44): keep the contrast slider at the latest drag position (#70132).
- [bd3944cd](https://github.com/pingdotgg/t3code/commit/bd3944cd5882fc0b19e9f54dbea799453b97027d): shared threads no longer offer to open other threads (#70098).
- [6c2474c1](https://github.com/pingdotgg/t3code/commit/6c2474c13696b6738d412980c7acfa8ef698412c): Recognize archive, tarball, zipball and Atom feed routes through the fork’s strict extra-page fallback; preserve reserved/encoded path tests.
- [c54ef753](https://github.com/pingdotgg/t3code/commit/c54ef753bb8295a6e550399a2f76dcb078f6137d): Escape moves to the thread's next error when another thread has one too (#70381).
- [ce4cb913](https://github.com/pingdotgg/t3code/commit/ce4cb913ae33569e8cc39a989c5584b13e2caa41): push to the branch’s configured remote when it has no upstream (#69778).
- [e87269e5](https://github.com/pingdotgg/t3code/commit/e87269e57c103c1cd9ae045ef3f4882cca91079c): recognize pasted PR checkout commands with local options (#70195).
- [a446d367](https://github.com/pingdotgg/t3code/commit/a446d367d7f0ac23126b68550f6deecce3b0ff0a): the pull request lookup after a turn skips turns followed by another (#70414).
- [f8382b10](https://github.com/pingdotgg/t3code/commit/f8382b10cace06895b45980d80fa3b2cbfff386b): let undo restore cleared custom CSS (#70188).
- [2b300472](https://github.com/pingdotgg/t3code/commit/2b300472ddb8e018850d485052c424e4b7775838): typing reaches the next browser tab after one crashes or the agent closes it (#70416).
- [4da65c8c](https://github.com/pingdotgg/t3code/commit/4da65c8c621cd97fcf8bec69890734d35e337532): open /wrapped from the middle of a draft (#70196).
- [87321a42](https://github.com/pingdotgg/t3code/commit/87321a4252da08c535daa5296a08226126ee47d7): Git status works in a subfolder of a repository with no commits on Windows (#70159).
- [c84b05f4](https://github.com/pingdotgg/t3code/commit/c84b05f4f9028dd1375cdf829f4fdc7f479e9bb7): long agent questions are no longer cut off on iPad (#70153).
- [0df606a3](https://github.com/pingdotgg/t3code/commit/0df606a349a7864a46a4996f8fa946485c4a6eaf): Escape cancels a tab drag without closing the right panel (#70187).
- [153f1251](https://github.com/pingdotgg/t3code/commit/153f1251a19708ad97e10f8e71057827bd168f17): keep Usage filters saved in another tab (#70186).
- [1c04f708](https://github.com/pingdotgg/t3code/commit/1c04f708c9eb941347e0655acf962399aed30a9d): Keep Swagger files visible; preserve existing fork classification fixtures.
- [0b10479e](https://github.com/pingdotgg/t3code/commit/0b10479e8ba9e9ce90eab2a54c08abee903031df): keep the zoomed image in place when cancelling a drawing (#70185).
- [29b76949](https://github.com/pingdotgg/t3code/commit/29b76949b6dba00adb5987fb98bce320bd915987): arrow keys pick drawing colors without switching images (#70184).
- [1deab21d](https://github.com/pingdotgg/t3code/commit/1deab21d91c61f33a003a6073347a0364e0677b5): stop Enter activating menu actions scrolled out of view (#70183).
- [1b073fd7](https://github.com/pingdotgg/t3code/commit/1b073fd71834eaf8c953468a74ac37682297c938): keep the selection when returning to a diff comment (#70182).
- [3b8b24bb](https://github.com/pingdotgg/t3code/commit/3b8b24bba8030eaaf80ba86f9a6ef964b73ab59b): detect shadowed t3 commands on Windows (#70112).
- [a5ff1421](https://github.com/pingdotgg/t3code/commit/a5ff142168bbcb644f1f2aef5f5cdf54b1b5a64f): keep focused checks visible in the pull request summary (#70192).
- [3c4ad4ff](https://github.com/pingdotgg/t3code/commit/3c4ad4ffe27be9e8b37c2426c4f6132a221d6494): Lock selected folder during submission through existing dialog without reintroducing absent message-hook context.
- [bf257513](https://github.com/pingdotgg/t3code/commit/bf257513c50698bf523a433ddcb359567bbb053f): keep focused archive entries below the column headings (#70193).
- [66299b0e](https://github.com/pingdotgg/t3code/commit/66299b0e8324ba565e498cb26521346f78dd3588): right and middle drags leave settings panels in place (#70189).
- [77067c1e](https://github.com/pingdotgg/t3code/commit/77067c1e95996a2cceaf6b322a878b18e095a322): holding the pin shortcut in a picker no longer undoes the pin (#70190).
- [4afa093a](https://github.com/pingdotgg/t3code/commit/4afa093a577802b299390d81d95480c13523520f): keep leading backslashes as inline code (#70209).
- [7f089210](https://github.com/pingdotgg/t3code/commit/7f0892102f5af282904d31c7a915b76f66ed840f): accept workflow links with padded IDs (#70220).
- [a55cf22d](https://github.com/pingdotgg/t3code/commit/a55cf22de6faadb6baf44d8be20ef54a3ee4f05f): EPUB previews keep the italics a book gives to foreign words (#70210).
- [03011509](https://github.com/pingdotgg/t3code/commit/030115095aeb1dd9180333b9d4bdb6533264516c): restore activation watcher after directory replacement (#70218).
- [61bc81bc](https://github.com/pingdotgg/t3code/commit/61bc81bcd0e9591d705ad2bd7802268724123983): tooltips and submenus close when the pointer leaves the page from their button's edge (#70476).
- [87a50286](https://github.com/pingdotgg/t3code/commit/87a5028614b1c70a7e55314d151243e5a0a44d97): PATH no longer grows when shell startup files run fnm env twice (#70225).
- [0cc463ff](https://github.com/pingdotgg/t3code/commit/0cc463ff2561b292164cc3a94a9e6179c49e564b): resolve encoded Windows file URIs without a leading slash (#70234).
- [91ad8c5c](https://github.com/pingdotgg/t3code/commit/91ad8c5cad601bd2c939a5fb12ef13acc22c1b24): preserve Open VSX TextMate foreground precedence (#70252).
- [143cc151](https://github.com/pingdotgg/t3code/commit/143cc151891ed712c52355ad732f2d8fb7fa5487): end theme editor drag and resize on lost pointer capture (#70245).
- [2783b270](https://github.com/pingdotgg/t3code/commit/2783b2703863019865627038fcedd7b36811a01c): Ctrl+A selects every spreadsheet preview cell on non-Latin layouts (#70274).
- [e54bed76](https://github.com/pingdotgg/t3code/commit/e54bed7605eba978f96e572f5d264db55756a9b7): Cancel queued HTML citation selection after Escape, paired with the next selection fix; retain fork selection coordinates.
- [1d2f435b](https://github.com/pingdotgg/t3code/commit/1d2f435be919c51a269c71a9c5e67a868f7599a7): select all in a Mermaid preview selects only the diagram (#70300).
- [bc8e4068](https://github.com/pingdotgg/t3code/commit/bc8e406825cbcfe80c3b8339a656f1584b2cf061): Record browser input completion only after actually delivered input, preserving existing authorization and excluding previously held pressedLocally helper.
- [f2dff366](https://github.com/pingdotgg/t3code/commit/f2dff366473aded3f9de284810edf4b136b53de6): keep a side chat when another browser tab saved a draft (#70294).
- [cae26337](https://github.com/pingdotgg/t3code/commit/cae26337bfdc755f4aafc2429afdd1da6ac18038): Restrict SDK switchMode or equivalent in existing plan/default policy; no new authority or mode automation.
- [e79a5b08](https://github.com/pingdotgg/t3code/commit/e79a5b08f9421423944f71dd0744552c807e5653): Suppress repeated stale HTML citation selection; regenerate only the selection asset while retaining the fork’s existing coordinate contract.
- [ad3ef3ca](https://github.com/pingdotgg/t3code/commit/ad3ef3ca8f969b022bc9cce139b6a3410929cb94): open macro-enabled Office templates and slideshows in the document viewer (#70302).
- [03d8738c](https://github.com/pingdotgg/t3code/commit/03d8738c1cdf7f3bd414f310b07d01f4dcb284f6): Guard late provider load marks by exact runtime identity and attached thread; preserve fork lifecycle.
- [ac453200](https://github.com/pingdotgg/t3code/commit/ac453200a35b6acc5d32245cdfc89a645a6d0182): preserve file icons for line-positioned paths (#70340).
- [ec2a890f](https://github.com/pingdotgg/t3code/commit/ec2a890f2931a0404d918181177c38c1e93b9422): Use existing private-index Git snapshot configuration to avoid split-index expiry, without changing handoff authorization or destination.
- [b4159c7b](https://github.com/pingdotgg/t3code/commit/b4159c7bdd2b057421c56592ccb326fe1136ebef): Atomically update Linux desktop URL entry; adapt existing accessibility/updater mock fixtures, preserving fork relaunch regression.
- [fc97dbf7](https://github.com/pingdotgg/t3code/commit/fc97dbf78808ea8d540adb90ee883773d8be4bba): already equivalent in the fork: Antigravity uses a separate process by default; retain current implementation, without introducing new opt-in shared-process behavior.

All 110 commits are accounted for: 55 compatible/contextually adapted integrations, one equivalent, 54 explicit behavioral exclusions. Existing permission, quota, scheduling, release, telemetry, browser/file, and cross-machine transfer controls remain unchanged.

The upstream pin no longer contains three formerly budgeted paths: `apps/mobile/src/features/settings/useHiddenSettings.ts`, `packages/client-runtime/src/hiddenSettings.ts`, and `apps/mobile/src/native/nativeWebSocket.ios.ts`. The first two were already absent from the fork before this range; the last remains byte-identical to the prior fork. Their former 34, 25 and 34-line allowances retire because upstream no longer owns those comparison paths. No fork source or feature is deleted by retiring the obsolete entries.

## Range 18 — 628b3b6b through ed46676a (25 commits)

Genuine merge of upstream ancestry while retaining specifically excluded behavior. Nine compatible integrations, 16 explicit behavioral exclusions. Exclusive held paths remain identical to the fork base; overlapping paths receive only independent accepted hunks.

### Behavioral exclusions

#### [628b3b6b](https://github.com/pingdotgg/t3code/commit/628b3b6b6f68c4672b82aeafb46017483cb1542c) — fix(cursor): Grok Build agents honor disabled skills (#70591)

**Excluded.** Changes disabled-skill filtering in the held Cursor/Grok SDK chain. Keep fork provider and tool availability semantics until the complete provider adaptation is independently reviewed and restricted-skill tests pass.

- `docs/user/tools.md`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/disabledSkills.ts`
- `packages/provider-cursor/src/server/requestContext.ts`
- `packages/provider-cursor/src/server/skills.ts`

#### [e03a219c](https://github.com/pingdotgg/t3code/commit/e03a219cc19bb8c6e743fa99b79240610924cccd) — feat(cursor): show and control Grok Build goals (#70578)

**Excluded.** Adds native Cursor/Grok goals through the previously held SDK and lifecycle chain. Keep existing goal and command behavior until corresponding provider contracts, persistence and interruption tests pass.

- `apps/server/src/orchestration-v2/Orchestrator.control-reads.test.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `docs/user/composer.md`
- `packages/contracts/src/orchestrationV2.ts`
- `packages/provider-cursor/src/client.ts`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.test.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorker.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorkerProtocol.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/capabilities.ts`
- `packages/provider-cursor/src/server/cursorFork.ts`
- `packages/provider-cursor/src/server/fakeCursorRunner.ts`
- `packages/provider-cursor/src/server/goals.ts`
- `packages/provider-cursor/src/server/nativeGoal.ts`
- `packages/provider-cursor/src/server/skills.test.ts`
- `packages/provider-cursor/src/server/skills.ts`
- `packages/provider-cursor/src/server/status.test.ts`
- `packages/provider-cursor/src/server/status.ts`
- `patches/@cursor__sdk@1.7.0.patch`
- `pnpm-lock.yaml`

#### [eb37942e](https://github.com/pingdotgg/t3code/commit/eb37942e251251dd51ae3d783bb6f7836dde9948) — fix(cursor): Grok Build loads project rules below Full access (#70596)

**Excluded.** Loads project rules below Full access, changing restricted provider context with the held Cursor SDK chain. Preserve existing permission policy until mode and rule-source isolation are verified.

- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/projectRules.ts`
- `packages/provider-cursor/src/server/requestContext.ts`
- `patches/@cursor__sdk@1.7.0.patch`
- `pnpm-lock.yaml`

#### [b9bd069b](https://github.com/pingdotgg/t3code/commit/b9bd069ba2f80d7bd6c710e02fb9efb39732cc39) — fix(server): a finished command no longer shows as running after a refused message (#70498)

**Excluded.** Persists background-task roster changes across refused messages in fork run lifecycle. Existing RunExecutionService differs; retain current command ownership, idle and wake behavior pending terminal and refused-message tests.

- `apps/server/src/orchestration-v2/EventSink.ts`
- `apps/server/src/orchestration-v2/RunExecutionService.ts`

#### [32634c67](https://github.com/pingdotgg/t3code/commit/32634c67eb5bd4c4321c918859baeadade608506) — feat(cursor): let Grok Build models write review guides (#70587)

**Excluded.** Adds Cursor/Grok review guide generation through the held native goals and SDK chain. Keep existing provider behavior pending coherent permission, context and file-write tests.

- `apps/server/src/textGeneration/TextGeneration.ts`
- `apps/web/src/components/settings/SourceControlWritingSettings.tsx`
- `apps/web/src/i18n/translations/de.json`
- `apps/web/src/i18n/translations/en.json`
- `apps/web/src/i18n/translations/es.json`
- `apps/web/src/i18n/translations/fr.json`
- `apps/web/src/i18n/translations/ja.json`
- `apps/web/src/i18n/translations/ko.json`
- `apps/web/src/i18n/translations/pl.json`
- `apps/web/src/i18n/translations/pt-BR.json`
- `apps/web/src/i18n/translations/ru.json`
- `apps/web/src/i18n/translations/sv.json`
- `apps/web/src/i18n/translations/zh.json`
- `docs/user/source-control.md`
- `docs/user/text-generation.md`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorker.ts`
- `packages/provider-cursor/src/server/checkoutInvestigation.ts`
- `packages/provider-cursor/src/server/driver.ts`
- `packages/provider-cursor/src/server/textGeneration.test.ts`
- `packages/provider-cursor/src/server/textGeneration.ts`

#### [d1446b4d](https://github.com/pingdotgg/t3code/commit/d1446b4dc110e7208fed5cdda38e01b7c6f8df08) — fix(server): a stalled Antigravity turn with a blank reply no longer counts as completed (#70490)

**Excluded.** Changes Antigravity blank retirement and reach classification using promptFinished where the fork uses plannerFinal. Retain existing ACP outcome and quota/wake lifecycle pending joint blank, abort, completion and recovery tests.

- `apps/server/src/orchestration-v2/Adapters/AcpAdapter.test.ts`
- `apps/server/src/provider/acp/AntigravityTurnOutcome.test.ts`
- `apps/server/src/provider/acp/AntigravityTurnOutcome.ts`
- `packages/provider-acp/src/server/adapter.ts`

#### [cfc350d0](https://github.com/pingdotgg/t3code/commit/cfc350d0f833bf66f3db26ce21ed3dea0d98cc51) — fix(server): steering no longer waits on other threads or queued commands (#70573)

**Excluded.** Broad peer-thread fast steering rewrite affects Claude/MCP and queued/scheduled/wake policy; full fork ownership parity is unverified. Retain existing steering until concurrent thread, pending steer, wake and provider policy regressions pass.

- `apps/server/src/mcp/OrchestratorMcpService.activity.test.ts`
- `apps/server/src/mcp/OrchestratorMcpService.test.ts`
- `apps/server/src/mcp/OrchestratorMcpService.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`
- `apps/server/src/orchestration-v2/CommandPolicy.ts`
- `apps/server/src/orchestration-v2/ThreadManagementService.test.ts`
- `apps/server/src/orchestration-v2/ThreadManagementService.ts`
- `apps/server/src/peer/PeerForwarding.test.ts`
- `apps/server/src/peer/PeerForwarding.ts`
- `apps/server/testkit/PersistenceFixtures.ts`

#### [d89d9077](https://github.com/pingdotgg/t3code/commit/d89d9077b8155d1c2339241cd40c36989caad3ea) — perf(server): automatic pull starts fewer Git processes for up-to-date projects (#64141)

**Excluded.** Changes automatic background Git pull and hook policy, including same-ref optimization. Retain current background pull and hook execution semantics pending exact worktree/ref, hook and failure tests.

- `apps/server/src/vcs/GitVcsDriverCore.test.ts`
- `apps/server/src/vcs/GitVcsDriverCore.ts`

#### [4456599e](https://github.com/pingdotgg/t3code/commit/4456599eef4ba4a92e5958fc17ed08319998b866) — perf(server): skip sibling result reads until a delegated wake is dispatched (#68982)

**Excluded.** Skips sibling result reads before delegated wake dispatch. Pending-event reduction and delegated lifecycle interact with fork scheduling; retain existing behavior pending focused dispatch, no-delivery, sibling completion and wake tests.

- `apps/server/src/orchestration-v2/Orchestrator.ts`

#### [62085a36](https://github.com/pingdotgg/t3code/commit/62085a36559ce7256fe05cb58aece3321aa58aa8) — perf(server): leftover subagent settlement only reads its target provider thread (#70592)

**Excluded.** Scopes native leftover subagent settlement reads to target provider thread. Production and two test-fixture hunks conflict with fork lifecycle; retain current settlement pending lifetime, cancellation, stale and cross-thread ownership tests.

- `apps/server/src/orchestration-v2/ProviderSessionManager.test.ts`
- `apps/server/src/orchestration-v2/ProviderSessionManager.ts`

#### [a5b705d1](https://github.com/pingdotgg/t3code/commit/a5b705d19c1d6f459ad7d1c0fdcfacda219a685b) — perf(server): MCP sign-in and app requests only read the target provider thread (#70553)

**Excluded.** Scopes MCP sign-in and app-request reads to target provider thread, bypassing undecodable sibling records. Authorization checks remain in the patch but sign-in is sensitive; retain existing behavior until focused account and gateway authorization tests pass.

- `apps/server/src/mcpApps/McpAppRequests.test.ts`
- `apps/server/src/mcpApps/McpAppRequests.ts`
- `apps/server/src/mcpApps/McpSignIn.test.ts`
- `apps/server/src/mcpApps/McpSignIn.ts`

#### [ef91503a](https://github.com/pingdotgg/t3code/commit/ef91503a166a39939733db32a36b7ec71d2c5d25) — feat(cursor): Grok Build agents can ask structured questions (#70608)

**Excluded.** Adds Cursor structured questions and EffectOutbox runtime-request priority that can bypass steering/title commands. Depends on held Cursor SDK chain; retain current provider/queue behavior pending question, response order, mode and permission tests.

- `apps/server/src/orchestration-v2/EffectOutbox.ts`
- `apps/server/stories/SteeringAndStop.story.ts`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.test.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorker.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorkerProtocol.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/approvals.ts`
- `packages/provider-cursor/src/server/capabilities.ts`
- `packages/provider-cursor/src/server/deliveredInstructions.ts`
- `packages/provider-cursor/src/server/questions.ts`

#### [0cf84e1a](https://github.com/pingdotgg/t3code/commit/0cf84e1ad12a83a22fb2eb6d9066a5bb750085cb) — fix(server): serve external project favicons when workspace root is missing (#70396)

**Excluded.** Allows externally configured favicon when workspace root normalization fails. Existing explicit path/image checks remain but changes authorization precondition; retain existing checks until malformed path, pending clone, symlink, remote and stale grant tests pass.

- `apps/server/src/assets/AssetAccess.test.ts`
- `apps/server/src/assets/AssetAccess.ts`

#### [4c93ae9d](https://github.com/pingdotgg/t3code/commit/4c93ae9de367aa3f6889af92fb5dff145bda5dc1) — fix(mobile-nitro): long-pressing an Android text field opens the text menu (#70584)

**Excluded.** Changes Nitro Android native EditText attach/cursor behavior to restore long-press menu; all twelve lock hash contexts differ. Retain current native renderer until exact frozen install and device gesture/edit/paste/selection tests pass.

- `patches/nitro-ui-renderer@0.6.1.patch`
- `pnpm-lock.yaml`

#### [807c78a5](https://github.com/pingdotgg/t3code/commit/807c78a52d13112f16a7090ae1124e0ebda54591) — fix(antigravity): stop continuing aborted planner streams and recover stuck EOF sessions (#70231)

**Excluded.** Changes Antigravity aborted planner and consecutive EOF recovery, dependent on held blank-retirement and promptFinished schema. Retain ACP lifecycle and wake controls pending tests of detached schedules, commands, reuse and broken-state recovery.

- `apps/server/src/orchestration-v2/Adapters/AntigravityAdapter.test.ts`
- `apps/server/src/provider/acp/AntigravityTurnOutcome.test.ts`
- `apps/server/src/provider/acp/AntigravityTurnOutcome.ts`
- `packages/provider-acp/src/server/adapter.ts`

#### [2ea4a99f](https://github.com/pingdotgg/t3code/commit/2ea4a99ff17b0d4af9dce3dc02368df6ef58b872) — feat(cursor): images and files can be attached when steering a Grok Build turn (#70619)

**Excluded.** Adds Cursor/Grok attachment steering via held SDK, worker and protocol changes, including new blob-store transport. Retain the fork’s existing attachment and steering behavior pending a coherent provider adaptation with scoped attachment authorization and concurrent steer tests.

- `docs/user/providers-grok.md`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkProcessRunner.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorker.ts`
- `packages/provider-cursor/src/server/CursorAgentSdkWorkerProtocol.ts`
- `packages/provider-cursor/src/server/adapter.test.ts`
- `packages/provider-cursor/src/server/adapter.ts`
- `packages/provider-cursor/src/server/capabilities.ts`
- `packages/provider-cursor/src/server/steerImages.ts`
- `patches/@cursor__sdk@1.7.0.patch`
- `pnpm-lock.yaml`

### Compatible integrations

- [65b7432e](https://github.com/pingdotgg/t3code/commit/65b7432e9dca8cae6d433b9cb91e1ce4d2253796): Keep Update Everything checking until every overlapping check ends.
- [687b3cb8](https://github.com/pingdotgg/t3code/commit/687b3cb81b7e0980dcbcce2dddefbaf42dc92532): Add Space shortcut accessibility metadata consistent with the accepted folded-message behavior.
- [7944f847](https://github.com/pingdotgg/t3code/commit/7944f8472fd7e81435090aeb3ffa43401efbac14): Bound Git index scans for untracked workspace children, retaining ignored paths and path safety checks.
- [9e9089ce](https://github.com/pingdotgg/t3code/commit/9e9089ce597911a0794fe5d6cd1374fe8097bce7): Dismiss sidebar row tooltips when scrolling; retain the fork sidebar input fixture and add regression.
- [dca73dab](https://github.com/pingdotgg/t3code/commit/dca73dabba1ad9d728d9280b03db9d224f75c226): Keep voice settings search targets pending while catalog loads.
- [3685215c](https://github.com/pingdotgg/t3code/commit/3685215c7bf1ea430be171cf17ceef0524f2b67f): Skip Git branch probe only for newly allocated Scratch folder launch.
- [00157701](https://github.com/pingdotgg/t3code/commit/00157701801f28944467926bdf8a6432d9413f49): Use existing delegated-task index scoped to child thread and task, retaining ownership checks.
- [1a6ee3e4](https://github.com/pingdotgg/t3code/commit/1a6ee3e42cf90f2b676d22ae6f9b5aa4ee1cb01d): Share full thread snapshot reads already queued per thread, retain per-request scope and freshness.

- [ed46676a](https://github.com/pingdotgg/t3code/commit/ed46676af827f42bf93ce3c8fc8ca054a4233e1e): Clear the existing draft-scoped not-sent toast only after a successful draft send.

All 25 commits accounted for: nine compatible integrations, 16 explicit holds. Existing permission, quota, scheduling, release, telemetry and cross-machine transfer controls remain unchanged.

## Range 19: ed46676a…744fae77 (7 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/ed46676af827f42bf93ce3c8fc8ca054a4233e1e...744fae771e504fbaa8d83ed8f42d49471ab58138)

The upstream tip is a genuine merge parent. Preserve the existing fork controls and the previous exclusions.

### Excluded behavior

#### [e7bc9e78](https://github.com/pingdotgg/t3code/commit/e7bc9e781c13e4ab89025d919899fbd41349ab45) — shared OpenCode MCP server lifecycle (#70299)

**Excluded.** Depends on deferred serialized MCP writes and target tracking. Reference counting alone does not protect credential rotations, reconciliation, or late startup after unload. Hold until the shared server lifecycle has focused concurrency, credential rotation and unload/restart tests.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [f43e8aa5](https://github.com/pingdotgg/t3code/commit/f43e8aa5c9bae1ea7aca192f5253cf602f20a91b) — cross-project delegation on one machine (#70330)

**Excluded.** Expands delegation to a different project based on existence rather than an explicit caller grant; changes project/workspace authorization, allocation and cross-project deletion/settlement. Preserve existing project-scoped delegation and locking. Revisit with explicit scope, project access validation, cross-project lineage/deletion and recovery tests.

- `apps/server/src/mcp/OrchestratorMcpService.test.ts`
- `apps/server/src/mcp/OrchestratorMcpService.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/ThreadCommandExecutor.ts`
- `apps/server/src/orchestration-v2/ThreadLaunchService.ts`
- `apps/server/src/orchestration-v2/ThreadManagementService.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`
- `apps/server/src/project/ProjectService.ts`
- `apps/server/src/serverRuntimeStartup.test.ts`
- `apps/server/src/storageCleanup.test.ts`
- `apps/server/src/storageCleanup.ts`
- `docs/user/subagents.md`
- `packages/contracts/src/orchestrationV2.ts`
- `packages/contracts/src/orchestratorMcp.ts`

### Compatible integrations

- [89425029](https://github.com/pingdotgg/t3code/commit/8942502939211bdca700525c9e716083b58d4d8b): Display raw DEL as a visible character in queued message text without changing the underlying payload; inline the small conversion instead of depending on deferred context handoff code.
- [2a5c9491](https://github.com/pingdotgg/t3code/commit/2a5c9491266b74141a1d13c0bf6312259faa2d32): Keep immutable pull request row identities stable when line counts arrive.
- [11367034](https://github.com/pingdotgg/t3code/commit/113670341c588ceac3cc2f752c3836284e3781af): Hide disabled models from web and Nitro model mentions while retaining an already selected model.
- [82ec1148](https://github.com/pingdotgg/t3code/commit/82ec1148d5c797d786757756c7e50d5aa7caa599): Normalize Git Bash drive paths only on Windows, adapting the path callback to preserve the fork's custom editor helper.
- [744fae77](https://github.com/pingdotgg/t3code/commit/744fae771e504fbaa8d83ed8f42d49471ab58138): Guest event cards without a thread reference are inherited and cannot present actions for secrets or other requests.

All seven commits accounted for: five compatible integrations, two explicit holds.

## Range 20: 744fae77…69e5da3b (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/744fae771e504fbaa8d83ed8f42d49471ab58138...69e5da3bb17ec0cc74a6922f76e1736a57f5cd54)

The upstream tip is a genuine merge parent. Preserve the existing fork controls and the previous exclusions.

### Excluded behavior

#### [3ee62c3e](https://github.com/pingdotgg/t3code/commit/3ee62c3e5aff78e16ead9499a328bb7eb09bd30f) — keep failed threads failed after delegated task answers (#70663)

**Excluded.** Calls a cancellation helper with an endedAt argument absent in the fork and changes completion ordering. Preserve existing failed-run, snooze, quota and delegation lifecycle until the helper and local/remote answer/cancellation regressions can be reviewed together.

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/RemoteDelegatedTask.test.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`

#### [58ecc69f](https://github.com/pingdotgg/t3code/commit/58ecc69f6548b46b22f4126ad0ba6a66776477ea) — OpenCode reconnect during message submission (#70670)

**Excluded.** Overlaps with held reconnect/background settlement and missing stopped-awaiting-approval state. Retaining an active submitting turn alone could still discard its background work. Hold pending coherent reconnect, explicit Stop, aborted/failed submission, late acceptance and duplicate submission regressions.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

### Compatible integration

- [69e5da3b](https://github.com/pingdotgg/t3code/commit/69e5da3bb17ec0cc74a6922f76e1736a57f5cd54): Preserve already-queued provider events during server shutdown with a bounded drain and consumer completion acknowledgement, using the existing restart recovery path. Preserve normal provider Stop and failure handling. Include the upstream locked-database restart recovery story and story runner support.

All three commits accounted for: one compatible integration and two explicit holds.

## Range 21: 69e5da3b…c7f6c647 (8 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/69e5da3bb17ec0cc74a6922f76e1736a57f5cd54...c7f6c6472d25d3ffe6c43d0a40f852acaee2aa21)

- [a6d5ca38](https://github.com/pingdotgg/t3code/commit/a6d5ca3858521cff43e7afefbd4541eb6096003a): Preserve nonblank workspace path whitespace in project request and error schemas. Preserve existing real-path authorization, containment, size and relative path checks; regression verifies reads and writes to adjacent distinct directories without altering the sibling and rejects traversal.

- [740de3ef](https://github.com/pingdotgg/t3code/commit/740de3ef3affaed318a9c0d009b8d3024e549683): Keep folded agent and automation messages at their existing maximum height during Find in Thread; scroll the scoped body before moving the virtual timeline, preserving highlight and navigation handling. Include the exact upstream long-message browser regression.

- [bad41ca4](https://github.com/pingdotgg/t3code/commit/bad41ca427163022d99c36c3d143562be641cdc8): Skip unnecessary bare file-path parsing in mobile Markdown when no slash, backslash or code delimiter is present; preserve existing file/machine links, tables and autolinks. Include the exact Windows-path regression.

- [7f7240a7](https://github.com/pingdotgg/t3code/commit/7f7240a73ef716e452c02a482b10d9d464190c7c): Restore the separator after the Waiting status in the Subagents panel without changing status behavior.

- [c7f6c647](https://github.com/pingdotgg/t3code/commit/c7f6c6472d25d3ffe6c43d0a40f852acaee2aa21): Bound the background-for-steers request using the existing 10-second reply timeout; retain the existing logging, session scope, accepted-steer and command lifecycle. Include the exact upstream timeout regression beside the existing successful background move test.

### Excluded behavior

#### [b0123c32](https://github.com/pingdotgg/t3code/commit/b0123c321520eabb8264ad4c235f3d0fab245097) — OpenCode already-read messages on restart (#70695)

**Excluded.** Introduces readSteers capability and startup connection/launch behavior; the driver test context differs and unknown/failure can become an empty read list. Preserve the existing restart and delivery flow until the held reconnect/settlement chain is reviewed with persisted session/message identity, already-read versus pending, lost delivery and absent-runtime regressions.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/driver.test.ts`
- `packages/provider-opencode/src/server/driver.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [150917fa](https://github.com/pingdotgg/t3code/commit/150917faa6c1a7d7f23a0d82bd83765f5ab5d966) — Goal timer across runs (#70442)

**Excluded.** Requires new native goal identity and runtime status shared across ACP/OpenCode and client state; one provider hunk conflicts. Keep current goal behavior until legacy/version compatibility, same-objective distinct goal identity, restart and duration regressions can be reviewed with the held native-goal changes.

- `apps/server/src/orchestration-v2/Adapters/AntigravityAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `apps/web/src/components/Sidebar.logic.ts`
- `apps/web/src/components/sidebar/SidebarThreadRow.tsx`
- `packages/client-runtime/src/state/entities.test.ts`
- `packages/client-runtime/src/state/models.ts`
- `packages/provider-acp/src/server/adapter.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [cd0e1fb0](https://github.com/pingdotgg/t3code/commit/cd0e1fb01ceeb19e862cbcfaa233384e7a66307e) — OpenCode reconnect and command output defects (#70697)

**Excluded.** Production hunks conflict with retained reconnect/command-output handling, and catchCause/ignoreCause broaden handling beyond typed errors. Preserve existing cancellation and retry behavior until bounded reconnect, borrowed connection failure, cancellation and per-command failure regressions are reviewed together with prior holds.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.testkit.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

All eight commits accounted for: five compatible integrations, three explicit holds.

## Range 22: c7f6c647…43814169 (10 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/c7f6c6472d25d3ffe6c43d0a40f852acaee2aa21...438141693a715950f6425385ab6096bbabb5942f)

### Excluded behavior

#### [0ca9c504](https://github.com/pingdotgg/t3code/commit/0ca9c504835d631d1c8d31c49eb8401d9778718b) — unfold mobile diff opened from file link (#70698)

**Excluded.** Depends on held mobile diff opening/refactor: the current visibility hook lacks `startsFolded` and `openedPath`, and the ReviewSheet caller does not pass file-link routing. Preserve the existing fork file and machine links until the native route and visibility changes can be reviewed together. Revisit with actual link-to-diff, reopened target in the same sheet, cached fold/viewed preferences, repository filtering, duplicate path occurrences and initial fold state regressions.

- `apps/mobile/src/features/review/reviewFileVisibility.ts`
- `apps/mobile/src/features/review/reviewFileVisibility.test.tsx`
- `apps/mobile/vite.config.ts`

#### [b02cd941](https://github.com/pingdotgg/t3code/commit/b02cd941120c2bcab9cc659e32a56fe697887e90) — OpenCode early-end reconnect backoff (#70702)

**Excluded.** Four production hunks conflict and the new reconnect timing depends on the held submitting-turn state from 58ecc69f. Preserve current pending-send, Stop and background settlement ordering. Revisit with the held reconnect chain, bounded backoff/early wake, new sends during wait/setup, successful reconnect, interrupted start and background settlement regressions.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

### Compatible integration

- [9a876b2a](https://github.com/pingdotgg/t3code/commit/9a876b2a016dd16fb2a1a2283c295729712b9483): Ensure cancellation after acquiring an OpenCode server reference releases it; count the borrow before the idle-close interruption and register cleanup around the acquire/use path. Preserve the existing idle TTL, retirement and close semantics. Include upstream cancellation scheduler, explicit close and idle TTL regressions.

- [335dfb27](https://github.com/pingdotgg/t3code/commit/335dfb2790b35db82bf7023cfd2e3be7417d8cb6): Prevent forward Delete from removing the final empty composer paragraph when the caret is already at the document end. Preserve the existing Tiptap command at other positions. Include a rich/plain browser regression retaining the final paragraph and caret.

### Partial integration

- [a096cf89](https://github.com/pingdotgg/t3code/commit/a096cf898cf0fd629a1c938e54763b1b6bd12814): Accept only the independent GitManager hunk that reads branch merge config when a nonlocal remote is configured. Preserve unpublished/local branch behavior and conservative handling of actual read errors; test unconfigured and dot-remote branches. **Excluded:** RepositoryIdentityResolver cache rewrite. Two hunks conflict, cache skips explicit refresh based on config stat for public remotes and changes inherited GIT_CONFIG; preserve existing cache and identity/provider behavior pending SSH, included config, worktree, refresh and login/refinement regressions.
  - `apps/server/src/project/RepositoryIdentityResolver.ts`
  - `apps/server/src/project/RepositoryIdentityResolver.test.ts`

### Further excluded behavior

#### [e6275a74](https://github.com/pingdotgg/t3code/commit/e6275a74f9f72c189809358a68a70091d45289da) — pipeline SQLite projection reads (#70448)

**Excluded.** Broad ProjectionStore refactor with three behavior-changing conflicts: canonical provider-turn filtering, historical bounded/unbounded reads, and missing fresh/owed context. Preserve existing projection, checkpoint, history and handoff semantics. Revisit with snapshot and concurrent writer read-your-writes, rollback/cancellation and error isolation, bounded/full/hidden/owed prompts, fork idle/Traffic/history checks and measured latency.

- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.test.ts`

#### [eebc3876](https://github.com/pingdotgg/t3code/commit/eebc387687e6ee92314e7639cfcb6b855e6fd845) — Ghostty iOS plist check (#70714)

**Excluded.** Target script is absent because the earlier vendor/CI integration was held. Keep existing fork release/CI fetch paths until that dependency is reviewed with the native vendor/build check. No new vendor fetch or release action.

- `.github/scripts/ghostty-binaries.sh`

#### [bd0a19df](https://github.com/pingdotgg/t3code/commit/bd0a19df1d3085db13c485683134497aaa23181e) — failed linked launch cleanup (#70717)

**Excluded.** Three critical hunks conflict with existing group and EventSink transaction/receipt behavior. Adds an internal only-if-alone precommit membership check and bypasses batching. Preserve existing fork group ordering, linked triggers and lifecycle pending concurrent join after snapshot/before commit, group IDs across projects/archives, idempotent rejected and accepted receipts, and fork ordering/trigger regressions.

- `apps/server/src/mcp/linkOrigin.test.ts`
- `apps/server/src/mcp/spawnGroup.ts`
- `apps/server/src/orchestration-v2/EventSink.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/ThreadManagementService.ts`

#### [317707e6](https://github.com/pingdotgg/t3code/commit/317707e614c46cd7c611bdd1a52bb30b20ac39d6) — text-capable writing model pickers (#70708)

**Excluded.** All four paths are absent in the fork because the writing settings feature is held. Preserve present model picker behavior until the feature chain can be tested across both mobile implementations, existing account/favorite/selection and capability filters.

- `apps/mobile-nitro/src/features/settings/SourceControlWriting.tsx`
- `apps/mobile/src/features/settings/SettingsModelPickerRouteScreen.tsx`
- `packages/client-runtime/src/sourceControlWriting.ts`
- `packages/client-runtime/src/sourceControlWriting.test.ts`

#### [43814169](https://github.com/pingdotgg/t3code/commit/438141693a715950f6425385ab6096bbabb5942f) — Nitro issue/editor save lock (#70425)

**Excluded.** Source hunks match but native TextInputRef live text and before-change/blur-commit contract is not established by the fork's held native input chain. Validation calculated on React draft may differ from live native value on blur, and completion actions can race the disabled render. Preserve save/edit state until native slow success/failure, repeated save, CJK IME/blur, late input/queued completion, retry identity, stale head/permission and deletion concurrency regressions are verified.

- `apps/mobile-nitro/src/features/issues/IssueEditScreen.tsx`
- `apps/mobile-nitro/src/features/pull-requests/PullRequestCompletions.tsx`
- `apps/mobile-nitro/src/features/pull-requests/PullRequestEditScreen.tsx`
- `apps/mobile-nitro/src/features/pull-requests/PullRequestInlineCommentScreen.tsx`
- `apps/mobile-nitro/src/ui/useInputSaveLock.ts`

All ten commits accounted for: two compatible integrations, one partial integration with explicit exclusions, seven explicit holds.

## Range 23: 43814169…890b3d08 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/438141693a715950f6425385ab6096bbabb5942f...890b3d0835437944f9bfcb6c26437706b5d62a4a)

### Excluded behavior

#### [9b8c8fdd](https://github.com/pingdotgg/t3code/commit/9b8c8fddc5b8f1fd023ddbd42f61a5551b0f061a) — retain stale dictation for retry (#70450)

**Excluded.** Shared voice lifecycle and three client adapters must be ported together; four hunks conflict with held disconnected-destination support. Preserve existing fork retry, ownership, cancellation and pending-send behavior until a coherent adaptation is verified across clients: retained cleaned transcript/no retranscribe, same-owner and different-owner isolation, URI cleanup/cancellation, switching raw audio models, streaming/no-URI retry, late stale commit and draft/citation selection behavior.

- `apps/mobile-nitro/src/features/thread/Composer.tsx`
- `apps/mobile-nitro/src/features/thread/dictation.ts`
- `apps/mobile-nitro/src/features/voice/voiceSession.ts`
- `apps/mobile/src/features/voice-input/ComposerDictationControl.tsx`
- `apps/mobile/src/features/voice-input/useVoiceInputController.ts`
- `apps/mobile/src/features/voice-input/voiceInputSession.test.ts`
- `apps/mobile/src/features/voice-input/voiceInputSession.ts`
- `apps/web/src/components/chat/ComposerSpeechButton.tsx`
- `apps/web/src/components/chat/GlobalVoiceInputIndicator.tsx`
- `apps/web/src/components/chat/VoiceInputErrorPill.tsx`
- `apps/web/src/speech/useEnvironmentSpeechInput.ts`
- `packages/client-runtime/src/voice-input/controller.test.ts`
- `packages/client-runtime/src/voice-input/controller.ts`
- `packages/client-runtime/src/voice-input/index.ts`

### Partial integration

- [890b3d08](https://github.com/pingdotgg/t3code/commit/890b3d0835437944f9bfcb6c26437706b5d62a4a): Accept exact IPv6 host formatting in shared NetListenError and the managed-policy refusal message only; verify bracketed/unbracketed IPv6 and IPv4, plus a mocked occupied-port refusal without a Tailscale spawn. No changes to binding, policy decisions, routing or authorization. **Excluded:** CLI startup error wrapper adaptation because the retained server startup lacks the upstream ServeError→CliError.UserError mapping and imports; both hunks conflict. Revisit with actual CLI bind-error and missing-host cases.
  - `apps/server/src/serverStartup.ts`
  - `apps/server/src/entrypoint.test.ts`

Both commits accounted for: one partial integration with explicit exclusions and one explicit hold.

## Range 24: 890b3d08…846e4cf8 (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/890b3d0835437944f9bfcb6c26437706b5d62a4a...846e4cf8c754a37cc364e1ba09129e7bf29e8579)

### Integrated behavior

- [e0b43592](https://github.com/pingdotgg/t3code/commit/e0b43592ad4b92fc134893e43f885240f7854f01): Streamed browser pop-outs pause and scroll independently, use the owning window's visibility, animation frame and focus, and handle cross-realm IME input. Apply the upstream tests and source hunks, preserving the fork's SSH fallback connection notification and unauthorized fallback. Verify pop-out visibility, independent scrolling, IME input and existing SSH fallback behavior.

### Excluded behavior

#### [8dca42a7](https://github.com/pingdotgg/t3code/commit/8dca42a70f8a46a23eb823e8cf9c93308d370f8b) — remove waiting message after failed worktree setup (#70464)

**Excluded.** Requires `worktreeSetupBlocksQueue`, absent from the retained setup/cancellation chain. Preserve existing queue, provider-failure and wake lifecycle until the dependency and failed-setup/remove/waiting-message regressions can be verified.

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`

#### [6b204f49](https://github.com/pingdotgg/t3code/commit/6b204f49c6c6f940b5a79a16c5f96b6462597831) — RTF Symbol capitalization (#70727)

**Excluded.** Critical parser hunk requires the earlier Symbol glyph mapping loop absent from the retained decoder. CSS/sanitizer alone cannot fix parsing. Revisit the coherent parser chain and test Symbol glyphs, capitalization, hyperlinks and existing RTF styling.

- `apps/web/src/components/files/DocumentPages.tsx`
- `apps/web/src/components/files/FilePreviewPanel.test.ts`
- `apps/web/src/components/files/documentPages.css`
- `apps/web/src/components/files/extendedDocumentPreview.ts`

#### [846e4cf8](https://github.com/pingdotgg/t3code/commit/846e4cf8c754a37cc364e1ba09129e7bf29e8579) — preserve thread toast activation during renderer teardown (#70354)

**Excluded.** Changes toast redelivery and renderer lifecycle without a new activation regression. Render-process-gone queues once, but navigation/destroyed stop listening without redelivery; double-RAF route acknowledgement can stall or dispose before close. Verify teardown ordering, exact-once activation, rerender acknowledgement and existing fork/pop-out notification semantics before porting.

- `apps/desktop/src/app/DesktopThreadNotifications.ts`
- `apps/desktop/src/app/DesktopThreadNotifications.test.ts`
- `apps/web/src/components/ThreadNotificationCoordinator.tsx`

All four commits accounted for: one compatible adaptation, three explicit holds.

## Range 25: 846e4cf8…8160f347 (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/846e4cf8c754a37cc364e1ba09129e7bf29e8579...8160f3475f80e106ff8a34b1106aa9e723f7e445)

### Integrated behavior

- [e3467ebf](https://github.com/pingdotgg/t3code/commit/e3467ebf7587b25736fa455c4b5224db96415acb): Apply exact custom-model editor Escape handling and browser test. Repeated or modified Escape is consumed without discarding the draft; fresh unmodified Escape cancels, preserving native composition and Enter save handling.

### Excluded behavior

#### [8e6609e3](https://github.com/pingdotgg/t3code/commit/8e6609e313646a1689f19d8d7d818963b4ff258f) — sentence before introduced tool call (#70732)

**Excluded.** The Pi adapter lacks the earlier immediate pre-tool flush loop, while generic execution ingestion changes retry and batch boundaries against the retained lifecycle. Do not port the filtering helper alone. Revisit coherent ordering across simultaneous parent/child threads, later progress and inherited/background compaction, failed DB write and retry, settled roots and transferred children. Verify never/partly published Pi deltas, scheduled flush timing, absence of duplicate publication, whitespace and reasoning.

- `apps/server/src/orchestration-v2/RunExecutionService.ts`
- `apps/server/src/orchestration-v2/assistantStreaming.ts`
- `apps/server/stories/RunExecution.story.ts`
- `packages/provider-pi/src/server/adapter.ts`
- `packages/provider-pi/src/server/adapter.test.ts`

#### [cffd0620](https://github.com/pingdotgg/t3code/commit/cffd062037f3d74757f58e1948b5184cb2f050da) — notice withdrawal around idle compaction (#70735)

**Excluded.** Depends on held withdrawn-notice `endedAt` behavior in 3ee62c3e (#70620), absent `withdrawsQuestion` path and changed cancellation contract. SQL alone is inert. Preserve existing silent compaction/queue/parent failure semantics; verify failed parent stays failed, completed parent with active/completed silent compaction stays completed, newest real run wins, and non-question cancellation preserves timestamps.

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`

#### [8160f347](https://github.com/pingdotgg/t3code/commit/8160f3475f80e106ff8a34b1106aa9e723f7e445) — archive stopped parent with subagent holding queued message (#70475)

**Excluded.** Source hunks match but alter disposed-completion/only-awaits-user finalization and parent update in the no-op receipt path. The earlier fork-owned delegated-task story has a different insertion anchor. Preserve current stop and delivery behavior until both upstream scenarios and existing held-user/limited-agent follow-up, parent/child stop/archive, receipt retries without duplicate finalization, remote delegation controls, queued user messages and no repeat parent wake are verified together.

- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/stories/DelegatedTasks.story.ts`

All four commits accounted for: one exact integration and three explicit holds.

## Range 26: 8160f347…a5c3aab4 (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/8160f3475f80e106ff8a34b1106aa9e723f7e445...a5c3aab465aea47412f62a83cb0783b8dca2c652)

### Integrated behavior

- [591718b0](https://github.com/pingdotgg/t3code/commit/591718b03cecb1153f922125a950ff58a7d0ca36): Exact Welcome nested-dialog Escape guard; held, modified and IME Escape no longer leave the page, fresh Escape follows existing behavior.
- [5fc325c3](https://github.com/pingdotgg/t3code/commit/5fc325c324edf25360888f8a2e04440fb81fe0c7): Exact workspace regex search parser and regression; a lone regex containing a slash is a search word, existing explicit file filters remain.
- [eb23fa92](https://github.com/pingdotgg/t3code/commit/eb23fa92cbc27bd24e48404c33496314e6150561): Accept exact issue-title IME input guard and browser test, adapting the sheet guard to preserve existing fork repeat-Escape and code-search protections. Existing external link and Linear tests retained.
- [a5c3aab4](https://github.com/pingdotgg/t3code/commit/a5c3aab465aea47412f62a83cb0783b8dca2c652): Exact coordinated workflow, MCP and launch changes and tests for case-only worktree branch collisions. Compare exact names first, use case folding only when Git ignores case on non-reftable refs; retain existing worktree operations and permission checks.

All four commits accounted for: three exact integrations and one compatible adaptation. No excluded behavior in this range.

## Range 27: a5c3aab4…9b093e78 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/a5c3aab465aea47412f62a83cb0783b8dca2c652...9b093e789436886a1aa889238e5d42b6069915b2)

### Partial integration

- [2cb380a1](https://github.com/pingdotgg/t3code/commit/2cb380a1ee077f38e3811621f6110fdf2ead6b21): Recognize SSH `No route to host` in the fork's existing redacted fetch diagnostic, with the original no-retry behavior and credential-redaction test. **Excluded:** upstream retry classification (the fork uses its existing retry predicate and does not have the helper in the upstream hunk). Preserve one attempt for this failure.
  - `apps/server/src/vcs/GitVcsDriverCore.ts`
  - `apps/server/src/vcs/GitVcsDriverCore.test.ts`

### Excluded behavior

#### [9b093e78](https://github.com/pingdotgg/t3code/commit/9b093e789436886a1aa889238e5d42b6069915b2) — resizable preview after interrupted screenshot (#70513)

**Excluded.** Source hunks match but asynchronously clear global root emulation metrics while starting the next screenshot, potentially clobbering later capture or deliberate guest emulation. Verify fake and real Electron navigation/resize, root clip versus child session and ordinary screenshot, queued next capture and late previous response before integrating the coordinated cleanup.

- `apps/desktop/src/preview/DesktopBrowserHost.ts`

Both commits accounted for: one partial integration with explicit exclusions and one hold.

## Range 28: 9b093e78…244a0d6d (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/9b093e789436886a1aa889238e5d42b6069915b2...244a0d6df1ada8060c5e90299e9582d086c6c146)

### Excluded behavior

#### [244a0d6d](https://github.com/pingdotgg/t3code/commit/244a0d6df1ada8060c5e90299e9582d086c6c146) — Claude side chats after stopped background work (#70547)

**Excluded.** Source hunks match, but earlier-turn lookup is not re-filtered by the initial native provider thread identity and may select a cursor from another session after handoff or restart. New replay boundary changes also depend on previously held lifecycle/compaction semantics. Verify native source provider/thread boundaries, cancellation versus completed notice, zero/unavailable usage, bounded earlier-turn reads and read failure, mixed provider/handoff, real assistant snapshots with no tokens, native rollback and portable fallback together before porting.

- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`
- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.test.ts`
- `apps/server/src/orchestration-v2/ProviderTurnStartService.ts`
- `packages/provider-core/src/server/ProviderAdapter.ts`

One commit accounted for: one explicit hold.

## Range 29: 244a0d6d…b9620777 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/244a0d6df1ada8060c5e90299e9582d086c6c146...b9620777b0d64ee4356945b5de560090d39aaff3)

### Excluded behavior

#### [2fd4cc19](https://github.com/pingdotgg/t3code/commit/2fd4cc196d13aabfb91479c5b3ac2e7395a74485) — quoted clone command address (#70517)

**Excluded.** Both hunks conflict with the fork's stricter clone parser. Preserve rejection of newline command separators, shell metacharacters, disallowed `gh` hosts, options, targets and local paths. A future narrow matched-quote adaptation around an already validated remote/shorthand must preserve all existing negative tests except the explicit valid quoted shorthand case.

- `packages/client-runtime/src/operations/projects.ts`
- `packages/client-runtime/src/operations/projects.test.ts`

#### [42e93cc3](https://github.com/pingdotgg/t3code/commit/42e93cc36cdd7d3bb398c1e2a9c5f932c83c6893) — wait for starting desktop background service (#70764)

**Excluded.** Retained desktop service lacks upstream `awaitLiveHomeOwner`; introducing the three-minute wait without the owner-lock/live-record path would change startup, SSH reclaim and cancellation semantics. Verify Windows service startup, lock release, stale/reused PID, bounded timeout, reclaim and quit before a coherent port.

- `apps/desktop/src/app/DesktopApp.test.ts`
- `apps/desktop/src/backend/DesktopBackendManager.ts`
- `apps/desktop/src/backend/DesktopHomeOwner.test.ts`
- `apps/desktop/src/backend/DesktopHomeOwner.ts`

#### [b9620777](https://github.com/pingdotgg/t3code/commit/b9620777b0d64ee4356945b5de560090d39aaff3) — preserve newer mobile repeat schedules (#70516)

**Excluded.** Sort hunk matches, but the latest-value merge and test anchor are absent. The retained editor submits both draft schedule and prompt, so sorting alone cannot keep newer server values. Verify optimistic/latest-field merge, conflict/permissions/webhook signature and RN/Nitro parity before porting.

- `apps/mobile/src/features/settings/SettingsScheduledTasksRouteScreen.tsx`
- `apps/mobile/src/features/settings/SettingsScheduledTasksRouteScreen.test.tsx`

All three commits accounted for: three explicit holds.

## Range 30: b9620777…cf8793c7 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/b9620777b0d64ee4356945b5de560090d39aaff3...cf8793c78fb8e7bf886f5e933822c5ef65d1e7e0)

### Partial integration

- [05ee4da8](https://github.com/pingdotgg/t3code/commit/05ee4da8ee87315167885b1131172f7dfa030a7b): Accept exact standalone React Native `ScopedSettingChoice.tsx` accessibility role, label and disabled state for locked rows. The enabled menu and write/permission behavior stay unchanged. **Excluded:** other RN/Nitro settings props and generated native bridge depend on held row layouts/absent components. Verify coherent generated bindings on Android/iOS with TalkBack/VoiceOver, inert touch and unchanged enabled actions before porting.
  - `apps/mobile-nitro/Modules/T3UIKit/android/src/main/java/com/margelo/nitro/app/t3uikit/HybridMenuButton.kt`
  - `apps/mobile-nitro/Modules/T3UIKit/ios/HybridMenuButton.swift`
  - `apps/mobile-nitro/Modules/T3UIKit/src/MenuButton.nitro.ts`
  - `apps/mobile-nitro/src/features/settings/EnvironmentMatrix.tsx`
  - `apps/mobile-nitro/src/features/settings/LinkEnvironmentScreen.tsx`
  - `apps/mobile-nitro/src/features/settings/PullRequestRoutingScreen.tsx`
  - `apps/mobile-nitro/src/features/settings/SourceControlScreens.tsx`
  - `apps/mobile-nitro/src/features/settings/controls.tsx`
  - `apps/mobile-nitro/src/ui/MenuButton.tsx`
  - `apps/mobile/src/features/settings/access/PairingLinkDetails.tsx`
  - `apps/mobile/src/features/settings/components/SettingsSelectRow.tsx`
  - `apps/mobile/src/features/settings/components/SourceControlAccounts.tsx`

### Excluded behavior

#### [2d658cc8](https://github.com/pingdotgg/t3code/commit/2d658cc850e50adc41114245e3f216b1a6017027) — Claude waiting after workflow stop (#70625)

**Excluded.** Source hunk matches, but changes buffered wake finalization in the held native wake/stop chain without a regression. Verify stopped versus natural workflow completion, resumed/native-started sessions, mixed agent/workflow frames, late result and next queued send.

- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`

#### [cf8793c7](https://github.com/pingdotgg/t3code/commit/cf8793c78fb8e7bf886f5e933822c5ef65d1e7e0) — provider session exit clears running command (#70772)

**Excluded.** Process-exit, terminal cleanup and survivor routing require coherent earlier held OpenCode reconnect and ACP identity/roster lifecycle. Production and story hunks conflict; do not partially port interfaces/testkit. Verify provider-owned exit versus external server, shared ACP, reconnect generation, refused/confirmed interrupt, stale open tool calls and pending roster, surviving shells and revived child identity, no duplicate/dropped completion.

- `apps/server/src/orchestration-v2/Adapters/AcpAdapter.test.ts`
- `apps/server/src/orchestration-v2/RunExecutionService.ts`
- `apps/server/stories/RunExecution.story.ts`
- `apps/server/testkit/story/ProviderEvents.ts`
- `apps/server/testkit/story/Report.ts`
- `apps/server/testkit/story/Runner.ts`
- `apps/server/testkit/story/Step.ts`
- `apps/server/testkit/story/Story.ts`
- `apps/server/testkit/story/StubAdapter.ts`
- `packages/provider-acp/src/server/adapter.ts`
- `packages/provider-core/src/server/ProviderAdapter.ts`
- `packages/provider-opencode/src/server/adapter.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

All three commits accounted for: one partial integration with explicit exclusions and two holds.

## Range 31: cf8793c7…e87a8ba2 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/cf8793c78fb8e7bf886f5e933822c5ef65d1e7e0...e87a8ba23f6bc652b7e667ad454385d39ed88e5d)

### Integrated behavior

- [13ccae94](https://github.com/pingdotgg/t3code/commit/13ccae94a364ae34c218a67a55680bf91b54c0d6): Integrate cancellation while Read aloud prepares formulas, with exact controller regressions and narrow publish-context adaptation. Preserve existing fork host path/origin parsing and playback lifecycle, without adding the upstream background-use behavior absent from the fork.

### Excluded behavior

#### [e87a8ba2](https://github.com/pingdotgg/t3code/commit/e87a8ba23f6bc652b7e667ad454385d39ed88e5d) — scheduled task binding after accepted launch (#70489)

**Excluded.** Removes the enabled guard and relies on `updated_at === last_run_at`; an explicit pause or unbind at the same timestamp could be mistaken for an unedited task. Upstream regression tests use differing timestamps. Preserve current edits and recovery semantics until same-timestamp pause/unbind, initially disabled manual run, failed binding write after accepted launch, webhook and delete/recreate/project/running marker scopes, retry/restart without duplicate launch all pass.

- `apps/server/src/scheduledTasks/ScheduledTaskService.ts`
- `apps/server/src/scheduledTasks/ScheduledTaskService.test.ts`

Both commits accounted for: one compatible adaptation and one hold.

## Range 32: e87a8ba2…8e9c3dca (5 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/e87a8ba23f6bc652b7e667ad454385d39ed88e5d...8e9c3dca8e8c472e2cdbae33177063d7404bc0c9)

### Excluded behavior

#### [b7079b26](https://github.com/pingdotgg/t3code/commit/b7079b260071dc0e26f05af580076fcb2b402db4) — hide stale activity in linked threads (#70495)

**Excluded.** Cached-stream syncing fields and timeline ownership/citation/fold behavior differ in the retained clients. Coordinated changes are needed to hide stale working indicators without hiding historical commands, pending approvals or genuine active local threads. Verify stale load/failure/recovery, retained transcript/work/folds/subagent statuses and all clients/guest views together.

- `apps/mobile-nitro/src/features/thread/LinkedThreadScreen.tsx`
- `apps/mobile/src/features/threads/LinkedThreadSheet.tsx`
- `apps/web/src/components/chat/LinkedThreadPane.tsx`
- `apps/web/src/components/chat/MessagesTimeline.active-tools.test.ts`
- `apps/web/src/components/chat/MessagesTimeline.logic.ts`
- `apps/web/src/components/chat/MessagesTimeline.tsx`
- `apps/web/src/components/chat/ReadOnlyThreadTimeline.tsx`
- `apps/web/src/components/chat/SubagentTooltipContent.tsx`
- `apps/web/src/components/chat/TimelineWorkEntryRow.tsx`
- `apps/web/src/components/chat/V2LifecycleRow.tsx`
- `apps/web/src/components/chat/timelineRowContext.ts`
- `packages/client-runtime/src/linkedThread.ts`

#### [52c4f55c](https://github.com/pingdotgg/t3code/commit/52c4f55cb7bbf193d8a2882158d822e5d1a898fa) — cross-device schedule type changes (#70532)

**Excluded.** The scheduled-task draft rebase helper and prior active-mode merge are absent. Verify edited/unchanged cross-device interval/fixed/once values and timezone offsets, plus existing permissions and mobile parity, before the coherent port.

- `apps/web/src/components/settings/scheduledTasksSettings.logic.test.ts`
- `packages/client-runtime/src/scheduledTaskDraftRebase.ts`

#### [17e7bc5c](https://github.com/pingdotgg/t3code/commit/17e7bc5c2aa8e8c2b6584aca15833305e7062ba6) — hidden Wayland preview drawing (#70514)

**Excluded.** New hidden WebContentsView and debugger per throttling change may accumulate child views because release closes contents without removing the view. Verify actual Wayland hide/show, repeated capture toggles, window closure, failed debugger attach/command, no focus steal and no hidden child accumulation.

- `apps/desktop/src/preview/Manager.ts`

#### [24d220a9](https://github.com/pingdotgg/t3code/commit/24d220a9b073cd99d05b8bac12c5233bd3fc3976) — full fork snapshot ancestor history performance (#70529)

**Excluded.** Changes ancestor projection fields and SQL visibility of inherited markers, overlapping held fork/rewind/handoff and snapshot consistency work. Verify recursive ancestry, inherited runless/fork markers, rollback/handoff visibility, corrupt unrelated payload skip, full/bounded snapshot parity and no lost owned rows.

- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.test.ts`

#### [8e9c3dca](https://github.com/pingdotgg/t3code/commit/8e9c3dca8e8c472e2cdbae33177063d7404bc0c9) — scheduled task failed completion recovery (#70512)

**Excluded.** Depends on held binding recovery, retries stale run release effects keyed by task ID and wall timestamp, and interacts with retained webhook accounting and concurrent pause/replace. Verify no stale completion on same timestamp/clock step/task replacement, persisted webhook count exactly once, concurrent pause/unbind, SQL retry/restart without duplicate launch, and bounded retry memory.

- `apps/server/src/scheduledTasks/ScheduledTaskService.ts`
- `apps/server/src/scheduledTasks/ScheduledTaskService.test.ts`
- `apps/server/src/scheduledTasks/ScheduledTaskService.webhook.test.ts`

All five commits accounted for: five explicit holds.

## Range 33: 8e9c3dca…f7cc7616 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/8e9c3dca8e8c472e2cdbae33177063d7404bc0c9...f7cc76160ef8adace0f42a20d6cb8f29eb957192)

### Excluded behavior

#### [f7cc7616](https://github.com/pingdotgg/t3code/commit/f7cc76160ef8adace0f42a20d6cb8f29eb957192) — focus side-chat SnapShot destination (#70533)

**Excluded.** If the pinned destination is deleted during capture reading, the new fallback can silently route a screenshot into another thread, project or environment. Global focus registries may select a stale/hidden or other-window composer. Preserve existing snapshot ownership, citation and background-thread context until exact pinned destination, explicit user confirmation or pending state when deleted, cross-environment and hidden-pane isolation, multi-window focus, draft promotion, question pin, quota failure retry to the same target without acknowledgement, closing and disable-mid-read cleanup are verified together.

- `apps/web/src/components/ChatView.tsx`
- `apps/web/src/components/ChatView.browser.test.tsx`
- `apps/web/src/components/desktop/SnapShotCoordinator.tsx`
- `apps/web/src/components/desktop/SnapShotCoordinator.browser.test.ts`
- `apps/web/src/hooks/useRightPanelSurfaceClose.ts`
- `apps/web/src/lib/desktopSnapShot.ts`

One commit accounted for: one explicit hold.

## Range 34: f7cc7616…62a7f1bc (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/f7cc76160ef8adace0f42a20d6cb8f29eb957192...62a7f1bc6005d291427e30551f892f6b510a2027)

### Integrated behavior

- [b5b97402](https://github.com/pingdotgg/t3code/commit/b5b974024c6f7f61784775cee75bcfd9e64065d6) — preserve draft text and avoid duplicate file chips when cutting and pasting; all three files applied verbatim, keeping question attachment semantics.

### Excluded behavior

#### [62a7f1bc](https://github.com/pingdotgg/t3code/commit/62a7f1bc6005d291427e30551f892f6b510a2027) — preserve staged changes when a worktree disappears (#70493)

**Excluded.** The clean-index check precedes the Git lock and recursive registration deletion, leaving a concurrent staging or registration replacement race. GitManager also reports successful release even if the registration is retained. Verify clean/dirty/missing/moved/away/legacy-lock paths, aliases and junctions, submodules, concurrent staging and restoration, malformed or ambiguous gitdir registrations, admin identity and staged bytes preservation before changing destructive cleanup.

- `apps/server/src/git/GitManager.ts`
- `apps/server/src/git/GitManager.test.ts`
- `apps/server/src/vcs/GitVcsDriver.ts`
- `apps/server/src/vcs/GitVcsDriverCore.ts`
- `apps/server/src/vcs/GitVcsDriverCore.test.ts`

Both commits accounted for: one integrated, one explicit hold.

## Range 35: 62a7f1bc…502a259c (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/62a7f1bc6005d291427e30551f892f6b510a2027...502a259c7f6708f2421dfae3c484abe61d737a22)

### Integrated behavior

- [f1763eb0](https://github.com/pingdotgg/t3code/commit/f1763eb0ec6f83bb3bd10cf7ad95464beeb1ce8b) — keep EPUB narration highlights visible across columns.
- [5883cf0a](https://github.com/pingdotgg/t3code/commit/5883cf0a6d41ebf258e5559e6e942b0d6b3e75b4) — EPUB back-to-top links reset the correct scrolling container.
- [4cc1690a](https://github.com/pingdotgg/t3code/commit/4cc1690a89b3eae317a242b223acad208ab42051) — distinguish failed provider-version checks from fully current versions in Update everything.
- [502a259c](https://github.com/pingdotgg/t3code/commit/502a259c7f6708f2421dfae3c484abe61d737a22) — reuse encoded immutable turn-table rows when saving changed threads; preserve schema and cache ordering.

All four commits accounted for: all seven changed paths integrated verbatim, no new holds.

## Range 36: 502a259c…adbfb095 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/502a259c7f6708f2421dfae3c484abe61d737a22...adbfb095bedc1a5977de1d4121886e6cd39270e9)

### Excluded behavior

#### [adbfb095](https://github.com/pingdotgg/t3code/commit/adbfb095bedc1a5977de1d4121886e6cd39270e9) — OpenCode background command race (#70800)

**Excluded.** The new shared endExecution guard suppresses any terminal for an unsent, non-interrupted turn, including failed/unreadable terminals and reconnect/backfill settlement. The fork can also mark an uncertain cut-off send unsent even if the native prompt reached OpenCode. The added test covers background report success during skill lookup only. Verify existing submission/reconciliation ownership, background report success/failure, delayed skill/attachment/approval, stop before/during send, uncertain send with late terminal, reconnect/unreadable errors and no hanging, lost or duplicate sends before integrating the coherent change.

- `packages/provider-opencode/src/server/v2/adapter.ts`
- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`

One commit accounted for: one explicit hold.

## Range 37: adbfb095…99b12c10 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/adbfb095bedc1a5977de1d4121886e6cd39270e9...99b12c103209ec8aae42bd07cff4f7c4d14f41cb)

### Integrated behavior

- [99b12c10](https://github.com/pingdotgg/t3code/commit/99b12c103209ec8aae42bd07cff4f7c4d14f41cb) — retain horizontal scroll position for table previews using the existing scoped, bounded position memory.

### Excluded behavior

#### [40ddb7aa](https://github.com/pingdotgg/t3code/commit/40ddb7aa7eea89f6e4aefa4dae6ba2f19d9dbc2b) — Nitro links to folders (#70515)

**Excluded.** A linked absolute directory becomes the cwd for listing, search and recursive opens, which requires explicit proof of workspace authorization and machine isolation rather than broadening the fork's existing file routing. Verify same-machine and linked-environment workspace containment, symlink/parent traversal, read-denied and no hidden probes; the fork's path/import/footer context also differs.

- `apps/mobile-nitro/src/features/files/FileScreen.tsx`
- `apps/mobile-nitro/src/features/files/FilesScreen.tsx`

#### [d04c19ed](https://github.com/pingdotgg/t3code/commit/d04c19ed666ef3c8d4b6ae3a2afa14a6b0cc69bb) — preserve task checkboxes when pasting plain text (#70588)

**Excluded.** The shared listPaste module depends on a previously held editor refactor and is absent. Adapt the fork's existing implementation as a coherent source/test change, covering checked/unchecked, replace/empty, multiline trailing-newline, IME and citation regressions.

- `apps/web/src/components/ComposerPromptEditorTiptap.input.browser.test.tsx`
- `packages/client-runtime/src/composerEditor/listPaste.ts`

All three commits accounted for: one integrated, two explicit holds.

## Range 38: 99b12c10…1f2682bc (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/99b12c103209ec8aae42bd07cff4f7c4d14f41cb...1f2682bc40f6c64041ed3c1430f045b928fc7e19)

### Integrated behavior

- [1f2682bc](https://github.com/pingdotgg/t3code/commit/1f2682bc40f6c64041ed3c1430f045b928fc7e19) — recompute managed installation removal availability after cancellation/failure across Antigravity, Codex and vendor fallback. All five source/test paths integrated, with the Codex helper inserted at the fork's existing install boundary without adopting the previously held deferred prune implementation. Existing cleanup/lease/routing behavior unchanged.

One commit accounted for: one integrated, no new hold.

## Range 39: 1f2682bc…f9ae0dfe (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/1f2682bc40f6c64041ed3c1430f045b928fc7e19...f9ae0dfea807865a6a043dee6c80d6fc92b162a3)

### Integrated behavior

- [6c788148](https://github.com/pingdotgg/t3code/commit/6c7881483e4232c85a688f4f1b4dde99c3def849) — keep long Nitro citation labels inside their existing chip.
- [aef6ca12](https://github.com/pingdotgg/t3code/commit/aef6ca12f6da4dcd031e2b94be994b88718e5d6a) — do not copy unselected parent task markers when only nested selections are copied; preserve checklist state with selected parent label.
- [f9ae0dfe](https://github.com/pingdotgg/t3code/commit/f9ae0dfea807865a6a043dee6c80d6fc92b162a3) — account for second-rounded host remarks at PR-watch start; exact time-boundary changes with context adapted to the fork's existing checksPending/awaited logic, no new wake policy.

### Excluded behavior

#### [7068ef63](https://github.com/pingdotgg/t3code/commit/7068ef6305459345cc34420b02d1d34bd234f2b8) — checkpoint/rewind concurrency after provider switch (#54424)

**Excluded.** Broadening outbox concurrent claims to child stop and detach without handoffRunId while checkpoint capture is active overlaps previously held provider/child lifecycle and account switch behavior. Verify effect ownership, persisted capture discard, actual rollback through detach/stop failures, account handoff and restoreFiles=true ordering. Preserve the existing fork conversation-only rollback exception until coherent verification.

- `apps/server/src/orchestration-v2/EffectOutbox.ts`
- `apps/server/src/orchestration-v2/EffectOutbox.test.ts`

All four commits accounted for: three integrated, one explicit hold.

## Range 40: f9ae0dfe…ce405117 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/f9ae0dfea807865a6a043dee6c80d6fc92b162a3...ce4051178787cbda68f440a7eb484628c7357f46)

### Integrated behavior

- [ce405117](https://github.com/pingdotgg/t3code/commit/ce4051178787cbda68f440a7eb484628c7357f46) — avoid re-decoding identical immutable diff worker rows, reducing renderer hangs when opening files on Windows with assistive apps. Exact dependency patch and seven matching lockfile hash replacements; preserve other fork lock entries and existing editor/file authorization behavior.

One commit accounted for: one integrated, no new hold.

## Range 41: ce405117…28bb3c88 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/ce4051178787cbda68f440a7eb484628c7357f46...28bb3c88bb61de62c4b5fbe86a86858bc022ec79)

### Integrated behavior

- [59467eed](https://github.com/pingdotgg/t3code/commit/59467eed95131195b4d9c5875ba305d3c466977c) — report recognized worktree removal failure reasons without changing deletion safeguards, ownership checks or recovery.
- [28bb3c88](https://github.com/pingdotgg/t3code/commit/28bb3c88bb61de62c4b5fbe86a86858bc022ec79) — find advertised aliases in existing delegate-model listings; canonical slug, visibility and caller constraints unchanged.

Both commits accounted for: both integrated verbatim, no new holds.

## Range 42: 28bb3c88…c24d6f4a (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/28bb3c88bb61de62c4b5fbe86a86858bc022ec79...c24d6f4aca08525f3794d7893b030b50fcceaa88)

### Integrated behavior

- [a7ceff47](https://github.com/pingdotgg/t3code/commit/a7ceff47a852948828e0aad1270b50580b9fd379) — preserve existing Snap Shot and pasted-text attachment metadata when rewinding; same scoped fetch, attachment types/order and restoration policy.
- [c24d6f4a](https://github.com/pingdotgg/t3code/commit/c24d6f4aca08525f3794d7893b030b50fcceaa88) — clear obsolete Pi model options after a complete inventory refresh, preserving incomplete-refresh and fork routing behavior.

### Excluded behavior

#### [4e18db71](https://github.com/pingdotgg/t3code/commit/4e18db71e32e8287051aaca66fa790ab7d7c7cbd) — side-chat child-agent reports (#70781)

**Excluded.** Reading current saved subagent results for historical wake items may include results from after the fork or remote/other-project linked tasks. Verify report-at-fork provenance, exact owner/project/environment and child/task IDs, deduplication including null IDs, historical versus live behavior, and no leakage of later results across related-thread/fork/handoff boundaries. The synthetic eval alone does not demonstrate that isolation.

- `apps/server/src/orchestration-v2/ContextHandoffService.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `evals/mcp-tool-use/cases/side-chats.ndjson`

#### [fd7fdaf2](https://github.com/pingdotgg/t3code/commit/fd7fdaf2d17e381e6be33fc7c5abf0e130701562) — history cleanup around missing SQLite index entry (#70599)

**Excluded.** Persistent event deletion now retries individually after index corruption and revises referenced anchors and prune progress. Verify nested transaction rollback, retained prompt anchors across pages/new events, concurrent writers, crash/restart, integrity check and index repair, migration and projection/rewind parity before changing destructive database cleanup.

- `apps/server/src/orchestration-v2/ProjectionMaintenance.ts`
- `apps/server/src/persistence/DatabaseMaintenance.test.ts`
- `apps/server/src/persistence/Sqlite.ts`

All four commits accounted for: two integrated, two explicit holds.

## Range 43: c24d6f4a…74e989c5 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/c24d6f4aca08525f3794d7893b030b50fcceaa88...74e989c5e9c1b17ef46eaa4b5b1c91b993fb437c)

### Integrated behavior

- [4af0f46e](https://github.com/pingdotgg/t3code/commit/4af0f46e699bb925b97508af6db5d09f19693055) — clear the partial-thread flag only when earlier history is exhausted so late updates render; existing cursor and sequence checks preserved.
- [a4e9b915](https://github.com/pingdotgg/t3code/commit/a4e9b91574ee988c830a446995e3814f3dcc020e) — stop scanning diff excerpt matches after the first at or beyond the prior near index; preserve nearest-match/tie behavior and citation targeting.

### Excluded behavior

#### [74e989c5](https://github.com/pingdotgg/t3code/commit/74e989c5e9c1b17ef46eaa4b5b1c91b993fb437c) — detached HEAD in worktree status (#70616)

**Excluded.** The added fallback checks checkout ownership only when currentBranch is null; a removed nested checkout inside an attached parent can still read/report and publish status for the wrong checkout. The new test detaches the surrounding parent too, missing the ordinary attached case. Verify checkout root/ownership and symlink validation before query/publication, detached and removed-in-attached-parent cases, and preserve earlier worktree ownership safeguards.

- `apps/server/src/mcp/WorktreeMcpService.ts`
- `apps/server/src/mcp/WorktreeMcpService.test.ts`

All three commits accounted for: two integrated, one explicit hold.

## Range 44: 74e989c5…b6a49a3a (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/74e989c5e9c1b17ef46eaa4b5b1c91b993fb437c...b6a49a3a5c22d3ecd49eff5ddc5ec824d8836961)

### Integrated behavior

- [d12c7092](https://github.com/pingdotgg/t3code/commit/d12c7092bcfbd4cea00a76dd53d31ec3b09e81c7) — use the existing background/remote-working signal for side-chat indicators on web, React Native and Nitro. The fork parity adaptation shares the running predicate and refreshes the side-chat row projection on status changes, without changing lifecycle or request precedence.
- [05b01ffe](https://github.com/pingdotgg/t3code/commit/05b01ffe5419edd80db5d481ed4cccb1eb73516d) — preserve unsaved PR comment edits while paging or folding conversation groups. Narrow context adaptations keep the fork view key and linked-row key extractor, clear only the matching saved draft and preserve existing tests and scoped mutation permissions.

### Excluded behavior

#### [b6a49a3a](https://github.com/pingdotgg/t3code/commit/b6a49a3a5c22d3ecd49eff5ddc5ec824d8836961) — scheduled tasks sole local branch (#70615)

**Excluded.** Server fallback uses the only local branch when no primary remote is resolved, but clients may treat a single remote or incomplete paginated branch result as authoritative. Verify complete ref inventory, coherent local/remote behavior on web and both mobile clients, explicit branch identity at task execution/removal, project scope, and no silent fallback to a different checkout.

- `apps/server/src/mcp/OrchestratorMcpService.ts`
- `apps/server/src/mcp/OrchestratorMcpService.test.ts`
- `packages/client-runtime/src/scheduledTaskWorktree.ts`
- `packages/client-runtime/src/scheduledTaskWorktree.test.ts`

All three commits accounted for: two integrated, one explicit hold.

## Range 45: b6a49a3a…845c0654 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/b6a49a3a5c22d3ecd49eff5ddc5ec824d8836961...845c0654f4619daa7cc706b47bb4c8193bd8c5f7)

### Integrated behavior

- [845c0654](https://github.com/pingdotgg/t3code/commit/845c0654f4619daa7cc706b47bb4c8193bd8c5f7) — recognize empty structured results and wrapped text content, preserving existing tool-result compaction, bounded parsing, field whitelists and failure summaries.

All one commit accounted for: one integrated, no new holds.

## Range 46: 845c0654…3167f189 (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/845c0654f4619daa7cc706b47bb4c8193bd8c5f7...3167f189774be4ee090182b67bdd43b5382c7188)

### Integrated behavior

- [3b6bfc1c](https://github.com/pingdotgg/t3code/commit/3b6bfc1c7c26c59c8cd5962f07497758767e4285) — exclude an earlier run's prompt from a turn-fold duration across a history gap; preserve the fork reply timing and TPS metrics.
- [0167fb5b](https://github.com/pingdotgg/t3code/commit/0167fb5b98c3cfacb24a0dc02c4b0fbeb157444d) — retain original prompt time when an early steer belongs to the same run in mobile work-log folds; no provider timing or routing change.
- [3167f189](https://github.com/pingdotgg/t3code/commit/3167f189774be4ee090182b67bdd43b5382c7188) — avoid obscuring code while the already-loaded highlighter becomes available; preserve the fork attachment context import and existing streaming, sanitizer and parser behavior.

### Excluded behavior

#### [2a52dbe9](https://github.com/pingdotgg/t3code/commit/2a52dbe942ec3ae65fda413ecd06a0aad00115e2) — thread action shortcuts in the palette (#70665)

**Excluded.** Newly activated thread action shortcuts have no repeated-key guard or regression test; held keys can re-invoke toggling commands before closing the palette. Verify nonrepeat behavior, disabled and scoped actions, highlighted item and search freshness, focus/IME, and no regression of existing fork shortcuts before integrating.

- `apps/web/src/components/CommandPalette.tsx`

All four commits accounted for: three integrated, one explicit hold.

## Range 47: 3167f189…fc8ffe1e (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/3167f189774be4ee090182b67bdd43b5382c7188...fc8ffe1ebd2322209407cd8f6ae3f35c49c04160)

### Integrated behavior

- [53ac2019](https://github.com/pingdotgg/t3code/commit/53ac2019426cf0d997a620dff753eefe16e6ae05) — include the secondary text color in Nitro's empty Usage Limits card signature; no quota calculation or policy change.
- [fc8ffe1e](https://github.com/pingdotgg/t3code/commit/fc8ffe1ebd2322209407cd8f6ae3f35c49c04160) — distinguish short same-origin thread routes from ordinary web/download links by the UUID environment ID. Legacy non-UUID short routes fall back to ordinary web links; canonical thread links and machine-aware file permissions remain unchanged.

Both commits accounted for: two integrated, no new holds.

## Range 48: fc8ffe1e…7ff05f55 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/fc8ffe1ebd2322209407cd8f6ae3f35c49c04160...7ff05f556d75b9fee302f4ebf54fb25c0645f154)

### Integrated behavior

- [96a13f07](https://github.com/pingdotgg/t3code/commit/96a13f07a875039e1df2962104f5fd7fce900227) — use opaque theme surfaces for readable Nitro preview control contrast without changing page-color priority, file access or device routing.
- [7ff05f55](https://github.com/pingdotgg/t3code/commit/7ff05f556d75b9fee302f4ebf54fb25c0645f154) — refresh the Nitro PR review guide notice when its title, description or action changes; preserve retry and write-access guards.

Both commits accounted for: two integrated, no new holds.

## Range 49: 7ff05f55…a0010462 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/7ff05f556d75b9fee302f4ebf54fb25c0645f154...a001046277e0b6c602a79ca8067e5b04808ba3de)

### Integrated behavior

- [73d69616](https://github.com/pingdotgg/t3code/commit/73d696160608b3d6baa6ec1fdefa1a45e5af8143) — allow an explicitly requested preview recording when reading the overlay settings fails; default key and mouse overlays remain off, with existing capture permissions unchanged.
- [a0010462](https://github.com/pingdotgg/t3code/commit/a001046277e0b6c602a79ca8067e5b04808ba3de) — pause cloud link state reads when the owning window is hidden, refresh on return, and continue reading while an explicit connection is pending. Preserve existing configuration and scope checks; no new tunnel, discovery or lifecycle action.

Both commits accounted for: two integrated, no new holds.

## Range 50: a0010462…dd61eb9d (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/a001046277e0b6c602a79ca8067e5b04808ba3de...dd61eb9db1f5f9bc246111a1ebe1d7028f18c97b)

### Integrated behavior

- [4546d06f](https://github.com/pingdotgg/t3code/commit/4546d06f68940a1f4e4e3191abfcdbd742353699) — unwrap the IPv6 hostname for the Electron development TCP readiness probe, without changing the dev server's binding or exposure.

### Excluded behavior

#### [dd61eb9d](https://github.com/pingdotgg/t3code/commit/dd61eb9db1f5f9bc246111a1ebe1d7028f18c97b) — share Cursor SDK platforms for workspace model catalog caching (#70693)

**Excluded.** The platform promise is keyed by workspace/store lease, not verified account or credential identity, and cached catalogs lack an explicit freshness/invalidation contract. A shared pending platform creation may race interrupted lease disposal; the upstream source also presupposes previously held fork-agent resumption. Verify account-specific catalog isolation and SDK credential behavior, rejection/retry and cancellation/disposal synchronization, freshness, and preserve the fork's current lifecycle before integration.

- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/CursorAgentSdk.test.ts`

Both commits accounted for: one integrated, one explicit hold.

## Range 51: dd61eb9d…03159956 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/dd61eb9db1f5f9bc246111a1ebe1d7028f18c97b...03159956aed25a53837f445751a1be249b1b0d60)

### Integrated behavior

- [03159956](https://github.com/pingdotgg/t3code/commit/03159956aed25a53837f445751a1be249b1b0d60) — split the remote prefix before extracting the repository path, so bracketed IPv6 hosts do not become path components. Existing host/provider validation, native hash/query handling and permissions remain unchanged.

Follow-up to range 50: bracket IPv6 in the development readiness timeout message only, preserving the unwrapped socket target and non-IPv6 diagnostics (review of fork PR #520).

One upstream commit integrated; no new holds.

## Range 52: 03159956…2bdfd379 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/03159956aed25a53837f445751a1be249b1b0d60...2bdfd3794dfc8f5f0bcb8322cf4dbc67f50ded52)

### Excluded behavior

#### [2bdfd379](https://github.com/pingdotgg/t3code/commit/2bdfd3794dfc8f5f0bcb8322cf4dbc67f50ded52) — a subagent's failure notice keeps its own task name (#70784)

**Excluded.** The completion cutoff depends on upstream historical provider-native run selection absent from the retained fork, including the previously held background settlement/link delivery chain. Preserve explicit task ID and existing child-thread matching and remote routing. The cutoff alone cannot establish the correct historical run, especially for a later run with a null completion timestamp. Verify same-child multiple native runs, late finish notices, null completion timestamps, explicit task IDs and remote child/owner routing together before integrating.

- `apps/web/src/components/chat/V2LifecycleRow.tsx`

One upstream commit accounted for: one explicit hold; no runtime changes.

## Range 53: 2bdfd379…d12c2983 (6 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/2bdfd3794dfc8f5f0bcb8322cf4dbc67f50ded52...d12c29836a70eec96e093ce5f502ca0942df3d6d)

### Integrated behavior

- [582599eb](https://github.com/pingdotgg/t3code/commit/582599ebde76dd3e8ccb4a3964477561b5e30285) — classify generated auto-import, auto_route and Flutter localization files in diff summaries and ordering. Preserve additional fork classifier fixtures.
- [a87f2c6a](https://github.com/pingdotgg/t3code/commit/a87f2c6a5e6d3fc311a5af59e4b36aecd7ed6d7c) — show the existing IPC error message formatter's concise reason on CLI install and PATH failures; no command or permission change.
- [d12c2983](https://github.com/pingdotgg/t3code/commit/d12c29836a70eec96e093ce5f502ca0942df3d6d) — already implemented by the fork; retain Nitro's unique export directories with finally cleanup and React Native's unique-directory helper for both save and share, including failed writes. No source replacement.

### Excluded behavior

#### [d22c7265](https://github.com/pingdotgg/t3code/commit/d22c726575520520ee879a0af1a7583f3ff2fb37) — count each agent once across multiple tasks (#70606)

**Excluded.** Depends on held workflow counts and historical provider-native identity/settlement. The fork already deduplicates linked remote follow-ups; local child IDs can represent multiple historical tasks. Preserve identity and settlement until same-child multiple runs, mixed live/terminal/workflow counts and remote environment identities are tested together.

- `packages/client-runtime/src/state/subagentDisplay.ts`
- `packages/client-runtime/src/state/subagentRuntime.ts`
- `packages/client-runtime/src/work-log/threadFeed.test.ts`
- `packages/client-runtime/src/work-log/threadFeed.ts`
- `packages/shared/src/orchestrationV2PendingBackgroundWork.ts`

#### [1d557ba6](https://github.com/pingdotgg/t3code/commit/1d557ba679c9b45b652a009aeeb373fffba21043) — use the folder shown after pasting a path (#70715)

**Excluded.** Native callback/ref attachment and queued submit can race environment switches or stale native text, especially before selecting a clone/worktree location. Preserve existing behavior pending iOS/Android paste, environment switch, browse and submit tests, programmatic callback suppression and correct environment ownership.

- `apps/mobile-nitro/src/features/projects/AddProjectScreens.tsx`
- `apps/mobile-nitro/src/features/settings/ScheduledTasksScreen.tsx`

#### [536bf758](https://github.com/pingdotgg/t3code/commit/536bf7580d782e264580a34336d3ff02f501c72a) — agent tabs use the default browser viewport (#70726)

**Excluded.** One server-global last-reported viewport persists after disconnect; the desktop-only client predicate is not a server authorization or precedence rule. Verify owner/scope/default precedence, dimensions bounds, multi-client/disconnect behavior and existing preview controls before changing agent tab defaults.

- `apps/server/src/preview/ServerBrowser.test.ts`
- `apps/server/src/preview/ServerBrowser.ts`
- `apps/web/src/browser/BrowserProfileReporter.test.ts`
- `apps/web/src/browser/BrowserProfileReporter.ts`
- `packages/contracts/src/preview.ts`

Six upstream commits accounted for: two integrated, one already implemented and retained, three explicit holds.

## Range 54: d12c2983…16857e17 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/d12c29836a70eec96e093ce5f502ca0942df3d6d...16857e17e06ae5db33887fa58f66ba5967f464d9)

### Excluded behavior

#### [16857e17](https://github.com/pingdotgg/t3code/commit/16857e17e06ae5db33887fa58f66ba5967f464d9) — pulling keeps an ignored local file the new commits would replace (#70736)

**Excluded.** A legal branch containing an equals sign uses the environment config mechanism, which Git before 2.31 silently ignores; the old-Git regression exercises only the command-line config path on an ordinary branch. Config-read errors or truncated output can also discard effective merge options, while the retry reads configuration again but reuses the captured options. Do not claim ignored-file protection until fail-closed effective config validation and consistent retry/branch ownership are proven. Test equals-sign branches on old/current Git, overwrite-ignore precedence, config failure/truncation, GIT_CONFIG overrides, both attempts and branch switches. Preserve current fork behavior and documentation.

- `apps/server/src/vcs/GitVcsDriverCore.test.ts`
- `apps/server/src/vcs/GitVcsDriverCore.ts`
- `docs/user/project-settings.md`

One upstream commit accounted for: one explicit hold; no runtime changes.

## Range 55: 16857e17…d7c5fdb3 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/16857e17e06ae5db33887fa58f66ba5967f464d9...d7c5fdb3d61cf45af8ca3d2446e61d5d8a3a73a4)

### Integrated behavior

- [11979bcb](https://github.com/pingdotgg/t3code/commit/11979bcb4eb5fa23f64d229550146b7cacca4067) — name and highlight .NET notebook cells using saved per-cell language. Apply the existing safe language-character whitelist and length bound to unknown per-cell metadata before making a display-only source name; preserve inert markdown, size limits and known aliases.
- [d7c5fdb3](https://github.com/pingdotgg/t3code/commit/d7c5fdb3d61cf45af8ca3d2446e61d5d8a3a73a4) — React Native queued-run edit saving state survives thread reopen using existing scoped store. Existing environment/run/message identity, attachment upload and permission checks remain in force.

### Excluded behavior

#### [7a93e6fa](https://github.com/pingdotgg/t3code/commit/7a93e6fa8d66ee4c6ff4ba14a35730295b1de382) — skip duplicate plugin requests during Grok Build startup (#70724)

**Excluded.** Depends on previously held Cursor SDK platform/lease and fork-session behavior absent from the retained adapter, and its SDK patch and lockfile do not match the fork. Verify actual patched SDK request ownership, per-send scope, cancellation and prompt-ready behavior across accounts before integrating; preserve existing SDK and lockfile.

- `packages/provider-cursor/src/server/CursorAgentSdk.test.ts`
- `packages/provider-cursor/src/server/CursorAgentSdk.ts`
- `packages/provider-cursor/src/server/startupRequests.ts`
- `patches/@cursor__sdk@1.7.0.patch`
- `pnpm-lock.yaml`

Three upstream commits accounted for: two integrated, one explicit hold.

## Range 56: d7c5fdb3…09d57f3b (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/d7c5fdb3d61cf45af8ca3d2446e61d5d8a3a73a4...09d57f3b2ca930cef3bb9e81353b30138422c032)

### Integrated behavior

- [40084d87](https://github.com/pingdotgg/t3code/commit/40084d870b8e55fa99dfee4f3e60aed58ed811d1) — make the existing issue description edit pencil visible on hover of its section heading. Preserve title and description edit/focus behavior and all permission checks. Adapt the upstream browser regression to the existing fixture and move the pointer away before the initial opacity check.

### Excluded behavior

#### [09d57f3b](https://github.com/pingdotgg/t3code/commit/09d57f3b2ca930cef3bb9e81353b30138422c032) — Claude side chats keep the full conversation after many workflows are stopped (#70892)

**Excluded.** Its extended stopped-workflow cursor walk and earlier-turn projection depend on the absent upstream `readEarlierTurn` resolver/callback and prior native context/message provenance changes. Applying only the SQL filter would leave dead behavior; switching to the new walk without its complete identity and rollback semantics risks an incorrect side-chat source. Keep current provider-thread-scoped, fail-closed resolver. Verify more than four stopped workflows, actual source cursor/run/user message identity, rollback/synthetic boundary, later active work, cross-provider/thread isolation and bounded query count before integrating.

- `apps/server/src/orchestration-v2/Adapters/ClaudeAdapter.ts`
- `apps/server/src/orchestration-v2/ProjectionStore.ts`
- `apps/server/src/orchestration-v2/ProviderTurnStartService.ts`

Two upstream commits accounted for: one integrated, one explicit hold.

## Range 57: 09d57f3b…1c08bdd7 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/09d57f3b2ca930cef3bb9e81353b30138422c032...1c08bdd7211ae4c370c7fc643e3c3573553aeb00)

### Compatible and overlap-preserving changes

- [1c08bdd7](https://github.com/pingdotgg/t3code/commit/1c08bdd7211ae4c370c7fc643e3c3573553aeb00) — use the new distinct Android Nitro vector launcher artwork and monochrome adaptive icon. Remove the replaced PNG to avoid competing resources. Preserve the existing fork-specific `T3C Nitro` app label and resource-backed widget accessibility name rather than replacing them with upstream `T3Nitro` and a hard-coded `T3 Code` label. Package, signing, deep-link and update identity unchanged.

Retained fork branding and accessibility paths:

- `apps/mobile-nitro/android/app/src/main/res/values/strings.xml`
- `apps/mobile-nitro/android/app/src/main/res/layout/widget_agent_activity.xml`

One upstream commit accounted for: one compatible overlap-preserving integration.

## Range 58: 1c08bdd7…425c97c7 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/1c08bdd7211ae4c370c7fc643e3c3573553aeb00...425c97c74cf9cf6ed2333b9739f73564eca6dd01)

### Compatible and overlap-preserving changes

- [425c97c7](https://github.com/pingdotgg/t3code/commit/425c97c74cf9cf6ed2333b9739f73564eca6dd01) — resolve literal filenames returned by the workspace index or selected in previews, preserving a literal colon suffix such as `report:12-15` when saving or opening. Reuse the fork's existing network-root boundary and POSIX backslash safeguards; preserve existing positional-link resolution, no new decoding. Browser and focused path tests cover literal suffixes, encoded text, Windows and symlink behavior. Native drag portion held below.

### Excluded behavior

#### [0764a494](https://github.com/pingdotgg/t3code/commit/0764a4943bf16de5d0afa882a3ebb98fa75b9d58) — retry interrupted scheduled tasks after a failed startup write (#70750)

**Excluded.** Depends on absent upstream release-key, activation and polling architecture. Preserve the fork's receipt/slot/webhook recovery and current startup behavior until retry provably retains active reservation/run provenance, accepted command receipts and atomicity. Verify same-timestamp clock, receipt database unavailability, manual/webhook/scheduled cases, fork DueHint polling wake and fault injection without duplicate dispatch.

- `apps/server/src/scheduledTasks/ScheduledTaskService.test.ts`
- `apps/server/src/scheduledTasks/ScheduledTaskService.ts`

#### Native drag fallback portion of [425c97c7](https://github.com/pingdotgg/t3code/commit/425c97c74cf9cf6ed2333b9739f73564eca6dd01)

**Excluded portion.** Retain existing fork pagehide, detached source and closed-window cancellation guards. The second positional attempt needs explicit ambiguous-link provenance and a verified negative result distinguishing a missing literal from permission/machine/bridge errors; real filenames must not be stripped. Verify cancellation during both async attempts, host and operate scope and all native bridge callers before adding fallback.

- `apps/web/src/components/ChatMarkdown.tsx`
- `apps/web/src/components/ComposerPromptEditorTiptap.tsx`
- `apps/web/src/components/chat/UserMessageContextChips.tsx`
- `apps/web/src/useNativeFileDrag.ts`

Two upstream commits accounted for: one partial compatible integration with explicit held portion, one explicit hold.

## Range 59: 425c97c7…36fdf064 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/425c97c74cf9cf6ed2333b9739f73564eca6dd01...36fdf064722f3274af8a25c165ae299017f1a01f)

### Integrated behavior

- [36fdf064](https://github.com/pingdotgg/t3code/commit/36fdf064722f3274af8a25c165ae299017f1a01f) — index sidebar project scope keys and use Set membership for filtering and new-thread shortcuts. Preserve saved selection order, pinned ordering, scratch aliases, archived/missing behavior, environment-scoped members and the fork's extracted sidebar scope mount. Import-context adaptation does not restore the retired shared resolver import.

One upstream commit accounted for: one integrated, no new holds.

## Range 60: 36fdf064…8a2b6af0 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/36fdf064722f3274af8a25c165ae299017f1a01f...8a2b6af0c54b34a7159592d0ef87848cb2f5d658)

### Integrated behavior

- [9fc90d62](https://github.com/pingdotgg/t3code/commit/9fc90d629ed7a8e684011f6aab8ee685cc29852f) — wake an existing authorized watched-PR thread when its merged/closed state is saved, using the existing serialized pass and one-second debounce. Current watch/project identity, fresh read, settlement/handoff, own-merge and launch deduplication safeguards unchanged. No quota auto-resume change.
- [8a2b6af0](https://github.com/pingdotgg/t3code/commit/8a2b6af0c54b34a7159592d0ef87848cb2f5d658) — decode lone Mac Simplified Chinese FD–FF symbols, retaining the fork's GBK lower lead range, valid-trail and bounds checks, and existing paired-A0 compatibility. Preserve valid FD/FE trail bytes, ordinary GBK and Japanese behavior; add focused parser regressions.

Two upstream commits accounted for: two integrated, no new holds.

## Range 61: 8a2b6af0…e9969f23 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/8a2b6af0c54b34a7159592d0ef87848cb2f5d658...e9969f23860d144c8cfecf6cbfc7445d71b0ea39)

### Integrated behavior

- [e9969f23](https://github.com/pingdotgg/t3code/commit/e9969f23860d144c8cfecf6cbfc7445d71b0ea39) — retain the empty body line of a newly opened composer code block so that dictation and terminal-selection insertion at the caret stay inside the fence. Preserve adjacent empty fences, nonempty serialization, existing context-reference and run ownership behavior. Upstream code-block and rich-text document regressions are integrated unchanged.

One upstream commit accounted for: one integrated, no new holds.

## Range 62: e9969f23…cee6e518 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/e9969f23860d144c8cfecf6cbfc7445d71b0ea39...cee6e5182e0af5b58e0755a5e89264b01df43e36)

### Excluded behavior

#### [cee6e518](https://github.com/pingdotgg/t3code/commit/cee6e5182e0af5b58e0755a5e89264b01df43e36) — record before and after ACP compaction token counts (#70686)

**Excluded.** Conflicts with the fork's distinct bare `/compact` capability and owned compaction instructions, activation and callback-generation ownership, and synthetic versus real compaction completion. The upstream first-completion bookkeeping may freeze a projected completion before the native completion arrives; a later lower session-usage report is not necessarily attributable to the same compaction. Preserve both existing source and tests exactly, including context-usage reset and held command gating, until explicit same-compaction attribution is verified. Required regressions include real before/after/zero counts, duplicate/failed/overlapping completions, late native versus projected completion, callback generation/session replacement, stale reports across turns, bare capability versus owned instructions and existing permission/item identity.

- `apps/server/src/orchestration-v2/Adapters/AcpAdapter.test.ts`
- `packages/provider-acp/src/server/adapter.ts`

One upstream commit accounted for: one explicit hold.

## Range 63: cee6e518…ba07c538 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/cee6e5182e0af5b58e0755a5e89264b01df43e36...ba07c538512067aafd5467eb362d6da71957566b)

### Integrated behavior

- [6c1ce045](https://github.com/pingdotgg/t3code/commit/6c1ce04589c642407689993b032814f0f24609eb) — preserve the existing ACP command exit code field precedence, adding only an integer `metadata.exit` fallback for completed command results such as Kilo. Existing interrupted/running handling, command execution and permission semantics remain unchanged; integrate the original zero/nonzero regression.

### Excluded behavior

#### [81b01b64](https://github.com/pingdotgg/t3code/commit/81b01b641d2723685d59fc6bdf378da768a557c8) — prevent requeue of a follow-up after the steered turn fails (#70973)

**Excluded.** Depends on previously held OpenCode reconnect, settlement and stream lifecycle changes. The grace interval, failed durable ID/sequence, server-exit admission, replay and held failure terminal selection are coupled. Retain the fork's current delivery and settlement behavior until the same ownership and lifecycle constraints are demonstrated. Verify delivery after failure, unread state, repeated/reconnect/failure identity, no duplicate prompt or settlement and no cross-session admission.

- `apps/server/src/orchestration-v2/Adapters/OpenCode2Adapter.test.ts`
- `packages/provider-opencode/src/server/v2/adapter.ts`

#### [ba07c538](https://github.com/pingdotgg/t3code/commit/ba07c538512067aafd5467eb362d6da71957566b) — Stop should not hide a steer the agent never received (#70975)

**Excluded.** Overlaps previously held transaction, recovery and steer identity changes. Equal completion/start timestamps do not prove lack of provider delivery (fast acknowledgements, frozen/coarse clocks); absence from pending steers can also reflect other cleanup. Preserve the existing fork request error and settlement behavior until explicit acknowledgement provenance and transactional idempotent cancelled effect identity are available. Verify late delivery versus Stop, requeue/recovery and race cases, thread scope, exact delivery attribution and one notice without silently swallowing request failure. Keep the coupled contract and all call sites unchanged.

- `apps/server/src/orchestration-v2/Adapters/CodexAdapter.test.ts`
- `apps/server/src/orchestration-v2/Adapters/CodexAdapter.ts`
- `apps/server/src/orchestration-v2/EventSink.ts`
- `apps/server/src/orchestration-v2/Orchestrator.ts`
- `apps/server/src/orchestration-v2/ProviderRuntimeRecoveryService.ts`
- `apps/server/src/orchestration-v2/ProviderTurnControlService.ts`
- `apps/server/stories/SteeringAndStop.story.ts`

Three upstream commits accounted for: one integrated, two explicit holds.

## Range 64: ba07c538…267eb755 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/ba07c538512067aafd5467eb362d6da71957566b...267eb755a7a4442a624e463bedbfd9907bc9bf8e)

### Integrated behavior

- [267eb755](https://github.com/pingdotgg/t3code/commit/267eb755a7a4442a624e463bedbfd9907bc9bf8e) — inhibit the panel's Add surface shortcut while its owner window's responsive mobile sidebar is open or closing. Keep desktop and mounted closed sidebar behavior, existing modal guards, focus and keyboard checks; add browser regression cases for all four sidebar states.

One upstream commit accounted for: one integrated, no new holds.

## Range 65: 267eb755…3b481c83 (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/267eb755a7a4442a624e463bedbfd9907bc9bf8e...3b481c830908fc31f714a4f2679bdabfb9390e6c)

### Integrated behavior

- [ef801c8e](https://github.com/pingdotgg/t3code/commit/ef801c8eb31d25348ff3271c46dcef557b7384d2) — use a 1047 round trip to reset inherited terminal input modes without saving the main cursor. Preserve the fork's actual inherited alternate exit, cursor save before that exit, input reset flags and reserved byte/window limits. Add cold history regression cases for main and inherited 47, 1047, 1049 modes.
- [5afc5673](https://github.com/pingdotgg/t3code/commit/5afc567317941257b8f7f14cd4d750728e5eba8b) — recognize whitespace before the single-line Hyprland Lua bind/global calls. Preserve app-specific removal, other bindings, conflict detection and complex Lua refusal. Add targeted spaced-call edit regression.
- [3b481c83](https://github.com/pingdotgg/t3code/commit/3b481c830908fc31f714a4f2679bdabfb9390e6c) — preserve the answering-thread link from the existing orchestrator-recorded request-matched answer when the adapter omits it. Keep current thread/item/request identity checks, answer content, authorization, event routing and transaction/receipt behavior; integrate upstream live-question regression.

### Excluded behavior

#### [3d97149f](https://github.com/pingdotgg/t3code/commit/3d97149f1160374c429e315370b26051e64252dc) — stop Usage from reopening model details on its own (#70805)

**Excluded.** The global keep-alive selection may already refer to a missing model on mount, and cleanup restricted to an open model does not clear that stale selection. An unguarded cleanup can also erase a newly selected model when the prior model disappears. Preserve the fork's current Traffic/Limits and model identity behavior until an owner-scoped selection cleanup clears only the still-matching stale key, including initially missing usage, disappearing/reappearing models, A-to-B selection during cleanup and deliberate reselection after route/filter/refresh changes. Require actual browser coverage with the fork's additional tabs and price dialog behavior.

- `apps/web/src/components/usage/UsagePage.tsx`

Four upstream commits accounted for: three integrated, one explicit hold.

## Range 66: 3b481c83…2aa04a00 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/3b481c830908fc31f714a4f2679bdabfb9390e6c...2aa04a00a704cc0be7f8bfbfbf1c543602f4c23b)

### Integrated behavior

- [58c732d7](https://github.com/pingdotgg/t3code/commit/58c732d7b516a50e10bb3252ae3f377b00a52e29) — handle failed helper IPC writes when the parent server dies during command startup, allowing existing disconnect cleanup to kill referenced process groups. Preserve the fork's explicit Ref/Close/unreference ownership, bounded test waits and helper PID checks. Adapt the exact upstream patch hunks and preload regression to the existing fork patch, recomputing its full SHA-256 lockfile hash. Require actual Linux launcher/group-kill and unreferenced/close regressions plus frozen installation; local socket setup is unavailable in the restricted runner.
- [f5db1351](https://github.com/pingdotgg/t3code/commit/f5db13519afeb5c841dc6a9b24ff0f348ace9e8c) — test-only optional hook synchronizes Antigravity's parked-worker test with transcript polling. Preserve absent-hook production cadence, existing interrupt/exit behavior, ACP ownership and compaction hold.
- [2aa04a00](https://github.com/pingdotgg/t3code/commit/2aa04a00a704cc0be7f8bfbfbf1c543602f4c23b) — reuse negative repository cache for ordinary detection while checkpoint strict unreadable handling retries once only on the work-tree probe error. Preserve ancestor scan/realpath, requested kind, redirect and path safeguards; propagate strict unreadable/redirect errors rather than treating them as repository absence. Integrate exact checkpoint and VCS registry regressions.

Three upstream commits accounted for: three integrated, no new holds.

## Range 67: 2aa04a00…dd67cea4 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/2aa04a00a704cc0be7f8bfbfbf1c543602f4c23b...dd67cea4a38f83c77e65247652996848a1fcd047)

### Integrated behavior

- [4d28ceba](https://github.com/pingdotgg/t3code/commit/4d28ceba5cf6182b18ecce6ba41b8fa410178534) — keep already completed screenshot bytes when the optional final window enumeration fails. Preserve prior lock checks, initial window lookup and capture failure handling, exact address/identity matching, cleanup and absence of text/metadata when identity cannot be verified; integrate Niri regression and exact Hyprland native change. Require actual compositor fixtures and Rust compile/test in hosted CI.
- [dd67cea4](https://github.com/pingdotgg/t3code/commit/dd67cea4a38f83c77e65247652996848a1fcd047) — extract the first real image alt attribute for shortened status comments without letting title/data-alt text spoof build status. Adapt to the fork's bounded deterministic details parser rather than importing another regex: quote-aware bounded tag scan, opening tags consumed whole, first exact case-insensitive alt, malformed/oversize tag leaves block intact. Preserve collapsed length and fullTextCursor, open details and existing multiline title behavior; add focused quoted/unquoted, false/duplicate alt, nested tag/title and malformed/oversize regressions.

Two upstream commits accounted for: two integrated, no new holds.

## Range 68: dd67cea4…fbd1eb61 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/dd67cea4a38f83c77e65247652996848a1fcd047...fbd1eb613a551fffbfd5964a746a0f5e49e2a674)

### Integrated behavior

- [0259305a](https://github.com/pingdotgg/t3code/commit/0259305abdd7ad562d818618dc4f935a018b307a) — preserve valid nonbreaking spaces in mobile branch search and loading/empty state calculations. Adapt Nitro to the existing branch query signature without reinstating held mobile rendering changes; retain the exact React Native scheduled-task picker fix and existing ASCII-only sanitization.
- [1af30927](https://github.com/pingdotgg/t3code/commit/1af30927ac10a27a59d756b6f867328cbf94116e) — safely serialize code spans containing literal backticks, including text across inline chips, using a shared delimiter helper also used by Markdown clipboard. Preserve fork normalization cache and context-reference handling; integrate exact upstream rich-text serialization and selection regressions.
- [fbd1eb61](https://github.com/pingdotgg/t3code/commit/fbd1eb613a551fffbfd5964a746a0f5e49e2a674) — prevent automatic settlement from discarding visible PR watches and queued held wakes. Add the dispatch-time guard and projection regression, retain the fork's existing pending-task monitor guard/test as a conservative fallback alongside the visible-link guard, and keep dismissed links, explicit settlement and queue ownership unchanged.

Three upstream commits accounted for: three integrated, no new holds.

## Range 69: fbd1eb61…0795591d (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/fbd1eb613a551fffbfd5964a746a0f5e49e2a674...0795591d0ced1cb65110f50fbd49d1f3ceb73bbe)

### Integrated behavior

- [7435181f](https://github.com/pingdotgg/t3code/commit/7435181f14ed3b29cf7a867f555f13027cff6e52) — initialize and reset Hyprland action registration as unavailable until the portal confirms the current action. Do not parse a portal key chord for a Hyprland-owned action; preserve the non-Hyprland shortcut validation, session and sender checks, retry/configuration boundaries and capture permissions. Integrate exact fake-portal rejection and pending-state regressions.

### Excluded behavior

#### [0795591d](https://github.com/pingdotgg/t3code/commit/0795591d0ced1cb65110f50fbd49d1f3ceb73bbe) — fix(provider-core): Claude keeps working while a subagent runs (#70813)

**Excluded.** Changes model-facing Claude delegation instructions and adds real-model eval cases. The repo requires the old/new affected evals and a full model run; CI only validates graders and does not run paid model evals. Preserve the existing native/background delegation, worktree/settings and no-fallback policies until the affected Claude agent-versus-delegate behavior is verified on the same model with ordinary background shell work and dependent/independent delegation controls. Do not spend provider credits or claim a language-only check proves model behavior.

- `evals/mcp-tool-use/cases/threads-vs-tasks.ndjson`
- `packages/provider-core/src/server/orchestrationInstructions.ts`

Two upstream commits accounted for: one integrated, one explicit hold.

## Range 70: 0795591d…5183ba43 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/0795591d0ced1cb65110f50fbd49d1f3ceb73bbe...5183ba43786856f4333995c576acbc6734c1411c)

### Excluded behavior

#### [5183ba43](https://github.com/pingdotgg/t3code/commit/5183ba43786856f4333995c576acbc6734c1411c) — fix(server): threads, workflow steps and scheduled tasks start without a saved default model (#71024)

**Excluded.** Replaces the existing missing-default refusal with the first listed provider's default across available instances, without a preferred or explicitly authorized account. The displayed-model predicate alone does not establish billing authorization, managed-policy admission, or usable quota; the automatic fallback check only considers exhaustion when a configured fallback exists. An unbound MCP scheduled task can persist that arbitrary selection for repeated runs. Preserve existing explicit/inherited model selection, saved/hidden default handling and configured fallback; no silent model/account selection or quota autoresume change. Revisit with explicit opt-in or default, deterministic authorized instance/model selection, project and managed policy, exhausted/unknown quota, no paid-provider fallback without consent, unbound scheduled-task persistence/replay, and workflow/client/MCP authorization regressions covering multiple providers. The new one-provider positive tests do not establish these boundaries.

- `apps/server/src/mcp/OrchestratorMcpService.ts`
- `apps/server/src/mcp/toolkits/project/handlers.test.ts`
- `apps/server/src/mcp/toolkits/project/handlers.ts`
- `apps/server/src/orchestration-v2/runtimeLayer.test.ts`
- `apps/server/src/workflows/WorkflowAgentThreads.ts`

One upstream commit accounted for: one explicit hold, no integrated behavior.

## Range 71: 5183ba43…0e6b9894 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/5183ba43786856f4333995c576acbc6734c1411c...0e6b9894ac3af7dffc245c73b8c21a2b5136168d)

### Integrated behavior

- [793ff124](https://github.com/pingdotgg/t3code/commit/793ff124172f00e5035bf94c15ed5dc1b8247899) — flatten the PR detail read-version atom family only, using the existing canonical source/answer pair so a mounted read retains its last settled version across GC during refresh. Preserve existing equality/version/TTL, mutation, routing and authorization behavior. Integrate exact story and testkit accessor; the unrelated atom-family conversions remain held below.
- [0e6b9894](https://github.com/pingdotgg/t3code/commit/0e6b9894ac3af7dffc245c73b8c21a2b5136168d) — preserve rendered `<br>` line breaks and literal whitespace when copying full or partial preformatted commands. Adapt the sole-pre branch to the existing fork scanner rather than reintroducing held inline-code selection behavior. Preserve existing citation, math, diagram, sanitization and non-pre serialization; integrate exact unit/browser regression cases.

### Excluded behavior

#### [446e57fd](https://github.com/pingdotgg/t3code/commit/446e57fd306b7f6d77fab82f91417e14a560dfa8) — perf(server): resolve loose SHA-1 checkpoint refs without spawning Git (#70770)

**Excluded.** The worker reads Git directories and loose refs directly, bypassing the existing strict Git verification and repository ownership, safe-directory, redirect and realpath protections. A textual HEAD prefix, path/ref string and SHA-1/header checks do not prove Git-equivalent validity; a stat-then-read size bound also permits a concurrent replacement. Preserve the existing strict Git resolution and unreadable/redirect propagation. Revisit with Git-equivalent repository admission/ownership and ref validation, symlink/commondir/redirect and packed/ref-storage handling, malformed HEAD/ref/object rejection, bounded race-safe reads and actual Git parity tests.

- `apps/server/src/vcs/GitVcsDriver.ts`
- `apps/server/src/vcs/gitLooseCheckpointRef.test.ts`
- `apps/server/src/vcs/gitLooseCheckpointRef.ts`
- `apps/server/src/vcs/looseCheckpointRef.raw.cjs`

#### [793ff124](https://github.com/pingdotgg/t3code/commit/793ff124172f00e5035bf94c15ed5dc1b8247899) — other atom-family conversions in the PR checkbox refresh fix (#70822)

**Partially excluded.** The shared PR detail read-version fix is independent and integrated above. Other tuple/object-key conversions affect single-use device tickets, permission-scope caching and mobile project/workspace-mode state with fork-specific caller differences. Retain the current per-viewer, environment/project and scope ownership until coherent structural-key reuse, collection/lifetime, viewer reentry/ticket invalidation, permission revoke/connection switch and project/workspace behavior are covered across both mobile clients. Do not mix in their call sites or test mock changes.

- `apps/mobile-nitro/src/features/newChat/newChatContext.ts`
- `apps/mobile-nitro/src/state/device.ts`
- `apps/mobile-nitro/src/state/newChat.test.ts`
- `apps/mobile-nitro/src/state/newChat.ts`
- `apps/mobile/src/state/device.ts`
- `apps/mobile/src/state/project-has-threads.ts`
- `packages/client-runtime/src/state/commandPermissions.ts`
- `packages/client-runtime/src/state/olderSettledThreads.ts`

Three upstream commits accounted for: one fully integrated, one partially integrated and one fully held.

## Range 72: 0e6b9894…ff787d1f (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/0e6b9894ac3af7dffc245c73b8c21a2b5136168d...ff787d1fedbdee3a9a6ffdf13bff893941e2c8b0)

### Integrated behavior

- [ff787d1f](https://github.com/pingdotgg/t3code/commit/ff787d1fedbdee3a9a6ffdf13bff893941e2c8b0) — attach each newly read accessibility node to its parent before awaiting children, preserving already-read nested controls in progress snapshots if a descendant read times out. Preserve existing depth/node/serialization bounds, edge-sliver ancestor handling, root and captured-window identity, capture permissions, and stop/late-read isolation. Add a deterministic gated descendant regression that fails on the previous serialization and checks that late children are not admitted after stop.

One upstream commit accounted for: one integrated, no new holds.

## Range 73: ff787d1f…7a598f56 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/ff787d1fedbdee3a9a6ffdf13bff893941e2c8b0...7a598f56cbda60a1cf890bfa94c026a7b23bd15b)

### Integrated behavior

- [7a598f56](https://github.com/pingdotgg/t3code/commit/7a598f56cbda60a1cf890bfa94c026a7b23bd15b) — refresh the Nitro issue detail inspector when displayed fields, labels, assignees, linked pull requests, relevant access capabilities or busy state change, even when counts remain identical. Integrate the exact upstream revision stamp, preserving the existing route target, RPC and authorization boundaries.

### Excluded behavior

#### [f027dbf3](https://github.com/pingdotgg/t3code/commit/f027dbf3ea181850f71947c8842c0267779e5ce7) — hide early Labs section behind its search phrase again (#71038)

**Excluded.** The fork already exposes Fold Background Updates with the other visible beta preferences (including remote thread live updates). The upstream revert introduces hidden-settings state, schema and search-phrase gating, which would hide an existing discoverable preference. Preserve the current visible setting and search. Revisit only with a deliberate change to Labs discoverability and coverage of existing stored settings and search navigation. All 19 upstream paths remain unchanged or absent.

Two upstream commits accounted for: one integrated and one fully held.

## Range 74: 7a598f56…9e8bbe7f (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/7a598f56cbda60a1cf890bfa94c026a7b23bd15b...9e8bbe7f053a316f06aaf06ac26027a24cd8e1a0)

### Excluded behavior

#### [9e8bbe7f](https://github.com/pingdotgg/t3code/commit/9e8bbe7f053a316f06aaf06ac26027a24cd8e1a0) — Captains run other threads (Labs) (#67294)

**Excluded as a coherent feature.** Captains changes agent ownership, thread visibility and takeovers; it expands interception of messages, approvals and questions, scheduling/turn dispatch and handoff, MCP command authorization, orchestration policy/projection and relay behavior across desktop/web, React Native, Nitro and provider adapters. Its hidden-Labs dependency and several altered orchestration/provider paths overlap previously held or fork-owned behavior. Preserve all existing thread ownership, permissions, quota and selected-provider/account decisions, workflow and scheduler behavior, fork UI and existing authorization checks; do not introduce a partial or hidden feature by carrying over UI or wire types alone. Revisit as a dedicated reviewed feature only after a product decision, with explicit opt-in, same-/cross-environment and project boundaries, guest/MCP scopes, provider/account/billing constraints, approval and question forwarding ownership, durable handoff/recovery, cancellation/retry, and native client behavior validated end to end. All 257 changed upstream paths are retained exactly as on the fork parent or remain absent. The upstream commit is accounted for in genuine Git ancestry, but its behavior is not integrated.

One upstream commit accounted for: one fully held.

## Range 75: 9e8bbe7f…c7cca55e (6 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/9e8bbe7f053a316f06aaf06ac26027a24cd8e1a0...c7cca55ec4f03a1783b42d07137ef0d9b016b83d)

### Integrated behavior

- [a19c2d9f](https://github.com/pingdotgg/t3code/commit/a19c2d9fc9d86a7c76a469d0a3b8fbfcaf08f0ce) — recognize unstarred shape properties and bookmark start/end as ignored RTF form-field result destinations, matching the existing reader. Adapt narrowly to the fork's scanner, keeping nested-comment/field handling, binary bounds, valid checkbox state checks and cached visible text. Add scanner and real document-preview regression assertions.
- [a32d374b](https://github.com/pingdotgg/t3code/commit/a32d374be94872a798daa97348805143524b4f32) — integrate the exact web route-drag cancellation, missing-ID guard, shared row-order helper and browser regression that cancels a stale drop and permits a fresh retry. Preserve existing route and command authorization. The native clients are held below.

### Excluded behavior

#### [afed833c](https://github.com/pingdotgg/t3code/commit/afed833cbc84ee56883b998e7a1826ce3c8f8458) — credit Capy under the T3 Captains setting (#71044)

**Excluded.** Captains itself remains held in Range 74, so there is no corresponding settings row or translated feature credit to display. Retain all 12 changed paths unchanged; carry attribution with the dedicated feature if it is later adopted.

#### [bcc03bc2](https://github.com/pingdotgg/t3code/commit/bcc03bc21ef94675e8ab2920d87d752ff6e01103) — checkpoint restore isolation skips idle ancestor provider threads (#70846)

**Excluded.** Filtering provider rows before decoding explicitly treats corrupt or missing task state as idle, including a test accepting `{}` as an ancestor provider row. Missing task evidence is not proof of idleness before a destructive file restore. Preserve strict decoding and fail-closed isolation; require verified provider identity, idle/active status and malformed JSON/active ancestor coverage. Both `CheckpointRestoreSafety.ts` and its test remain unchanged.

#### [cc6a5cbf](https://github.com/pingdotgg/t3code/commit/cc6a5cbf82c1d813d192779666109b02ee89843c) — report which machine failed to save a Labs setting (#70842)

**Excluded.** The upstream mobile settings-write and save-queue helpers are absent or previously held in this fork, and the scoped writer/caller contract differs. Do not copy dependent UI paths without preserving per-machine write ordering, failure feedback, interruption and current scoped authorization. All eight upstream paths remain unchanged or absent; revisit coherent fork-specific writers and both native clients with mixed success/failure, cancellation and reconnection tests.

#### [a32d374b](https://github.com/pingdotgg/t3code/commit/a32d374be94872a798daa97348805143524b4f32) — native route-drag implementations (#70840)

**Partially excluded.** The web/shared implementation is integrated above. Nitro's upstream `ReorderPage.tsx` is absent, and the fork's React Native route list owns its variable-height drag state and keyed remount. Keep those two paths unchanged or absent; require an owner-scoped order snapshot/invalidation across gesture start, movement and end, route removal and same-order recovery, keyboard actions, environment switches and actual native behavior before changing them.

#### [c7cca55e](https://github.com/pingdotgg/t3code/commit/c7cca55ec4f03a1783b42d07137ef0d9b016b83d) — search version tags in the browser address bar (#70863)

**Excluded.** This extends previously held `b6aa8814` version/private-host classification and package-version semantics, absent in the fork. Retain both preview paths unchanged; revisit only with coherent, privacy-preserving URL-versus-search classification that does not send local/private hosts, credentials, ports, paths, queries or fragments to a search engine.

Six upstream commits accounted for: one integrated, one partially integrated and four fully held.

Footprint reconciliation: six previously held paths have unchanged source and measured divergence across this range, but their earlier caps understated that existing divergence. Raise only those caps to the exact measured counts (+22 total: Nitro composer attachments +4, MCP project tools +3, server settings +10, sidebar logic +2, file preview panel +1, Settings panels +2). No other feature allocation or product code changes. This accounts for existing reviewed fork differences while preserving the aggregate guard.

## Range 76: c7cca55e…acf6a7af (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/c7cca55ec4f03a1783b42d07137ef0d9b016b83d...acf6a7af00a8fcd76aad98a350a33bca03e21563)

### Integrated behavior

- [acf6a7af](https://github.com/pingdotgg/t3code/commit/acf6a7af00a8fcd76aad98a350a33bca03e21563) — move narrow sidebar rename focus to its focusable row before removing the input, latch the settled state before synchronous blur, and ignore repeated row activation keys. Integrate exact upstream hunks, retaining desktop focus restoration, existing rename permission and IME behavior. Add a real-app browser regression for commit once, focus restoration, held Enter isolation, Escape cancellation and fresh activation.

One upstream commit accounted for: one integrated, no new holds.

## Range 77: acf6a7af…33b0b196 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/acf6a7af00a8fcd76aad98a350a33bca03e21563...33b0b1963bedcf03c779c38083b85ef9fdafe683)

### Integrated behavior

- [15726729](https://github.com/pingdotgg/t3code/commit/1572672965d7665b75c723431048f3d733145a8b) — integrate only the independent HTTP 416 response metadata fix and AssetAccess regression: forward `content-range` for 416 without forwarding content-length or body. Preserve existing status translation, private/no-store and nosniff, signed asset and authorization behavior. Azure fetching remains held below.
- [c50fe893](https://github.com/pingdotgg/t3code/commit/c50fe893bd1dc7445bbee3e2c0757a952f29d030) — skip direct outward symlinks before probing them during automatic repository discovery, under the existing probe semaphore. Exact source and regression covering both depths, external absolute/relative links and internal link. Preserve final real-path containment and history checks, explicit scan behavior and unknown/readLink-failure fallback. An outward lexical alias that ultimately leads back inside may be conservatively skipped by automatic discovery.
- [33b0b196](https://github.com/pingdotgg/t3code/commit/33b0b1963bedcf03c779c38083b85ef9fdafe683) — map 11 additional Office macro/template/slideshow extensions to existing document, spreadsheet and slide icons. Static filename presentation only; no file interpretation or execution.

### Excluded behavior

#### [15726729](https://github.com/pingdotgg/t3code/commit/1572672965d7665b75c723431048f3d733145a8b) — Azure DevOps credential-backed attachment previews (#36148)

**Partially excluded.** The 416 fix is independent and integrated above. The Azure media fetch uses environment-wide CLI authentication for arbitrary URL-derived organization/project/repository, rather than proving the signed request's repository and cwd identity. Its URL-only cache can reuse data across a credential switch or revoke, and download/body accumulation lacks an explicit byte cap. Preserve existing media authorization and renderer routing; do not introduce new authenticated image fetch, client URL resolution or signed image provenance until repository/account scope, credential/cache identity and revocation, bounded download and native/web signed-media tests are verified. All 24 other upstream paths remain unchanged or absent.

Three upstream commits accounted for: two integrated, one partially integrated.

## Range 78: 33b0b196…230c98f4 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/33b0b1963bedcf03c779c38083b85ef9fdafe683...230c98f4798440754f511f5a9c9a17c5c6095db9)

### Integrated behavior

- [1033861e](https://github.com/pingdotgg/t3code/commit/1033861e81581455521ee52251f15981392b86cf) — preserve Nitro worktree branch and repository picks when reselecting the same project on the same environment. Integrate exact synchronous selector guard and test; adapt the actual picker to a narrow state wrapper that checks the current environment/project pair at invocation and delegates to the existing durable `selectNewChatDestination`. No reset fields are supplied on a same-pair reselect; a different project or environment still clears picks and the existing update path drops PR/reference checkout context. Preserve shared-draft association persistence, move guard, ownership, rollback and upload isolation, and leave the separate scratch selection unchanged. Add regression coverage for durable ordinary and recovered shared drafts.
- [230c98f4](https://github.com/pingdotgg/t3code/commit/230c98f4798440754f511f5a9c9a17c5c6095db9) — detect an existing wildcard IPv4 listener before establishing a localhost forward. Exact temporary host-probe and regression changes; permanent forward remains bound to loopback, with existing environment identity, same-machine rejection, IPv6 and ephemeral-port checks. No forwarding permission or route changes.

Two upstream commits accounted for: two integrated, no new holds.

## Range 79: 230c98f4…6536f9c1 (6 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/230c98f4798440754f511f5a9c9a17c5c6095db9...6536f9c1db4b586bdd1850cdfa34d264e861b17b)

### Integrated behavior

- [87e64c2d](https://github.com/pingdotgg/t3code/commit/87e64c2d78029f910e45ca0f68160e32c4f5597f) — manual Claude Resume reuses the already-running process only when replacing it would end live background work and the existing native thread, query policy, liveness, model compatibility and other reuse checks still pass. Exact source and regression verify one process, one continuation prompt and preserved background work; the previous replacement guard still refuses incompatible identity/policy. New-process Resume remains unchanged. This is not quota auto-resume, no early quota-reset trigger or account-selection change.
- [6536f9c1](https://github.com/pingdotgg/t3code/commit/6536f9c1db4b586bdd1850cdfa34d264e861b17b) — memoize the React Native safe-area context value when compact Android Settings is open with floating tabs disabled, retaining existing values and the original object in other modes. Exact upstream hook/render change; native review-over-Settings interaction requires verification.

### Excluded behavior

#### [e35b538e](https://github.com/pingdotgg/t3code/commit/e35b538ed14ca32ca7866dae80c7cbab3c52803f) — warn when SVG text can stretch in full screen (#60646)

**Excluded.** The new CDP evaluation expects a RemoteObject result shape absent from the fork's current renderer schema, introduces untrusted SVG DOM traversal and model-facing preview warning, and changes model eval cases/runner together. Retain all three paths unchanged. Require coherent bounded rendering tests (nested use, cycles, hidden text/nonstretch, unchanged measurement/screenshots/timeout) and actual evaluation before porting; no paid eval authorized.

#### [38bbb470](https://github.com/pingdotgg/t3code/commit/38bbb4708096218b9ead08b6117a32dd3bbddacd) — protect ignored local file during branch switch in pull (#70984)

**Excluded.** Extends prior-held Git pull behavior. Separate fetch/read of mutable `FETCH_HEAD` and subsequent pull leaves a branch switch window after the check and can consume another concurrent fetch's result; unbounded direct file read and refused-target fallback also require validation. Preserve the existing fork Git operation and local file protections; require branch/HEAD and fetch-ref ownership across irreversible worktree changes, concurrent fetch/checkout and ignored-file regression tests. Both source/test paths unchanged.

#### [67b77b11](https://github.com/pingdotgg/t3code/commit/67b77b11a48fbb599200911227c545a1d919309b) — queued message after Force stop of frozen Codex (#70988)

**Excluded.** Introduces an adapter-wide closing-app-server set rather than a thread/session-owned readiness barrier. Unrelated blocked writers can delay a queued message and timeout still allows it to resume; no regression tests establish exact closing generation/ownership or stale callback isolation. Preserve existing per-thread stop/queue/handoff behavior and re-evaluate with independent sessions, interrupted stop, timeout and stale callback tests. One adapter source path unchanged.

#### [bff3e285](https://github.com/pingdotgg/t3code/commit/bff3e28580a647b296bcccd91b335c5ed7f1fc10) — Codex feedback works after idle (#70869)

**Excluded.** The new reopening path reconstructs a last-session account with current model/options and policy, rather than proving the exact persisted prior configuration, so a changed model may be invalid or unauthorized for the old account. Runtime/credential issuance precedes the deletion check, and that check does not serialize deletion/revocation against upload. Keep explicit feedback on the current live session; require exact prior account/model/session identity, pre-open authorization, deletion/revoke serialization and idempotent externally sent feedback before reopening. All four provider/session/RPC paths unchanged.

Six upstream commits accounted for: two integrated, four fully held.

## Range 80: 6536f9c1…5b91a3ed (10 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/6536f9c1db4b586bdd1850cdfa34d264e861b17b...5b91a3ed6c3e8c907590959b7d817f479df67eae)

### Integrated behavior

- [228ec601](https://github.com/pingdotgg/t3code/commit/228ec601b0523cb92c773fb7190ae7f5ed202b39) — use the existing partial stop-request index for a small non-null run-ID selection with only the interrupt-request type. Adapt both query call sites to the returned `WHERE` fragment, keeping all other filters, mixed/null/empty run handling, ordered results and existing alternatives. No lifecycle mutation. Compare actual SQL builder result parity and query plan against existing behavior.
- [98bd2479](https://github.com/pingdotgg/t3code/commit/98bd247929d5aa17e0985189f9e230e1e2a08b67) — exact React Native and Nitro explicit Copy link action for an already-displayed provider authorization URL. Keep the existing flow/interaction and consent acceptance; no additional credential storage or logging. Native clipboard/device behavior remains to be verified.
- [2f30b509](https://github.com/pingdotgg/t3code/commit/2f30b50924a768990260bf11b823183edd161d0e) — preserve a provider session if its own next run is preparing, starting, running or waiting even before the session is marked busy. Integrate exact source, and adapt the starting-run fixture without reinstating the previously held unreadable-subagent behavior. Preserve fail-closed read handling and existing release-unless-busy recheck, authorization and idle sign-in behavior.
- [5b91a3ed](https://github.com/pingdotgg/t3code/commit/5b91a3ed6c3e8c907590959b7d817f479df67eae) — scope failed access-setting retries to the most recent save, only still-unsaved targets and no active confirmation. Add a guard before a retiring subscription can close a newer toast with the same ID, and reject empty retry targets. Preserve confirmation, environment scope and managed policies, and never retry a target that subsequently reached the requested value.

### Excluded behavior

#### [8e975129](https://github.com/pingdotgg/t3code/commit/8e9751293f8c39b732c1da9714ec6a16d9cee1eb) — recreate missing worktree for moved thread (#69650)

**Excluded.** Recreating or reusing a disappeared worktree touches VCS metadata, context handoff, workspace restore and provider turn start across a previously held recovery boundary. Missing folder and recovered path are not proof of current ownership, safe reuse or matching Git identity. Retain all seven paths unchanged; require verified project/worktree identity, no deletion/overwrite of user content or another thread's checkout, moved environment/policy and durable recovery tests.

#### [ac65fcdf](https://github.com/pingdotgg/t3code/commit/ac65fcdf117be205c6dde08f4b09ebd2f425b232) — show failed dictation retry in composer (#70034)

**Excluded.** Fork lacks the held `hasRetainedRetry` voice lifecycle contract. A stale retry could begin a fresh microphone recording, rather than retrying the retained recording on its owning draft. Keep all seven native/shared paths unchanged or absent; revisit retained recording identity, focus/draft/environment ownership, pending send and cancellation on both clients.

#### [3180d572](https://github.com/pingdotgg/t3code/commit/3180d5729e1921d5d4e8483d94be15a261270def) — GitHub Enterprise Server PR images (#35443)

**Excluded.** Expands authenticated attachment fetching to arbitrary enterprise hosts and depends on previously held Azure/client gallery and signed media changes. Preserve existing source-control host, repository/account, credential, redirect and private-network boundaries. Require scoped signed URL provenance, cache separation/revoke, approved enterprise authority and bounded download across all clients. All 23 paths unchanged or absent.

#### [949aafdb](https://github.com/pingdotgg/t3code/commit/949aafdbff53a6b57ef16e92130cc863a2e93ee8) — keep typing focus when an agent clicks another browser tab (#70047)

**Excluded.** Looks up a renderer-supplied global Electron webContents ID without proving current attached guest/window ownership on asynchronous focus movement; hidden or replaced tab could take focus. Injected input-mode changes also affect user page state and event delivery. Keep all four paths unchanged; require current owner/generation, disconnected/replaced tab, cross-window and input focus tests with existing fork preview protections.

#### [046a6647](https://github.com/pingdotgg/t3code/commit/046a6647d934d9ac85bd2498e00c3f8ecd7e0334) — preserve history editing first prompt after OpenCode recovery (#61024)

**Excluded.** Depends on previous held OpenCode recovery/settlement/projection and turn-start behavior. Preserve all three paths unchanged; require exact native session/history identity, recovered prompt and queue ownership, reconnect and replay isolation before integration.

#### [3a02f122](https://github.com/pingdotgg/t3code/commit/3a02f12270ecca4fe72189053711863286836070) — retain OpenCode native history when forking before running turn (#61203)

**Excluded.** Coupled to held OpenCode history recovery and provider fork/turn-start lifecycle. Preserve all four paths unchanged; require durable native history identity, fork boundary, running turn cancellation/settlement and stale callback isolation.

Ten upstream commits accounted for: four integrated (three adapted), six held.

## Range 81: 5b91a3ed…559da24b (14 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/5b91a3ed6c3e8c907590959b7d817f479df67eae...559da24b62c99f0b5ca13bd10e66bda8d5ada7ff)

### Integrated behavior

- [1a445e11](https://github.com/pingdotgg/t3code/commit/1a445e11276914ac25071e18ac469c50c295765a) — integrate only the exact Nitro manual Resume failure explanation in ThreadScreen: distinguish interruption, background-work refusal and missing operate scope from other failure, showing the existing alert path. No new retry command, account change or auto-resume trigger. Timeline worktree retry remains held.
- [927ece0d](https://github.com/pingdotgg/t3code/commit/927ece0d872f15703fe9989c2ce80d2e8479b8c2) — use a positive finite numeric pixel height for the Nitro Android HTML artifact preview, where viewport units can resolve to zero. Preserve existing default for other clients and source mode; reject nonfinite/invalid input rather than inserting a raw string in style, keep CSP, sandbox, no-referrer and escaped srcdoc. Add direct regression tests.

### Excluded behavior

- [f742d626](https://github.com/pingdotgg/t3code/commit/f742d6265328336a3a758b7b5522552d06fa3632) — HOLD four checkout retry paths. Reclaims a hook-failed worktree via in-memory launch identity and filesystem dev/inode/mtime; mutable Git admin identity, cross-thread ownership and same-path replacement/TOCTOU remain unproven. Preserve previously held checkout recovery boundaries; require durable ownership and no user content overwrite.
- [f1803a56](https://github.com/pingdotgg/t3code/commit/f1803a56c60d291b6b5ee6ae14e8341e5834f41b) — HOLD seven compaction/provider schema paths. Codex generated protocol, Cursor fallback/account/model and background process lifecycle are coupled to held behavior. Require explicit selected account/model and supported capability, active background preservation and actual compaction parity.
- [581c0187](https://github.com/pingdotgg/t3code/commit/581c0187ead6e3f86b75bf20df9558089ac0c311) — HOLD Claude wake MCP config source. The early continuation return can reuse a live process before query policy/selection checks and excludes eager configuration from the tools fingerprint. Preserve credential, policy and MCP server configuration checks across wakes.
- [0324c034](https://github.com/pingdotgg/t3code/commit/0324c0349869d2feb9c7fce5e598c21fae52191f) — HOLD RunExecution source/story. The fork performs the lost-root-tool read before its failed-run write retry; merely excluding storage-unavailable from the catch can bypass finalization. Require coherent move into retry retaining unique-violation fallback, ownership, failed-read retry and actual story coverage.
- [febabfda](https://github.com/pingdotgg/t3code/commit/febabfda2862dac265406e29286390e1388f10d1) — HOLD six provider/compaction lifecycle paths. New blocked sentinel and restored ready state span provider/session/start and prior held compaction/transcript behavior. Require preserving ownership and exact summary generation/settlement while work starts during switch.
- [b5a613a7](https://github.com/pingdotgg/t3code/commit/b5a613a7279799a72efd4c71de0bea101b0d295b) — HOLD two Codex sound cleanup paths. Moving the cleanup finalizer before exclusive open (`wx+`) can force-remove a preexisting file on EEXIST or failed open. Require ownership set only after successful exclusive creation, close-before-delete, actual abort/download/delivery tests; do not delete files not owned by the operation.
- [cf3fa404](https://github.com/pingdotgg/t3code/commit/cf3fa404d2e4a810f871a2c1ff8983f44a4b37ae) — HOLD all seven secure-paste/voice paths. Async frame can capture old draft/environment/authorization; recursive repeated-text search can overflow, and retained dictation lifecycle is previously held. Require current-owner/generation/focus, no credential use after scope switch, bounded parsing and explicit user intent.
- [1a445e11](https://github.com/pingdotgg/t3code/commit/1a445e11276914ac25071e18ac469c50c295765a) — PARTIAL HOLD Timeline worktree retry. Assumes held Captains imports and prior worktree checkout/recovery behavior; persistent retry must prove current stopped generation, liveness, checkout identity and cleanup. Only the independent manual Resume explanation is integrated above.
- [8ba1066c](https://github.com/pingdotgg/t3code/commit/8ba1066c7453b40a536f5f6eadab524dc9c5abe9) — HOLD two OpenCode autonomous wake paths, direct continuation of held reconnect/settlement/late-start lifecycle. Preserve pending start and native turn ownership until coherent stale callback/reconnect/cancel tests.
- [c5e85e12](https://github.com/pingdotgg/t3code/commit/c5e85e12b687ef4acf1c703984ad66f5ffc1f743) — HOLD Codex usage parser/test. The parsed 429 UTC deadline is not cosmetic: it updates failure resetAt and flows through quota routing/scheduled wake. Preserve existing quota reset/snooze behavior; verify ordinary rate limit vs account quota, exact account/clock interpretation and scheduled wake authorization. No paused early-reset work resumed.
- [0d5ebc9d](https://github.com/pingdotgg/t3code/commit/0d5ebc9d543644b47ac61a3f52e5da694322c560) — HOLD seven ACP opt-in cancellation paths. `shownConsent` is checked before a distinct async Effect that clears the active interaction; a newer request can replace it between check and clear, and accept can race withdrawal. Require generation-atomic clear/respond with exact request and direction, cancellation before handler install, stale accept/new-link tests, and unchanged protocol opt-out. Preserve existing provider authorization controls.
- [7d53ce5b](https://github.com/pingdotgg/t3code/commit/7d53ce5bea0f1b758bd9b1ab93b581e441a9dacc) — HOLD ThreadRouteView, depends on held visibility/openKey/tag evidence logic; replacing fork off-shell checks could show stale cached/hidden routes. Require exact visible parent and subagent identity/authorization after reload.
- [559da24b](https://github.com/pingdotgg/t3code/commit/559da24b62c99f0b5ca13bd10e66bda8d5ada7ff) — HOLD three tracking-ref watcher paths. Parsed multiline Git path output and fallback origin lack verified ref/realpath containment; missing-ancestor search is not bounded to Git metadata, so malformed or symlink paths can watch outside repo. Require bounded metadata resolver, actual first push/packed/reftable/branch and remote mismatch/Windows deletion coverage.

Fourteen upstream commits accounted for: one integrated, one partially integrated and twelve fully held.

## Range 82: 559da24b…ad91f6e7 (12 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/559da24b62c99f0b5ca13bd10e66bda8d5ada7ff...ad91f6e766aa7b91a1e71c3c5b1e44994dfdb79a)

### Integrated behavior

- [92fe8f8c](https://github.com/pingdotgg/t3code/commit/92fe8f8c627a86ff310889d7fe1dca60ee3258ae) — Integrate exact feedback trace list keyboard shortcut metadata for Space and Shift+Space. The existing focus-owned shortcut guard recognizes the metadata; preserve composer routing.
- [32aac29e](https://github.com/pingdotgg/t3code/commit/32aac29e03576ab25d9c0e1248d75171de80ce1a) — Integrate light/dark Find match theme tokens for text and existing thread math selectors only; keep the fork's current file-find selectors, read-aloud and citation styling and active-match colors.
- [c470fc2c](https://github.com/pingdotgg/t3code/commit/c470fc2cfae58bb945b2293397c9575e99c040ae) — Integrate exact attachment reuse denial error guidance and regression test. The denied reference remains denied; guide the agent to the existing current-thread upload flow without changing authorization.

### Excluded behavior

- [000523a5](https://github.com/pingdotgg/t3code/commit/000523a5f09e38eee0365f2acb3ed2cce63d7769) — HOLD. Thread deletion and provider stop/recovery span separate asynchronous writes. Require durable ownership and generation checks across session, cursor and OpenCode, including pending stop timeout; retain existing behavior.
- [1edec557](https://github.com/pingdotgg/t3code/commit/1edec55774c216147c0f659a4b4b1e601b2e661c) — HOLD. Windows terminal no-viewer/PID write changes have asynchronous viewer replacement and PID reuse risks; approximate VT parsing is not a robust ownership boundary. Require native terminal lifecycle tests.
- [239ab864](https://github.com/pingdotgg/t3code/commit/239ab8647cfd118e099d2d9f6b2fcf58beb809d4) — HOLD. Browser crash recovery can equate two missing session IDs and reclaim an unrelated viewer. Require current attached guest ownership and generation, including replaced tab/window and disconnected crash cases.
- [4e60c4c6](https://github.com/pingdotgg/t3code/commit/4e60c4c61659e060d4ca332971466a4bd338c860) — HOLD. Settle script runner marker and authorization are checked separately from final terminal write; moved or reopened thread can race execution. Require atomic current-owner/generation check.
- [3ef9687b](https://github.com/pingdotgg/t3code/commit/3ef9687b6ff6403313c3aa54296f123b95f7e76d) — HOLD. Merge wake suppression changes dynamic script parsing and queue lifetime. Preserve existing wake provenance; require bounded script observation and exact run/merge identity.
- [347c655e](https://github.com/pingdotgg/t3code/commit/347c655ed26cad8be5e3668061108e6733b7a80c) — HOLD. Claude private SDK input-stream enqueue and marker handling depend on held steering and PDF context behavior. Require exact active query and background report ownership.
- [6443559c](https://github.com/pingdotgg/t3code/commit/6443559c9694160d57a0d48baeb2008b374c821a) — HOLD. GitLab SSH alias login relies on missing loginHost resolver and changes token selection and GITLAB_HOST authority. Preserve credential scope until verified host and alias identity.
- [c0288579](https://github.com/pingdotgg/t3code/commit/c0288579336f39333ff2d7e4561fa72e84ae5223) — HOLD. Whole-group transfer to a Captain depends on the fully held Captains feature and ownership/visibility contracts. Keep all related paths unchanged or absent.
- [ad91f6e7](https://github.com/pingdotgg/t3code/commit/ad91f6e766aa7b91a1e71c3c5b1e44994dfdb79a) — HOLD. Claude compaction after background subagent completion assumes held task_notification lifecycle and non-awaited notifiedTask patch. Preserve current wake/compaction semantics until exact task completion and generation ownership are proven.

Twelve upstream commits accounted for: three integrated (one adapted), nine held.

## Range 83: ad91f6e7…e3c3e5d7 (13 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/ad91f6e766aa7b91a1e71c3c5b1e44994dfdb79a...e3c3e5d7212ffd98ac1c96e2ddee3ccdb93f9096)

### Integrated behavior

- [88c4ae4f](https://github.com/pingdotgg/t3code/commit/88c4ae4ff27cf73431a4c3dddb2f14485e98adb9) — Adapt only the existing mobile finished-child notice row to variable height. Preserve other fixed-height items and layouts; match actual notificationChildThreadId classification.
- [076dca7c](https://github.com/pingdotgg/t3code/commit/076dca7cd02f6bd5da978f175a8789541ef42289) — PARTIAL. Integrate exact current-project PR listing partial-error notes and test. Preserve the existing all-empty error, scope and pagination; omit paid evaluation fixture.
- [1b033c07](https://github.com/pingdotgg/t3code/commit/1b033c07a4ba9dddf117e1a66fdc880fcb47b422) — Integrate exact existing childTurnsContinue field on stalled-provider give-up conversion to failed. Keep the existing child turn alive when explicitly signalled; no new run, retry, quota wake or ownership change. Extend existing story.
- [fea55076](https://github.com/pingdotgg/t3code/commit/fea550767a70fdbb0407d1f6f22f8b8cf3d3f396) — PARTIAL. Render href-less web Markdown links as a span with the original id and nested link children, without navigation; retain other link handling. Hold native/shared parser changes.

### Excluded behavior

- [89fbb8f5](https://github.com/pingdotgg/t3code/commit/89fbb8f5a31fc257c6ba7694c1bb3625b28b20d4) — HOLD. Systemd OOM preference changes shared scope resource-victim selection and previous scope launch assumptions. Require actual user-manager and uresourced tests; retain existing fork scope behavior.
- [076dca7c](https://github.com/pingdotgg/t3code/commit/076dca7cd02f6bd5da978f175a8789541ef42289) — HOLD. PARTIAL HOLD evaluation fixture; no paid evaluation is authorized and no evaluation result is claimed.
- [c83a356c](https://github.com/pingdotgg/t3code/commit/c83a356caeba85d9b588300f049b6a22ecfd79dd) — HOLD. All 23 Tailscale paths held. Shared state binds current DNS suffix rather than stable authenticated tailnet identity; status/Serve/off races and desktop/server concurrent writes risk wrong network mutation. Require explicit rebind confirmation, stable owner identity recheck, fail-closed storage and native switch tests.
- [f95244ea](https://github.com/pingdotgg/t3code/commit/f95244ea52beadb80012c0c6f1d6bdd47913b7a5) — HOLD. OpenCode stopped-turn recovery depends on held finishLostTurn/reconnect; clearing busy states from a snapshot risks concurrent child starts. Require exact session-owned settlement and reconnect/deletion tests.
- [0b0045eb](https://github.com/pingdotgg/t3code/commit/0b0045eb6a32a23dac43e44072b005e141d6c175) — HOLD. ACP provider option is written before current model ceiling and owned-option checks, risking running a rejected provider/old account. Require authority and ceiling verified before mutation and exact postcondition.
- [73baf30b](https://github.com/pingdotgg/t3code/commit/73baf30b24edac46fd90c7ecba56def3b37909cb) — HOLD. Client moved-parent grouping changes visibility/routing inferred from continued keys, dependent on held Captains/moved lineage. Require currently authorized cross-environment target and stale/cyclic index tests.
- [447a7b06](https://github.com/pingdotgg/t3code/commit/447a7b060c0ed6432154779356b63d97fca47857) — HOLD. Delegation changes target default runtime mode selection and can skip stricter fork per-provider default. Require verified parent provenance/fence and no target policy escalation.
- [3ada1ec4](https://github.com/pingdotgg/t3code/commit/3ada1ec46c1f6ed11e458ea3094ca11d0ff4405e) — HOLD. ACP title/commit provider routing defaults missing provider/model evidence to requested identities, potentially forwarding prompts to wrong account. Require positive selected provider/model evidence and fail closed.
- [fea55076](https://github.com/pingdotgg/t3code/commit/fea550767a70fdbb0407d1f6f22f8b8cf3d3f396) — HOLD. PARTIAL HOLD native and shared Markdown link parser. Require fork citation/prose-file/stream offset parity, sanitization and bounded traversal/overlapping edits.
- [fd338a0e](https://github.com/pingdotgg/t3code/commit/fd338a0e6ba4b15111481630a827f83625daddaa) — HOLD. Workflow crash counter is global and can pause unrelated healthy runs; clearing failed-step result/data changes durable replay. Require exact crashing-step ownership and idempotent resume.
- [e3c3e5d7](https://github.com/pingdotgg/t3code/commit/e3c3e5d7212ffd98ac1c96e2ddee3ccdb93f9096) — HOLD. Checkpoint rewind recovery may infer lost native attempt identity from summary ordinals/unknown IDs; preserve existing rollback and citation metadata until exact checkpoint/session identity, worktree scope and no wrong-history overwrite are proven.

Thirteen upstream commits accounted for: two integrated, two partial integrations and nine fully held.

## Range 84: e3c3e5d7…59c9f343 (21 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/e3c3e5d7212ffd98ac1c96e2ddee3ccdb93f9096...59c9f343293a9cdb51eb28c5f98bc621e84e41f0)

### Integrated behavior

- [59c9f343](https://github.com/pingdotgg/t3code/commit/59c9f343293a9cdb51eb28c5f98bc621e84e41f0) — Integrate exact bounded optional preview action timeout for press and scroll, keeping modifier/locator validation and existing caller scope; broker request regression checks both timeouts.
- [6f1b7041](https://github.com/pingdotgg/t3code/commit/6f1b70411092661f42e98f229fa7937b11dc72e5) — Integrate exact delegated reply pagination identity check. If item, run or update identity differs or disappears between reads, return existing orchestration error rather than writing partial text; normal full pagination unchanged.
- [0ee37d95](https://github.com/pingdotgg/t3code/commit/0ee37d9520040638468b18ef78c225130a6b2733) — Adapt Pi compaction-point notification command discovery with existing bounded 5-second lookup, requiring extension source and exact command name. Preserve settings-off cleanup and continuation behavior. Unknown list clears cached threshold but retains cleanup obligation if previously reporting. Reuse list only within current turn and extend fake harness/regression for absent, wrong-source, unknown and disabled extension.
- [d64159f9](https://github.com/pingdotgg/t3code/commit/d64159f91845a3d2a66fc5203f2bfb705ffd15e2) — PARTIAL. Only Unicode punctuation matcher adaptation for Hermes, preserving apostrophes. No account badge allocation or provider mapping changes.

### Excluded behavior

- [82f31d8b](https://github.com/pingdotgg/t3code/commit/82f31d8b79127801772fd740bc30624844f6a596) — HOLD. Pi missing history recovery across four paths relies on inferred empty count and held lost-session behavior; require exact history ownership and selected-account/model proof before restoring private context.
- [0ad81fd5](https://github.com/pingdotgg/t3code/commit/0ad81fd5a82fbd3d33ffec56218c84d8bb7f23b3) — HOLD. Failed-start terminal event lifecycle clears map before durable event and adds detached listener. Require current-generation closure/settlement under failed reads and concurrent starts; retain prior held settlement behavior.
- [a187097e](https://github.com/pingdotgg/t3code/commit/a187097e340035593746221c2fd86923dec8faca) — HOLD. Codex orphan compaction lifecycle lacks exact generation and held provider compaction contracts; prove cancellation and next message ownership.
- [547e67fd](https://github.com/pingdotgg/t3code/commit/547e67fd12e54d8e1f928c5f97a56a6512b325d7) — HOLD. OpenCode asynchronous stop/resend race can interrupt a newer turn; require session-owned stop and fresh start under held reconnect semantics.
- [8481bb2b](https://github.com/pingdotgg/t3code/commit/8481bb2b03044736a061fdaf8ecec4a610992b3a) — HOLD. Tailscale display depends on held tailnet status/identity, polling can cause privacy prompts; preserve current verified network scope.
- [23552e38](https://github.com/pingdotgg/t3code/commit/23552e388892c847c7b4352456773f3fae361293) — HOLD. Antigravity stale reading publication compares optional account email, which can match two undefined values. Require exact account, credential epoch and authorized quota routing; no paused quota reset work.
- [8ff69d51](https://github.com/pingdotgg/t3code/commit/8ff69d512d3a9ede0881f944dab6563b398b8282) — HOLD. Untouched AGY quota visibility overlaps fork exhausted-window display/weighted pools and stale diagnostics; require dedicated display parity for each model/account, no hidden reset or routing.
- [81e5430d](https://github.com/pingdotgg/t3code/commit/81e5430dd30961b468f85224a7c078bf05e9f742) — HOLD. Remote Codex sign-in changes callback host/nonce/PKCE token routing and provider lifecycle; require verified local/current owner callback/credential boundaries and native login tests.
- [fc2e7819](https://github.com/pingdotgg/t3code/commit/fc2e781989e19b20844574c1ff41905ba1350f85) — HOLD. Codex MCP choice form changes generated protocol and current elicitation/response identity. Preserve consent/authorization until exact request owner and cancellation generation proven.
- [112d0304](https://github.com/pingdotgg/t3code/commit/112d0304d4d104fa69cfb991dc0b7e109b5d307d) — HOLD. Provider switch-back may infer abandonment across attempts and stop a newer or same session. Require exact run/generation and current provider ownership.
- [92bf723b](https://github.com/pingdotgg/t3code/commit/92bf723ba1bb75e3ef35dc8778b4ad2683a9b5ea) — HOLD. Antigravity CSRF token/profile wait changes process identity and header propagation. Require current shared process/credential owner and verified endpoint, no token leakage.
- [d0a6f897](https://github.com/pingdotgg/t3code/commit/d0a6f897111b1e583def73ae182fc335da959dc5) — HOLD. Cursor history deduplication by count can collapse distinct billed events/teams, cache migration loses historical data and denial string can suppress genuine 401/403. Require bounded stable account/event identity and complete/denied distinction.
- [0edee76c](https://github.com/pingdotgg/t3code/commit/0edee76c979f70d41e33b91df8f2a73a579d0196) — HOLD. Provider model picker relies on missing worktree-awaiting context and interacts with fork provider rules/favorites and localization. Require coherent disabled-state parity without enabling unauthorized switch.
- [d64159f9](https://github.com/pingdotgg/t3code/commit/d64159f91845a3d2a66fc5203f2bfb705ffd15e2) — HOLD. PARTIAL HOLD remaining 21 badge allocation and mapping paths. Preserve fork branding, custom initials, account pool and stability; require stable environment-scoped identity and consistent native/web rendering.
- [c02e69d2](https://github.com/pingdotgg/t3code/commit/c02e69d2eb897680c577d82269c7c5c4972aec3f) — HOLD. Inherited fork citation matching by visible row ID without proof of exact source lineage/visibility could open wrong hidden reply. Preserve current fork citation extraction and test web/Nitro/RN lineage before integration.
- [99bf886e](https://github.com/pingdotgg/t3code/commit/99bf886e16250eee3344b99e99eabbe828728115) — HOLD. Offline project picker changes grouping and edit eligibility based on cached reachability. Preserve fork manual ordering and authorization; require current remote identity and explicit offline behavior tests.
- [03cbb67e](https://github.com/pingdotgg/t3code/commit/03cbb67e249218019e1a110bd2f1a6d39889b6e4) — HOLD. Manual automation interrupted schedule update lacks exact dispatch ownership guard and differs in webhook/run count. Require exact started action generation and preserve edited schedule/pending webhook.
- [937e0971](https://github.com/pingdotgg/t3code/commit/937e097119c6ea7343771a48f68118451060de4a) — HOLD. Approval annotation/Claude allowlist removal includes delegated-thread read-state write side effect. Require current scope and existing consent policy before changing access classification.

Twenty-one upstream commits accounted for: three integrated, one partial integration and seventeen fully held.

## Range 85: 59c9f343…f036a113 (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/59c9f343293a9cdb51eb28c5f98bc621e84e41f0...f036a1136499b8685b8044b7ccc3ffa9b871e4fc)

### Integrated behavior

- [c074347f](https://github.com/pingdotgg/t3code/commit/c074347f044f77d84e8cfae6f269fcb124c78ad8) — PARTIAL. Normalize Persian and Arabic-Indic digits only in explicit SSH port fields and recognized inline/bracketed ports. Preserve unbracketed IPv6/host text and username/port precedence, existing range and error checks. Integrate exact normalization helper and add parser regression coverage.

### Excluded behavior

- [65e67b4c](https://github.com/pingdotgg/t3code/commit/65e67b4c00261efd1c537a9650e332f73e82aa9d) — HOLD both mobile Captains Agents screens; depends on fully held Captains feature and new provider lookup mapping, preserve existing visibility and account identity.
- [c074347f](https://github.com/pingdotgg/t3code/commit/c074347f044f77d84e8cfae6f269fcb124c78ad8) — PARTIAL HOLD three number-input UI paths. Nullable input event data and preventDefault before execCommand can swallow input; require actual IME/paste/native tests, keep existing controls.
- [e98da3ea](https://github.com/pingdotgg/t3code/commit/e98da3eacae8872e32fc6641bc8c8a6a33f7dc47) — HOLD Cursor SDK dependency, lock, tests and patch. Fork has distinct SDK changes; require exact nested diff and project-source filtering without losing startup/telemetry policy, frozen lock integrity and actual SDK security verification.
- [f036a113](https://github.com/pingdotgg/t3code/commit/f036a1136499b8685b8044b7ccc3ffa9b871e4fc) — HOLD Cursor runtime warm idle lifetime. Persistent Effect.never depends on held signout/settings/credential invalidation; require exact live-owner session and policy invalidation proof, no extra unauthorized persistence.

Four upstream commits accounted for: one partially integrated and three held.

## Range 86: f036a113…26633aa6 (8 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/f036a1136499b8685b8044b7ccc3ffa9b871e4fc...26633aa6653e097908e87081d0809249edaf53fd)

### Integrated behavior

- [56de7518](https://github.com/pingdotgg/t3code/commit/56de75180f701a85ad4cc80137004d878a3aa1d5) — Exact Cursor SDK AuthenticationError classification and fixed curated sign-in guidance. Existing sandbox and model error ordering, account selection and authentication behavior remain unchanged; regression checks raw rejection text is not shown.
- [f02b571a](https://github.com/pingdotgg/t3code/commit/f02b571a0a9aa2efb28f6ea21b5d4dfa833dce31) — Update Grok Build MCP OAuth documentation to match Settings → Tools sign-in, explicitly scoped to enabled projects/worktrees on the owning environment; retain existing CLI fallback.

### Excluded behavior

- [2e0ddcd4](https://github.com/pingdotgg/t3code/commit/2e0ddcd4c7e333943b1abe5c9ddc765e1ee91f40) — HOLD five Cursor rate-limit paths. Fresh account usage on current credential may not represent the failing turn's account and epoch; resetAt/modelCooldown affect automatic wake and quota routing. Preserve the paused reset work.
- [c743f24b](https://github.com/pingdotgg/t3code/commit/c743f24becc406844e3b7df6129a45ba698818da) — HOLD seven Cursor SDK crash recovery paths. Stale process group PID kill and implicit wake can affect reused or retired sessions. Require verified process identity, exact stopped generation, no duplicate continuation and real recovery tests.
- [f870be89](https://github.com/pingdotgg/t3code/commit/f870be8912798743632f2a01fe7aac49e4225147) — HOLD six PR generated text range paths together. Need immutable upstream base proof, same-host authenticated actual target (including configured GitLab authority), origin ancestry and current remote identity; unknown target must preserve origin range. Do not change creation target or push access.
- [c3a820b3](https://github.com/pingdotgg/t3code/commit/c3a820b38ea766bc336ef66255421abc594cebc1) — HOLD six Captains sidebar and ordering paths. Directly relies on excluded Captains visibility and may override fork manual group order.
- [e86fb8c3](https://github.com/pingdotgg/t3code/commit/e86fb8c3cdcec953d82eb5718fc84c9dc9ca9543) — HOLD Copilot compaction accounting four paths. Compaction events omit session identity; copies before first root usage, child compaction and duplicate event IDs may misattribute tokens. Require positive original owner, cache/replay parity, no double billing attribution and actual input format verification.
- [26633aa6](https://github.com/pingdotgg/t3code/commit/26633aa6653e097908e87081d0809249edaf53fd) — HOLD five delegated result handoff paths. Cross-machine forwarding needs exact immutable task/delivery generation and current destination authorization before forward and acknowledgment, re-move and revoked link/restart/cancel tests, citation and attachment scope preservation; stale handoff snapshots or arbitrary refusal text are not sufficient.

Eight upstream commits accounted for: two integrated, six held.

## Range 87: 26633aa6…974f78b3 (3 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/26633aa6653e097908e87081d0809249edaf53fd...974f78b37fa67b55f25ff9f8ad73275bc9d53ca1)

### Excluded behavior

- [cd473e20](https://github.com/pingdotgg/t3code/commit/cd473e20e457f8343b5be780d61f25438601cd5d) — HOLD three launch idempotency paths. The mismatch is detected after accepted replay can resume preparation and only compares text, not attachments/context/model/other launch inputs; missing original event fails open. Require canonical durable receipt validation before any resumed preparation and authorization, concurrent retry/edit/attachment regression.
- [27f9654d](https://github.com/pingdotgg/t3code/commit/27f9654d41c11b00c631651c169f4d3c96a00240) — HOLD five Cursor Captains tool and rule paths. Relies on excluded Captains role lifecycle and held Cursor plugin scopes. Require realpath and current owner proof including cross-drive Windows paths, no partial tool selection.
- [974f78b3](https://github.com/pingdotgg/t3code/commit/974f78b37fa67b55f25ff9f8ad73275bc9d53ca1) — HOLD both file preview performance paths. Exact edit callback change removes fork subline citation tracking; stable reveal/copy callbacks require current environment/project/path identity and stale teardown isolation. Preserve current quote retention/demotion, current unsaved copy, save flush and pop-out repaint. Dedicated measured browser tests required before integrating.

Three upstream commits accounted for: three held.

## Range 88: 974f78b3…af48bd46 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/974f78b37fa67b55f25ff9f8ad73275bc9d53ca1...af48bd46632fef9a67406e2c7aaaa6037577629b)

### Excluded behavior

- [bd55d044](https://github.com/pingdotgg/t3code/commit/bd55d0446748b1a3b943bdace8cc61612603dbfa) — HOLD both delegate quota paths. Recheck assumes a different quota-wait contract, chooses a shared-pool reading without exact failed account/credential epoch, and can reconcile and release unrelated queued work after a detached refresh. Preserve current quota routing and paused automatic reset behavior. Require positive complete same-account/model evidence, current owner generation and cancellation/revocation checks before and after the read, no unrelated wake/requeue and no extra autonomous spend.
- [af48bd46](https://github.com/pingdotgg/t3code/commit/af48bd46632fef9a67406e2c7aaaa6037577629b) — HOLD all 17 font preview redesign paths. Replaces sandboxed iframe and CSP with host-document font registration and a main-thread parser; the compressed byte cap alone does not bound decompression, character-set enumeration or glyph lookup. Preserve current isolation and dependency lock. Require verified bounded parsing in sandbox or worker, cancellation, strict finite metadata/axis limits, no network/credential expansion and malformed/large font, local text, theme/pop-out, lifecycle and browser tests.

Two upstream commits accounted for: two held.

## Range 89: af48bd46…33f76c44 (20 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/af48bd46632fef9a67406e2c7aaaa6037577629b...33f76c44bb485c9acb85c0a6aa6e0e849360161e)

### Integrated behavior

- [d0417e4d](https://github.com/pingdotgg/t3code/commit/d0417e4dfe965ff1f0f6d79e91c15b659d9878d1) — Adapt exact empty Worked fold and per-segment agents changes to the fork's existing countLiveSubagentTurnItems signature; preserve current workflow exclusions and background fold settings. Existing test covers steering and agents.
- [ff7393ec](https://github.com/pingdotgg/t3code/commit/ff7393ec492c7d3207ed8d9f6128e21dcf5fc089) — Exact web terminal reservation retains the original split surface resourceId and panes after closing the first pane, with regression test.
- [72ad069a](https://github.com/pingdotgg/t3code/commit/72ad069a64e27292dff4c6a16d54ae350d8f0cde) — Adapt exact same-home service status comparison to render installed symlink spelling, preserving fork log-path handling, current realpath ownership gate and other status checks. Two-way space-containing symlink regression.
- [5c6d04ca](https://github.com/pingdotgg/t3code/commit/5c6d04ca27074aa0b7e09a34788936ce2cbf2124) — Exact existing terminal drawer rendered ordering for neighbor selection after closing a tab while another is split.
- [47dfe00e](https://github.com/pingdotgg/t3code/commit/47dfe00e4b111bab86ac72f7eff97e3016a63788) — Exact Markdown display equation boundary fix and shared regression tests, preserve offsets and existing citation behavior.
- [22a7cf57](https://github.com/pingdotgg/t3code/commit/22a7cf57b88ee97bc9d4b55b64c4b0d918f655bc) — Equivalent or stronger already in fork: existing HandoffGit parent lstat directory and leaf File/SymbolicLink protection covers force-added links, tested symlink-parent and directory transitions. No product change.

### Excluded behavior

- [aaaea898](https://github.com/pingdotgg/t3code/commit/aaaea898466f426cef97a0bd6e8430fb50f145d4) — HOLD. Early quota auto-resume explicitly paused by owner; do not activate any early reset/wake or new retry/spend behavior.
- [8fc5fd73](https://github.com/pingdotgg/t3code/commit/8fc5fd73b6b869eba0ef7b7f50339ca6b8f5ed73) — HOLD. Claude changes MCP/skill configuration while active background query; preserve existing permission, pending work and live process lifecycle until exact ownership and compatibility.
- [248d9982](https://github.com/pingdotgg/t3code/commit/248d998237a9dd5653714873c497f8e5a20c111a) — HOLD. Nitro inline code/image gallery parser changes all three paths; nested native lookbehind/backreference and unbounded tick scans, escaped/mismatched delimiters and unsafe gallery destinations need Android/iOS parity and bounded tests.
- [61c6f3ee](https://github.com/pingdotgg/t3code/commit/61c6f3ee1476eddf26cd2fa7003478a84c265a8f) — HOLD. Claude tools change with scheduled wake relies on held process and policy reconfiguration/restoration; require exact live query, pending wake and current credential evidence.
- [aa36ff42](https://github.com/pingdotgg/t3code/commit/aa36ff42ed615bb1daeec252624455c6235b69c6) — HOLD. Claude background-work refusal reason depends on held query policy/restart lifecycle; preserve current message semantics.
- [850dadca](https://github.com/pingdotgg/t3code/commit/850dadcad7ff11c6f39795fa17ae0dcd2161b316) — HOLD. Named project root feature changes settings/RPC/tool contract and allows arbitrary existing writable absolute/home-relative folder; require explicit machine/project target, symlink/ownership and consent validation.
- [ac14bc44](https://github.com/pingdotgg/t3code/commit/ac14bc441c3ccb71e7ca27d25830d593c637e354) — HOLD. Dictation and approval changes can race newly shown approval/retained draft owner; preserve current microphone/input authorization and require stale callback/generation tests.
- [850db0dd](https://github.com/pingdotgg/t3code/commit/850db0dd049deb274a9e03e9775a63b93fbc117a) — HOLD. Startup repository scan caching overlaps held checkpoint/worktree leases and predicted roots, potential reuse stale policy or checkout identity; require coherent ownership and invalidation.
- [79a65b18](https://github.com/pingdotgg/t3code/commit/79a65b18e45484365ec3fbfcf3c12d69796c66e7) — HOLD. Project worktree status depends on missing own-checkout semantics, fork currently publishes only owned worktree branch; require exact subfolder/detached identity and no scope change.
- [a81ac923](https://github.com/pingdotgg/t3code/commit/a81ac923899863932370a03da6f7bdc8a9661d68) — HOLD. Delegation clientRequestId compares prompt only before external launch, not full canonical durable identity; retain ownership until transaction, changed inputs and concurrent retries verified.
- [8667b89d](https://github.com/pingdotgg/t3code/commit/8667b89d60511830b1007034b8eaa5a449e2e9db) — HOLD. Create threads replay run identity relies on held launch idempotency/event semantics; require exact receipt and current generation before returning run.
- [e94028c4](https://github.com/pingdotgg/t3code/commit/e94028c497b7a16364cfffb87f0a2c9e700309f1) — HOLD. Captains message delivery and queue visibility depend entirely on held ownership/role feature.
- [6014b6b1](https://github.com/pingdotgg/t3code/commit/6014b6b1df140991d130392e961849303f544bd5) — HOLD. Side-chat Working state depends on held moved-parent/connection visibility and cross-environment shell/list routing, requires exact current visibility and lifecycle tests.
- [33f76c44](https://github.com/pingdotgg/t3code/commit/33f76c44bb485c9acb85c0a6aa6e0e849360161e) — HOLD. Delegation by driver refresh can reselect credentials/provider epoch and drive unrelated account quota; retain existing fork routing and paused autoresume, require exact selected account and generation.

Twenty upstream commits accounted for: five integrated, one already equivalent and fourteen held.

## Range 90: 33f76c44…50ec00bc (7 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/33f76c44bb485c9acb85c0a6aa6e0e849360161e...50ec00bce08a748d68181f005d93dba6d6dc9e12)

### Integrated behavior

- [c6939c16](https://github.com/pingdotgg/t3code/commit/c6939c16c90fffc6d5146a453f4d7f876885c1b1) — Exact thread search overlay visibility and recent-search dismissal in web, React Native and Nitro. Clearing restores the thread list; preserve actual query, membership, ordering, route and native toolbar ownership. Existing browser regression covers clearing and keyboard behavior; native validation required.

### Excluded behavior

- [4f198a36](https://github.com/pingdotgg/t3code/commit/4f198a36d7e267ad41c2972737eb818e72044c96) — HOLD T3 Connect VPN route-triggered managed tunnel restart/cooldown; require current authenticated tunnel identity, bounded retry and existing fork route lifecycle.
- [e60c10df](https://github.com/pingdotgg/t3code/commit/e60c10df5e7f93c4018d9140bdfdd9e23c6bfdc2) — HOLD retained dictation after disconnect across 47 paths. Require exact owning draft, recording, environment and credential generation; no retries/new recording on stale input.
- [8ba4f565](https://github.com/pingdotgg/t3code/commit/8ba4f565785bb3440e8771580a9f59d8368e1e86) — HOLD mobile launch deep-link cache/global resource prioritization, require current authorized thread and linked environment identity, safe cached projection/route and lifecycle.
- [25498747](https://github.com/pingdotgg/t3code/commit/254987479bad338c8f9717110c16bc063b8b6bc3) — HOLD cross-version cached config digest/wire changes; previous settings defaults and current authorization policy need explicit version and cache validation before use.
- [2792e9a7](https://github.com/pingdotgg/t3code/commit/2792e9a75e76f838b40d0946e670e211d49f8571) — HOLD delegated task omission and counts across shell snapshots, preserve fork grouping/visibility and historical identity.
- [50ec00bc](https://github.com/pingdotgg/t3code/commit/50ec00bce08a748d68181f005d93dba6d6dc9e12) — HOLD Linux worker-based real Git index checkout changes; maintain fork fast-worktree lifecycle and prove lock, index, session and checkout ownership and failure rollback.

Seven upstream commits accounted for: one integrated and six held.

## Range 91: 50ec00bc…067a7e1e (8 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/50ec00bce08a748d68181f005d93dba6d6dc9e12...067a7e1ede38c7580077b7369251913a8cfe7219)

### Integrated behavior

- [30618b7f](https://github.com/pingdotgg/t3code/commit/30618b7f6c1da7ceaede17f0312ef798dce12d42) — Exact bounded per-Windows-scan install-directory cache and editor lookup, preserving fork macOS editor candidate import. Unreadable directories retain direct probes; test case, shared listing and next scan visibility. Native Windows verification required.
- [ebee7715](https://github.com/pingdotgg/t3code/commit/ebee77156d869704e9fa35184d6096d65803f2e7) — Partial exact FeedbackReport and FeedbackService source/test. Clarify requested feedback stays local when telemetry is off or paused; no sending changes, new telemetry or policy changes. Hold eval runner and fixture, no paid evaluation.
- [760f76ac](https://github.com/pingdotgg/t3code/commit/760f76ac12396a7d04bcc4af018bf0c877163c0e) — Exact desktop terminal CLI uninstall narrows marked symlinks to this home instead of other profiles, preserving explicit install replacement. Regression dual homes.

### Excluded behavior

- [ea9cf0e5](https://github.com/pingdotgg/t3code/commit/ea9cf0e5f04d98a184d7e4ef54d049374f345193) — HOLD mobile downloaded update/restart deferral depends on held retained dictation ownership; require exact draft/recording and app restart lifecycle.
- [cc73f828](https://github.com/pingdotgg/t3code/commit/cc73f828216bcd610828e8a9a0f2c51451f3b325) — HOLD Claude coalescing update first snapshot and RunExecution contract; verify fork TPS/streaming event timings, current run ownership and no suppressed terminal or background events.
- [8baa1db5](https://github.com/pingdotgg/t3code/commit/8baa1db57ef33aff589c2eff136997beb037459e) — HOLD Linux checkpoint raw reflog scans and listing fallback can misclassify concurrently changed refs not in snapshot; require exact revision/checkpoint ownership and concurrent fetch.
- [394b7959](https://github.com/pingdotgg/t3code/commit/394b7959a16833d552c174bdf04b3f9478ffc29a) — HOLD background dictation recording retention by stop instead of cancel; require exact recording/draft lifecycle and no fresh recording or stale send.
- [ebee7715](https://github.com/pingdotgg/t3code/commit/ebee77156d869704e9fa35184d6096d65803f2e7) — Partial hold eval fixture and runner; no paid or external evaluation authorized.
- [067a7e1e](https://github.com/pingdotgg/t3code/commit/067a7e1ede38c7580077b7369251913a8cfe7219) — HOLD Captains settle visibility and wake; depends on excluded Captains ownership and lifecycle.

Eight upstream commits accounted for: two integrated, one partial and five fully held.

## Range 92: 067a7e1e…74f824ee (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/067a7e1ede38c7580077b7369251913a8cfe7219...74f824eee161908f8ed2e229d7825a4248e0a1ea)

### Excluded behavior

- [74f824ee](https://github.com/pingdotgg/t3code/commit/74f824eee161908f8ed2e229d7825a4248e0a1ea) — HOLD as a coherent feature all 92 paths of cross-machine Captains takeover, extending the previously held Captains feature and remote thread ownership, visibility, management, authorization and handoff. Preserve every fork product path and current Labs visibility. Require explicit product decision, same- and cross-environment current identity, authenticated link revocation and target owner, exact takeover/delivery generation, permission and provider/account boundaries, cancellation/recovery and end-to-end native client tests. Genuine ancestry records the upstream commit; no Captains functionality is introduced.

One upstream commit accounted for: one held.

## Range 93: 74f824ee…cb5dce05 (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/74f824eee161908f8ed2e229d7825a4248e0a1ea...cb5dce05e359b7c6203697f721fb48d64ab90c9a)

### Integrated behavior

- [cb5dce05](https://github.com/pingdotgg/t3code/commit/cb5dce05e359b7c6203697f721fb48d64ab90c9a) — Exact fixed Git authentication, host and remote-access failure guidance, with regression tests. No raw credentials, remote path or authority change.

### Excluded behavior

- [2912cd61](https://github.com/pingdotgg/t3code/commit/2912cd61bc3ae6099bd2abd1f95befe8cb9bff59) — HOLD batched provider persistence, Index193 migration, viewer-aware writes and background subscriptions; require exact durable order, shutdown/recovery, current ownership, no lost terminal or tool events.
- [afd9248c](https://github.com/pingdotgg/t3code/commit/afd9248c1f6ea83410915aaedc3c9bb406574aac) — HOLD delta server update distribution and checksum/pinned CLI changes; preserve fork release policy, verify exact artifact identity, signed/checksum and rollback and platform compatibility.
- [7b2cb0d5](https://github.com/pingdotgg/t3code/commit/7b2cb0d5180f1561d199142cdef55ce383b77f72) — HOLD showing cached desktop threads before authenticated local server connection; require exact current environment/authorization and no stale private projection or pasted secret handling before authenticated connection.

Four upstream commits accounted for: one integrated and three held.

## Range 94: cb5dce05…4701b070 (20 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/cb5dce05e359b7c6203697f721fb48d64ab90c9a...4701b0707c6d95d8abbf4a2843b900a794b43688)

### Integrated behavior

- [5e4a98f8](https://github.com/pingdotgg/t3code/commit/5e4a98f8c528baccdd69e3d16de618520d1ab163) — Exact Settings search opens existing environment-defaults Cleanup model row in All environments, no cleanup behavior changes.
- [ff7780aa](https://github.com/pingdotgg/t3code/commit/ff7780aaea255bed3c153ca3cb480fec4aa0af17) — Exact SSH discovered port hint and comparison: preserve unknown conservative behavior and explicitly selectable alternative ports; no SSH command or authority change.
- [c0f9c933](https://github.com/pingdotgg/t3code/commit/c0f9c933520e05190ea4c6aa224010f643fec7e3) — Exact web Find in Thread attachment link exclusion for matching reply highlight, existing citation and file handling retained.
- [9259d580](https://github.com/pingdotgg/t3code/commit/9259d580b7e3c84bc57122340b0d5e00f751eae9) — Exact full-width punctuation mention parser and continuation regression tests; preserve existing composer ordering and explicit user invocation.
- [06b17a4c](https://github.com/pingdotgg/t3code/commit/06b17a4c112c82286175e35d7345322b3a40d12c) — Exact shared terminal CSI 01K erase-left handling keeps output right of cursor, regression test.
- [cc7753f2](https://github.com/pingdotgg/t3code/commit/cc7753f29d874d550d38286e762eef7df3f9255b) — Exact VS Code theme import collection separation; retain collection on rename and pair only within same collection, regression.
- [fabf1dfd](https://github.com/pingdotgg/t3code/commit/fabf1dfd4f1539f337f75114520e7d759358ee96) — Exact thread search dotted-I normalization and source offset tests.
- [63ffde08](https://github.com/pingdotgg/t3code/commit/63ffde085f56eb6a273631d098f5811c44b56b4d) — Exact independent terminal dimension clamp (1000 columns, 500 rows) with shared contract constants, workspace dependency and matching lock importer, surface regression.
- [44016dd6](https://github.com/pingdotgg/t3code/commit/44016dd652d1b0ad8a488eadb023060f48a6777c) — Exact grep result summary discrimination for filenames beginning with a match count, regression.
- [746a570d](https://github.com/pingdotgg/t3code/commit/746a570d8135bd8c8f8fbee570f6a6eda6e9b712) — Exact web Settings MCP warning row sizing aligned to other rows.
- [4701b070](https://github.com/pingdotgg/t3code/commit/4701b0707c6d95d8abbf4a2843b900a794b43688) — Exact window title accessibility wording when an agent waits for user input.

### Excluded behavior

- [2c04584d](https://github.com/pingdotgg/t3code/commit/2c04584dba1ae368193abc440a426837985b1895) — HOLD. Machine rename menu/dialog selection conflicts with fork scope controls; need current machine key identity, switch and rename regression.
- [a07e8086](https://github.com/pingdotgg/t3code/commit/a07e808629e856b5b0eff880ceb166cdc75ee43f) — HOLD. Real Git temporary-index optimization sets optional locks/autoRefreshIndex, may write nested repo or submodule; require actual no-write, stale map and concurrent index test.
- [07091b4a](https://github.com/pingdotgg/t3code/commit/07091b4a24ebd6f077f87f1d6699a11adf5fa434) — HOLD. Same-byte real index replacement without reread changes CAS/lock/racy timestamps in divergent fork; require actual index ownership and concurrency proof.
- [e66eb0e6](https://github.com/pingdotgg/t3code/commit/e66eb0e66a9de45da1e2190a1d0898e483ec7250) — HOLD. Nitro file link cache conflicts with fork machine-labelled and citation link handling; require scoped path/host and current source invalidation.
- [ab9736fd](https://github.com/pingdotgg/t3code/commit/ab9736fd19287b4d3714ed795cf580cae686eabb) — HOLD. Cursor emphasized skill invocation changes prompt origin and explicit-only extraction with divergent adapter/skills patches, require disable/handoff provenance and token semantics.
- [f6e11f4e](https://github.com/pingdotgg/t3code/commit/f6e11f4e1944bbd649bf9c0bf2ed8f3fe0a55f6f) — HOLD. OpenCode background reply settlement depends on held run/prompt delivery generation; preserve exact ownership and reconnect lifecycle.
- [eca8061b](https://github.com/pingdotgg/t3code/commit/eca8061b96a62577f242ccb4f5f3bccc60515d74) — HOLD. Hosted startup connection scheduling and telemetry changes affect current authentication/cache and fork policy; require scope and no unauthorized early connection or telemetry.
- [93d081a4](https://github.com/pingdotgg/t3code/commit/93d081a46f414a6692c6c5ec5ec0d61d3bb13881) — HOLD. PR update work queue no longer blocks messages changes wake/settlement ordering; preserve exact run generation, current ownership, no duplicate continuation.
- [230e0969](https://github.com/pingdotgg/t3code/commit/230e0969e20c54f820c35c2c14fbb8067d367b40) — HOLD. ACP waiting-consent and subagent model projection changes interact with held provider selection/consent lifecycle; require exact child model/account and current interaction ownership.

Twenty upstream commits accounted for: eleven integrated, nine held.

## Range 95: 4701b070…dddfe845 (19 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/4701b0707c6d95d8abbf4a2843b900a794b43688...dddfe845495558534fb5cfe248d7d7b4a1869193)

### Integrated behavior

- [7c0728b4](https://github.com/pingdotgg/t3code/commit/7c0728b4b90aaae98bcf5057e148bb91b47d0420) — Exact webhook delivery history truncated marker at bounded code-unit limit with surrogate-safe truncation and test, log-only.
- [ba21ae1d](https://github.com/pingdotgg/t3code/commit/ba21ae1db1e236f913c370b8cb53496a083e8fdc) — Exact compact composer Run on shortcut machine-menu availability tag, no new command or machine selection.
- [ebbd9e74](https://github.com/pingdotgg/t3code/commit/ebbd9e74e607f7d5244286949e37afeffe13f2c0) — Adapt existing scalar issue-body editing state to revealCount, preserve fork issue edit ownership; browser collapsed-description editing regression.
- [7c850d1a](https://github.com/pingdotgg/t3code/commit/7c850d1a0ba9e65d6429dcc81e9188bd067d1457) — Exact Git PR discovery branch/remote URL config read consolidation with repointing and cold-read test; preserves actual fetch-url semantics and current scope.
- [e5c82574](https://github.com/pingdotgg/t3code/commit/e5c825742a1d693e092165ffd6a881ca8d43a49e) — Adapt exact no-overwrite-ignore checkout command and error argument context to existing fork fixed failure guidance. Git branch switch protects ignored local file from loss; regression.
- [dddfe845](https://github.com/pingdotgg/t3code/commit/dddfe845495558534fb5cfe248d7d7b4a1869193) — Exact literal ampersand heading stream block reuse, preserve entities and existing cross-block fallback; add heading and stream parity fixtures.

### Excluded behavior

- [8088d543](https://github.com/pingdotgg/t3code/commit/8088d543c0531644c2ce5cc0e6fa0b87416c6f0c) — HOLD. Projection query optimization relies on absent remoteResult index and filter; preserve held subagent visibility and no Captains dependency.
- [b77913f7](https://github.com/pingdotgg/t3code/commit/b77913f7ac57e857102851b44bc4b0125926cbf5) — HOLD. CLIProxyAPI8 changes mutation/reset API and quota behavior; paused quota reset work, require separate read-only compatibility and authorization proof.
- [03895970](https://github.com/pingdotgg/t3code/commit/03895970524b70e5c4ebb07dbcf57450e59ead74) — HOLD. Desktop catalog atomicWrite can follow symlink target rather than prior rename and treats decode error as absence; require exact file ownership, durability and failure distinction.
- [79368f29](https://github.com/pingdotgg/t3code/commit/79368f29f0dc3a7c3f23e1965344b741c35c45e0) — HOLD. Usage accessibility label adds raw source URL, potential credential exposure and different fork native usage row; require redacted metadata and matrix parity.
- [bd4c055a](https://github.com/pingdotgg/t3code/commit/bd4c055aa57599507c1359827461eb3ef04368d7) — HOLD. Find in Thread SQL prefilter needs fork body, citation, file-link and offset parity including hidden items; preserve existing full query.
- [c9f3213c](https://github.com/pingdotgg/t3code/commit/c9f3213ce9bf2ef5622353813e795679d4533cd3) — HOLD. Daily usage aggregation/cache changes multi-account/provider/machine cost and dedupe; require full stale/truncate/complete fixture and exact limits.
- [b6c05ada](https://github.com/pingdotgg/t3code/commit/b6c05adad7fa2c6f22b27b7429f1022926d04cfc) — HOLD. Project tooltips click-through uses divergent fork mouse, wheel and selection lifecycle, browser fixture context differs; require opt-in pointer geometry, selectable tooltip preservation and row click regression before coherent port.
- [78739766](https://github.com/pingdotgg/t3code/commit/7873976617295026447d42cc5227cbe91a688905) — HOLD. Checklist paste relies on held composer listPaste.ts helper absent in fork.
- [8592cc8d](https://github.com/pingdotgg/t3code/commit/8592cc8d3a4d4a13d8e7b0c7a83a1e32ae2aa43a) — HOLD. Handoff retry changes destination selection and current moved-generation authorization; require exact machine identity and stale target handling.
- [674ec3a9](https://github.com/pingdotgg/t3code/commit/674ec3a9c5367c8f26c2dee29cfbb310d5c3ccae) — HOLD. PR cancellations full notification summary depends on absent currentFailures contract; preserve blocking failure outcome and wake behavior, distinguish pure cancellation and mixed failures in dedicated tested path.
- [b2684207](https://github.com/pingdotgg/t3code/commit/b2684207678c51b19b4ff61805a99ffd8520a620) — HOLD. Optimistic model favorites/default setting rewrite diverges fork provider/order controls; require scope write queue and rollback proof.
- [55066b36](https://github.com/pingdotgg/t3code/commit/55066b36d9334b594733c627781eeb25c1d3d8d9) — HOLD. Group snooze individual wake clocks depend on current group membership and machine ownership; require exact fork manual-group and cross-client parity, no autonomous wake changes.
- [c981e9cd](https://github.com/pingdotgg/t3code/commit/c981e9cdfbea52a9abe9647219b6dcc5d1d59a18) — HOLD. Right-panel terminal focus reparenting conflicts fork openScope/pop-out/IME safeguards; require scoped document/current owner and browser focus tests.

Nineteen upstream commits accounted for: six integrated, thirteen held.

## Range 96: dddfe845…bed079bb (23 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/dddfe845495558534fb5cfe248d7d7b4a1869193...bed079bb80995911435c243eee4b450fc74e799a)

### Integrated behavior

- [ab982c81](https://github.com/pingdotgg/t3code/commit/ab982c81668bc0baea01bbb2f01eb638016cff6e) — Exact icon search arrow aliases by lucide names and regression.
- [70f738f6](https://github.com/pingdotgg/t3code/commit/70f738f6faaecdb6c99dad3bed944f08fbf0e8d0) — Exact web narrow settings search tab focus keeps focused control visible.
- [3730b85e](https://github.com/pingdotgg/t3code/commit/3730b85e12ffb1492634789b1038fb058298602e) — Exact sidebar chip row-padding drop geometry and ordering parity, shared tests.
- [31a36087](https://github.com/pingdotgg/t3code/commit/31a36087a88a6e26b2f392d6f924f6263483b241) — Exact web machine-load last sample retention prevents focus-return flash, no new polling.
- [a7727f25](https://github.com/pingdotgg/t3code/commit/a7727f25d72bbfd8ec02d6062b21416e981fa4c9) — Exact Android download MIME handling for Office attachments, existing shared media metadata and tests.
- [4ea92bc9](https://github.com/pingdotgg/t3code/commit/4ea92bc9f41a937cdcd58d9e81e9f70bb0386720) — Exact unreadable server settings fail-safe disables default destructive storage/worktree cleanup while retaining conservative local-file handling, regression.
- [c0cacf85](https://github.com/pingdotgg/t3code/commit/c0cacf856c332c893cad3de0fe52eac8190b409e) — Partial exact mobile Nitro Home search and RN search match helper include environment name for older threads; retain web Sidebar fork machine scope (web hunk held).
- [51e6c066](https://github.com/pingdotgg/t3code/commit/51e6c0665de52a3265fdfe7d4fccb6e0e4a62e83) — Exact existing preview-open response describes explicit reopen visibility correctly, preserve viewer pause/owner matching; regression.
- [30ca2b4f](https://github.com/pingdotgg/t3code/commit/30ca2b4f39aa095b982413f5aafb944a978bf99b) — Exact --no-remove apt repair fallback, adapt regression on existing fork fake Linux updater harness verifying arguments, no real apt invocation, fail without relaunch or quit.
- [97c5444b](https://github.com/pingdotgg/t3code/commit/97c5444befeacfd2c60fcde15aa7f7b8c805d538) — Exact GitLab MR checkout local option parsing and regression, repository override remains rejected.
- [1d546286](https://github.com/pingdotgg/t3code/commit/1d5462865ddf91870ab753d1049cf293cbaad1a3) — Exact shared addedTrackedFolders helper and mobile use, adapt web import and disabled limit check to count only added, not discovered repositories; no access/creation change.
- [fce87747](https://github.com/pingdotgg/t3code/commit/fce877478bc2ad6aa9c990766f8c8a96e3ba8cf9) — Exact scheduled task edit presentation retains only updated boolean when prompt truncated, existing wire and tool presentation tests, no task/run behavior change.

### Excluded behavior

- [bf8890c7](https://github.com/pingdotgg/t3code/commit/bf8890c785fe75336315fd16877a5e1bcaa471bd) — HOLD. Destructive detached unreachable worktree cleanup requires exact ownership, unpushed/ignored/local content and safe retention proof; do not broaden cleanup.
- [9f27b343](https://github.com/pingdotgg/t3code/commit/9f27b34304245f0cdefb5c2b03124ca15998e2ef) — HOLD. Nitro swipe animator captures row translation after row may leave/recycle or start subsequent gesture, animator not retained/canceled; require scroll-away/reuse/native tests.
- [b1a98b3a](https://github.com/pingdotgg/t3code/commit/b1a98b3ae6e314dac3e1cc39c2e17a377cb55c77) — HOLD. PR watch unknown-at-start notification can auto wake across held projection/ownership lifecycle; require exact watch generation and no duplicate wake.
- [f4461856](https://github.com/pingdotgg/t3code/commit/f44618560865c7f1f3ea38c55e7fd458cae26fd9) — HOLD. Linked tab title update avoids render write but removes prior zero-idle-TTL wrapper and changes direct subscription; require scoped title, hidden/close unsubscribe and peer lifecycle tests.
- [5fca181c](https://github.com/pingdotgg/t3code/commit/5fca181cb5dcdf91c3255b582052d7a8c233602f) — HOLD. Badge styling relies on previously held shared identity/branding changes; preserve fork custom badges and meaningful contrast until coherent parity.
- [e2793156](https://github.com/pingdotgg/t3code/commit/e27931564f0c7652f70e02be4677a5df5ef44bf7) — HOLD. Remote lineage account tag propagation depends on held scoped account identity/projection, require authenticated visible source and stable account mapping.
- [c0cacf85](https://github.com/pingdotgg/t3code/commit/c0cacf856c332c893cad3de0fe52eac8190b409e) — HOLD. PARTIAL HOLD web Sidebar search refactor; preserve fork machine scope and manual ordering until exact web cross-environment matching parity.
- [29a3e280](https://github.com/pingdotgg/t3code/commit/29a3e280c22eee7f566deff365114189e7baaedc) — HOLD. Tool description title-only constraint is accurate but generated context budget differs; require exact regenerated fork budget before updating docs, no paid evaluation.
- [e970abc2](https://github.com/pingdotgg/t3code/commit/e970abc24edf757011351fc53383f8fd41706ac3) — HOLD. Nested worktree branches/list status uses divergent worktree metadata and ref cleanup; require exact current owned checkout and no destructive behavior.
- [9768f0b6](https://github.com/pingdotgg/t3code/commit/9768f0b64472bcfd5483b94ee3ab0d75c668cb61) — HOLD. Usage scan cache replacement detection depends on absent prior index and identity model; require actual same-size/mtime replacement and multi-account attribution correctness.
- [c6ee1cb8](https://github.com/pingdotgg/t3code/commit/c6ee1cb8f30aa791bc7f00e9288107f4c76ed6e5) — HOLD. MCP OAuth adds offline_access and longer credential lifecycle; require explicit provider token scope, rotation/revocation and existing consent policy before enabling.
- [bed079bb](https://github.com/pingdotgg/t3code/commit/bed079bb80995911435c243eee4b450fc74e799a) — HOLD. Captains next-prompt suggestions depend on fully held role, ownership and lifecycle changes.

Twenty-three upstream commits accounted for: eleven integrated, one partial and eleven fully held.

## Range 97: bed079bb…905cba1c (6 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/bed079bb80995911435c243eee4b450fc74e799a...905cba1cb60478152b3873bfba816f32d6cbaa55)

### Integrated behavior

- [ce1ab400](https://github.com/pingdotgg/t3code/commit/ce1ab400a0e8bfddb01a1d23ec1147702c5bce39) — Exact composer punctuation before non-image context links, retain image syntax and escaped/code spans, regression across desktop, mobile and persisted drafts.
- [1472f8c3](https://github.com/pingdotgg/t3code/commit/1472f8c3219f58f4391151e0990b7403d22270bd) — Exact scoped thread metadata rename receipt rejects reused clientRequestId for a different title, preserves ordinary retry after later rename and existing projection behavior.

### Excluded behavior

- [8a03687b](https://github.com/pingdotgg/t3code/commit/8a03687bb73234661d0481d780bdfe0465cdb897) — HOLD. Nitro keyboard menu geometry can clip at negative available height and lacks proven fallback; require native keyboard open/close and screen-inset tests.
- [fd1333d0](https://github.com/pingdotgg/t3code/commit/fd1333d0052bcc60a2a95971b73d64f755bd606f) — HOLD. Private GitCafe image requests change credential/header and redirect handling; require verified same-account repository authorization and redirect isolation.
- [4f4fc455](https://github.com/pingdotgg/t3code/commit/4f4fc455081c41cec1f06a841da9214f2ab84937) — HOLD. Mobile global scheduler pacing changes connection lifecycle and launch ordering; require actual reconnect, cancellation and ownership tests.
- [905cba1c](https://github.com/pingdotgg/t3code/commit/905cba1cb60478152b3873bfba816f32d6cbaa55) — HOLD. Native list recycling and menu ownership changes require actual menu anchor/recycling/scroll tests; do not widen list lifecycle without proof.

Six upstream commits accounted for: two integrated, four held.

## Range 98: 905cba1c…07258c35 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/905cba1cb60478152b3873bfba816f32d6cbaa55...07258c35caa0e28be29673b3aec44e550012ab62)

### Excluded behavior

- [07258c35](https://github.com/pingdotgg/t3code/commit/07258c35caa0e28be29673b3aec44e550012ab62) — HOLD. Provider progress batching changes event order, persistence, lifecycle and migrations; require exact fork event projection, recovery and cancellation parity before integrating. All product paths remain unchanged.

One upstream commit accounted for: held.

## Range 99: 07258c35…e2818560 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/07258c35caa0e28be29673b3aec44e550012ab62...e28185609176644ddfd02e4bed8fed1600b45eca)

### Excluded behavior

- [e2818560](https://github.com/pingdotgg/t3code/commit/e28185609176644ddfd02e4bed8fed1600b45eca) — HOLD. PDF stale grant refresh requires current authorization and actual revision test coverage of fork PDF comments, save visibility and read position, plus RN pending-grant lifecycle; no partial port until verified.

One upstream commit accounted for: held.

## Range 100: e2818560…d623a105 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/e28185609176644ddfd02e4bed8fed1600b45eca...d623a105fe6842e8d2c3e23552ed9f1e0994c6f1)

### Excluded behavior

- [d623a105](https://github.com/pingdotgg/t3code/commit/d623a105fe6842e8d2c3e23552ed9f1e0994c6f1) — HOLD. Captains can settle while working, bypassing ordinary blocking/queued/background work rules and altering session cleanup/restart, so preserve existing fork settle behavior and held Captains policy.

One upstream commit accounted for: held.

## Range 101: d623a105…b66a4daf (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/d623a105fe6842e8d2c3e23552ed9f1e0994c6f1...b66a4daf5084af722cc2f63a0e6d25d8d0f07ec4)

### Integrated behavior

- [b66a4daf](https://github.com/pingdotgg/t3code/commit/b66a4daf5084af722cc2f63a0e6d25d8d0f07ec4) — Exact RTF preview DOS encoding tables, CP864 percent exception and regression; preserve existing RTF parser and text-only preview. All 896 added high-half values independently verified.

### Excluded behavior

- [feeb3535](https://github.com/pingdotgg/t3code/commit/feeb3535488df6d950c161566bdf3498e9e6ec3f) — HOLD. Shared SQLite read-only admission and replay changes conflict with fork transaction/savepoint ownership, shared claims and worker lifetime. Require actual Node26 WAL, cancellation, worker failure, write rejection, nested savepoints and no shared transaction/replay leakage.

Two upstream commits accounted for: one integrated, one held.

## Range 102: b66a4daf…214032fb (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/b66a4daf5084af722cc2f63a0e6d25d8d0f07ec4...214032fbd925aeed4ae2653ec98ee390e23a12c2)

### Excluded behavior

- [214032fb](https://github.com/pingdotgg/t3code/commit/214032fbd925aeed4ae2653ec98ee390e23a12c2) — HOLD. Icon-font preview depends on already excluded font redesign; 40-icon limit bounds successes rather than attempted glyph outline parsing. Require isolated bounded decoding, finite glyph lookup/count/byte limits and cancellation with icon/color/ordinary/invalid-font fixtures. Preserve sandbox/CSP and no host font registration.

One upstream commit accounted for: held.

## Range 103: 214032fb…d3597c79 (4 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/214032fbd925aeed4ae2653ec98ee390e23a12c2...d3597c798924e38662bb64bc701dbe1b8a8ac035)

### Integrated behavior

- [291c910b](https://github.com/pingdotgg/t3code/commit/291c910b8f67f070e8a617c2662bf6e1107a740a) — Exact mobile RN and Nitro scheduled-task dirty signature ignores a retained Once timestamp only when not in Once mode; regressions ensure actual one-time dates, mode, title and prompt edits remain dirty. No change to scheduling or saves.

### Excluded behavior

- [3a2b4d54](https://github.com/pingdotgg/t3code/commit/3a2b4d542573cf4f480b061e14957603dc76bd5d) — HOLD. Non-Latin undo fix depends on previously held hidden input shortcut classifier; preserve fork browser input routing until actual IME, shortcut and hidden-input tests.
- [9ddec70a](https://github.com/pingdotgg/t3code/commit/9ddec70a115febe6c57d8c4b9d534f23257096c5) — HOLD. Emoji paste depends on previously held environment identity and rename UI; preserve fork permission/identity behavior until coherent rename and grapheme limits tested.
- [d3597c79](https://github.com/pingdotgg/t3code/commit/d3597c798924e38662bb64bc701dbe1b8a8ac035) — HOLD. T3 Connect offline list depends on absent cloud environment presentation and divergent account/lifecycle paths; preserve existing fork account ownership and connection state until coherent offline/empty/reconnect proof.

Four upstream commits accounted for: one integrated, three held.

## Range 104: d3597c79…9491c686 (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/d3597c798924e38662bb64bc701dbe1b8a8ac035...9491c6860d0546a335398288f393ad598cebf3ce)

### Integrated behavior

- [9491c686](https://github.com/pingdotgg/t3code/commit/9491c6860d0546a335398288f393ad598cebf3ce) — Exact RN/Nitro diff-block comment range guard matches current row line-array identity, not same file path; parsed type-change regression verifies two blocks have distinct identities and correct lines while same-block selection retains shared lines. Existing diff scope and fork quote/access behavior retained.

### Excluded behavior

- [b8ead2ae](https://github.com/pingdotgg/t3code/commit/b8ead2aeed5b1541f6b60dae8403b8d35bdf0eda) — HOLD. T3 Connect listed-name refresh depends on previously held connected-endpoint optimization and divergent signed-status lifecycle. Preserve fork full refresh and validation; require moving-host URL, stale signed old endpoint, account switch/revoke and current guard proof before integration.

Two upstream commits accounted for: one integrated, one held.

## Range 105: 9491c686…310bebbe (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/9491c6860d0546a335398288f393ad598cebf3ce...310bebbef2596457db41ec7a2b4632ed66c0ae45)

### Excluded behavior

- [310bebbe](https://github.com/pingdotgg/t3code/commit/310bebbef2596457db41ec7a2b4632ed66c0ae45) — HOLD. UIKit search placeholder suppression assumes transition-coordinator completion while ignoring the registration result; a rejected registration can leave search missing until another update, across rail-compose tabs. Require native iOS pairing deep-link push/pop, accepted/rejected/cancelled transition, compact/Duo/iPad and search/filter/keyboard proof before guarded adaptation.

One upstream commit accounted for: held.

## Range 106: 310bebbe…893a90bd (2 upstream commits)

[Upstream range](https://github.com/pingdotgg/t3code/compare/310bebbef2596457db41ec7a2b4632ed66c0ae45...893a90bde897db80c783dc6499019c388530e5b5)

### Integrated behavior

- [acfa5be3](https://github.com/pingdotgg/t3code/commit/acfa5be3ea652b1a9d96b99daaff5bded7f7d8a2) — PARTIAL. Narrow workspace draft selector to exact environment and thread identity via a pure fork helper; keep existing real shell/thread precedence and no new asset grants or fields. Regression covers matching, cross-environment and nonmatching thread IDs, null environment/project and absent draft.
- [893a90bd](https://github.com/pingdotgg/t3code/commit/893a90bde897db80c783dc6499019c388530e5b5) — Exact Nitro composer size heuristic and regression for first native measure before dictated/pasted text event. Existing empty-draft guard and send/paste ownership unchanged.

### Excluded behavior

- [acfa5be3](https://github.com/pingdotgg/t3code/commit/acfa5be3ea652b1a9d96b99daaff5bded7f7d8a2) — PARTIAL HOLD. Broad draft asset grant and mention-preview rewrite alters absolute/outside paths, no-thread resource selection, image/share URLs, media/workspace authority, path normalization and web PDF/file comments/citations. Preserve existing behavior; require coherent permission, preview/scope/cross-machine regressions before enabling.

Two upstream commits accounted for: one partial and one integrated.

## Range 107: 893a90bd…2a3d91c6 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/893a90bde897db80c783dc6499019c388530e5b5...2a3d91c61c8a473f3cf249dbca00f0f80fa55780)

### Excluded behavior

- [2a3d91c6](https://github.com/pingdotgg/t3code/commit/2a3d91c61c8a473f3cf249dbca00f0f80fa55780) — HOLD. Nitro visit tracking omits fork wake-aware watermark logic for scheduled wakes without updatedAt change, and changes inspector-preview read behavior. Require exact scoped identity, visible focus/AppState lifecycle, active/covered inspector semantics, return/reconnect/mark-unread/scheduled wake and grouped inbox ordering tests; preserve existing fork unread and navigation behavior.

One upstream commit accounted for: held.

## Range 108: 2a3d91c6…b8e36dc6 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/2a3d91c61c8a473f3cf249dbca00f0f80fa55780...b8e36dc6743c934d67e9e9c91bafbc2c519386af)

### Excluded behavior

- [b8e36dc6](https://github.com/pingdotgg/t3code/commit/b8e36dc6743c934d67e9e9c91bafbc2c519386af) — HOLD. Android table-image hit-testing does not integrate with the fork citation-enabled table selection gesture path. Preserve long-press/drag multi-cell handles, cite/copy/select-all, scrolling, callback rebind and authorized media route. Require native short unmoved tap, half-border/RTL/scroll, recycled rebind, cancellation/multitouch, ordinary links, long-press selection, permission-blocked remote image and actual image menu proof before cohesive port.

One upstream commit accounted for: held.

## Range 109: b8e36dc6…09b5bcc5 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/b8e36dc6743c934d67e9e9c91bafbc2c519386af...09b5bcc5a8682b4fa502d23da9fd80091a48aacd)

### Excluded behavior

- [09b5bcc5](https://github.com/pingdotgg/t3code/commit/09b5bcc5a8682b4fa502d23da9fd80091a48aacd) — HOLD. Global command-projection execution-node omission and synthetic empty nodes change consumers involved in fork stale-question/PR cancellation, quota error class, runless root activity, cache and ownership. Retain fork cancellation timestamps and node-aware pending-event replay; require actual Node26 SQL read counts, queue ordering/retry, root restart, stale question/PR, quota/manual resume, cache/idle and held provider ownership/runless subagent regressions.

One upstream commit accounted for: held.

## Range 110: 09b5bcc5…47e3ef85 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/09b5bcc5a8682b4fa502d23da9fd80091a48aacd...47e3ef85940f2256ab66932f216809082f346f91)

### Integrated behavior

- [47e3ef85](https://github.com/pingdotgg/t3code/commit/47e3ef85940f2256ab66932f216809082f346f91) — Web side-chat completion no longer moves the cursor in a replacement draft. Reset only when clearing the unchanged ordinary command, retaining the stronger fork pending-answer and route-thread guards. Real browser test holds the fork, edits original draft and caret, then verifies insertion and unchanged-command clearing. Existing side-chat attachment and pop-out coverage retained.

One upstream commit accounted for: integrated.

## Range 111: 47e3ef85…2c1eabf5 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/47e3ef85940f2256ab66932f216809082f346f91...2c1eabf5a51991967d5935649af63e99979230b6)

### Integrated behavior

- [2c1eabf5](https://github.com/pingdotgg/t3code/commit/2c1eabf5a51991967d5935649af63e99979230b6) — Exact local Git remote name whitespace and unquoted config value parsing fixes. Preserve scheme/SCP/helper credential stripping, existing whitespace-only remote filter and structural Git whitespace rules. Regressions distinguish local edge-whitespace names and verify literal vertical tab/form feed plus quoted path edges. No change to repository permissions or remote dispatch.

One upstream commit accounted for: integrated.

## Range 112: 2c1eabf5…4f37bc22 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/2c1eabf5a51991967d5935649af63e99979230b6...4f37bc22a16b0f5508194df051643f5c9384d6f1)

### Integrated behavior

- [4f37bc22](https://github.com/pingdotgg/t3code/commit/4f37bc22a16b0f5508194df051643f5c9384d6f1) — PARTIAL. The native Check for Updates menu shows the error (or existing localized fallback) when the specific Restart call returns failed=true. Refused/stale and accepted nonfailed results keep prior behavior. Updater backend, markers, quit safety, release policy and version-null route unchanged.

### Excluded behavior

- [4f37bc22](https://github.com/pingdotgg/t3code/commit/4f37bc22a16b0f5508194df051643f5c9384d6f1) — PARTIAL HOLD. Asynchronous update state subscription is not attempt-scoped; fork retains failed downloads for retry, and stale error emissions could be mistaken for the new install. Require generation/version-scoped recognition, old failure/retry, returned/emitted error deduplication and cancellation/quit lifecycle proof before adding the wait.

One upstream commit accounted for: partial.

## Range 113: 4f37bc22…911a281a (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/4f37bc22a16b0f5508194df051643f5c9384d6f1...911a281ab4fcdddf57e157810f6456c99d346e07)

### Excluded behavior

- [911a281a](https://github.com/pingdotgg/t3code/commit/911a281ab4fcdddf57e157810f6456c99d346e07) — HOLD. Counting new Git LFS data is useful, but the upstream capture-preparation path publishes LFS and saves a reusable index before the actual turn boundary. Retain the fork optional budget and first-checkpoint exemption, preparation publishes Git objects only, final LFS publication must recheck storage after a potential concurrent prune. Require actual Git/LFS tests for duplicate versus changed OIDs, first capture exemption, custom storage, rejection without ref/index/storage writes and preparation/actual capture lifecycle before a coherent adaptation.

One upstream commit accounted for: held.

## Range 114: 911a281a…7e8b636c (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/911a281ab4fcdddf57e157810f6456c99d346e07...7e8b636ce4479630b28d6f491f99f82ded7c64e3)

### Excluded behavior

- [7e8b636c](https://github.com/pingdotgg/t3code/commit/7e8b636ce4479630b28d6f491f99f82ded7c64e3) — HOLD. Actual nine-file change introduces negotiated multipart PTY snapshots, not the other performance changes in its title. All protocol parts must coexist. Client accumulates snapshotParts without a byte cap before the final snapshot; parts are not tied to session generation/sequence and may survive intervening events. Require bounded incomplete/malformed snapshots, same-attempt generation/closed/reset boundaries, reconnect, mixed-version server/client compatibility, UTF-8/ordering, authorization and fork traffic accounting of each part. No background-sync or projection code was changed by the upstream commit.

One upstream commit accounted for: held.

## Range 115: 7e8b636c…1c5b4d83 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/7e8b636ce4479630b28d6f491f99f82ded7c64e3...1c5b4d839d829bd77399ddd55eba534b0b1fdae3)

### Excluded behavior

- [1c5b4d83](https://github.com/pingdotgg/t3code/commit/1c5b4d839d829bd77399ddd55eba534b0b1fdae3) — HOLD. Captain-only exemption permits a settled captain to hear delegated results after quota expiry; the fork does not import Captains and separately retains request/run/provider/reset-specific recovery and settled-thread protections. Keep the existing ordinary delegated follow-up policy and quota autoresume unchanged. Do not create the absent Captain story as an isolated test.

One upstream commit accounted for: held.

## Range 116: 1c5b4d83…23156f6b (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/1c5b4d839d829bd77399ddd55eba534b0b1fdae3...23156f6ba5ba6fbd5f6ac797c2733e9100fe37a6)

### Integrated behavior

- [23156f6b](https://github.com/pingdotgg/t3code/commit/23156f6ba5ba6fbd5f6ac797c2733e9100fe37a6) — Exact bundled resource-monitor resolver fix for desktop app.asar/server.asar. Fork build packager already includes resource-monitor as an extra resource beside archives on every platform. Existing overrides, architecture/libc gates and executable/directory validation stay intact. Resolver regressions cover Linux, macOS, Windows and explicit override precedence. Native package verification remains a hosted gate; no release or telemetry-policy change.

One upstream commit accounted for: integrated.

## Range 117: 23156f6b…7b000829 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/23156f6ba5ba6fbd5f6ac797c2733e9100fe37a6...7b00082964fa6042dba1f72f523e8c613cff9f9c)

### Excluded behavior

- [7b000829](https://github.com/pingdotgg/t3code/commit/7b00082964fa6042dba1f72f523e8c613cff9f9c) — HOLD. Isolating shared Codex crash errors is desirable, but the upstream suppression of session lastError for multi-provider-thread sessions may erase the fork's only visible runless native subagent failure (root failure projection returns null without a run). Preserve current account/instance and generation binding. Require actual runless-root crash visibility, ordinary active crash/other completed and usage-limited siblings, startup/idle error, and existing scheduled quota-recovery tests; do not broaden quota autoresume.

One upstream commit accounted for: held.

## Range 118: 7b000829…14b95841 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/7b00082964fa6042dba1f72f523e8c613cff9f9c...14b95841f3fe5fcfde9199893c4b3684e05902d3)

### Integrated behavior

- [14b95841](https://github.com/pingdotgg/t3code/commit/14b95841f3fe5fcfde9199893c4b3684e05902d3) — Exact one-line Nitro issue split-inspector fix uses the same LinkedThreadsRow capability gate as normal list, requiring the matching environment and issueLinkedThreads=true. Unsupported or absent capability no longer mounts the linked-thread query; supported query identity/host/tracker/scope/key and navigation are unchanged. Existing fork mobile features remain intact.

One upstream commit accounted for: integrated.

## Range 119: 14b95841…3b5d0dd0 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/14b95841f3fe5fcfde9199893c4b3684e05902d3...3b5d0dd039feaac1fa5e87eceac0e4631effa0a1)

### Integrated behavior

- [3b5d0dd0](https://github.com/pingdotgg/t3code/commit/3b5d0dd039feaac1fa5e87eceac0e4631effa0a1) — Exact one-line visual fix: collapse button uses actually visible filtered conversations, not prior expanded count. Keep expansion state, filtering, chronological ordering, older-page and verdict counts, unsaved drafts, permissions and dismissal behavior. Browser regression expands mixed bot/human conversations, filters to ten, then restores and collapses.

One upstream commit accounted for: integrated.

## Range 120: 3b5d0dd0…10b52426 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/3b5d0dd039feaac1fa5e87eceac0e4631effa0a1...10b524266de8ef9d48c0206daab7696f05ab4ed3)

### Integrated behavior

- [10b52426](https://github.com/pingdotgg/t3code/commit/10b524266de8ef9d48c0206daab7696f05ab4ed3) — Adapt ACP hidden text-generation refusal classifier and initial-title retry suppression, preserving the fork's model-selection imports and hidden-session behavior. User-visible refusal details are fixed strings, never raw provider text. Generic retryable transport/quota-check errors remain retryable. Shared quota constant extraction preserves ordinary adapter error class, reset handling, account and provider identity; no quota snooze/autoresume or ordinary turn policy changes.

One upstream commit accounted for: integrated.

## Range 121: 10b52426…5f14d993 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/10b524266de8ef9d48c0206daab7696f05ab4ed3...5f14d99378289d8ece9a79b9a22d530c6e6b3495)

### Excluded behavior

- [5f14d993](https://github.com/pingdotgg/t3code/commit/5f14d99378289d8ece9a79b9a22d530c6e6b3495) — HOLD. New feedback insertion deletes records at least 90 days old except pending user-requested cards, including unsent local-only reports and historical per-run quota records. Fork telemetry stays off and existing local archives remain; do not silently change retention or erase the per-run report count for continuing/resumable runs. Require an explicit retention decision, durable quota counter or active-run exclusion, multi-environment, denied-insert/no-deletion and local-only regression tests. No migration or transmission policy adopted.

One upstream commit accounted for: held.

## Range 122: 5f14d993…51fc4dbf (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/5f14d99378289d8ece9a79b9a22d530c6e6b3495...51fc4dbf8399e214786a56aa3086cc009506ca35)

### Integrated behavior

- [51fc4dbf](https://github.com/pingdotgg/t3code/commit/51fc4dbf8399e214786a56aa3086cc009506ca35) — Exact Nitro issue-row redraw fix compares the rendered author login/avatar and ordered label names/colors using a shared helper. PR row comparison retains its existing field and environment/project/repository identity checks. No change to queries, permissions, routing or fork mobile behavior. Regression covers same-count name/color changes, order and author changes.

One upstream commit accounted for: integrated.

## Range 123: 51fc4dbf…4b9174cb (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/51fc4dbf8399e214786a56aa3086cc009506ca35...4b9174cb5add2854acd315a84799a54c1c206486)

### Integrated behavior

- [4b9174cb](https://github.com/pingdotgg/t3code/commit/4b9174cb5add2854acd315a84799a54c1c206486) — Narrow direct loopback descriptor timeout fix keeps ordinary ten-second timeout while directly connected LAN endpoints retain three seconds. Preserve the fork's URL parsing, bounded descriptor cache and expected-environment checks, bearer/DPoP and route identity, and SSH/tailnet behavior. The exact upstream story verifies all four address classes; existing cache and impersonation coverage remains.

One upstream commit accounted for: integrated.

## Range 124: 4b9174cb…3656982b (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/4b9174cb5add2854acd315a84799a54c1c206486...3656982b69851cce1fa5032327e2a26950a2b121)

### Excluded behavior

- [3656982b](https://github.com/pingdotgg/t3code/commit/3656982b69851cce1fa5032327e2a26950a2b121) — HOLD. Shared parent CPU/memory readings are useful but this rewrite also changes the fork's pressure sampling. CPU still includes the server's own quota when agents run in a sibling slice; memory correctly excludes an unshared cap. Require tests of server-only CPU and memory caps, shared ancestor headroom, affinity, changing quotas, counter resets and missing samples, and existing pressure/disk concurrency behavior. Preserve current resource admission and wake policies. A separate display-only memory change may be reviewed without changing pressure sampling.

One upstream commit accounted for: held.

## Range 125: 3656982b…10bb13d5 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/3656982b69851cce1fa5032327e2a26950a2b121...10bb13d54859aa099d4fe7ac57c51eb7eb833053)

### Excluded behavior

- [10bb13d5](https://github.com/pingdotgg/t3code/commit/10bb13d54859aa099d4fe7ac57c51eb7eb833053) — HOLD. The fork uses persisted sequence replay and stronger close-after-run guards. The upstream live filter can treat any interrupt event as Stop even if unrelated to the requested or completed run. Require exact-run completed Stop correlation with replay cursor and retry ordering, natural provider/delegated finish vs Stop, stale or newer runs, explicit unsettle, PR watch, queued/new messages and restart continuation. Preserve ownership, scheduled quota recovery and Captains hold. Do not import the incompatible subscription rewrite or weaken existing tests.

One upstream commit accounted for: held.

## Range 126: 10bb13d5…375e97d8 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/10bb13d54859aa099d4fe7ac57c51eb7eb833053...375e97d85ebd27ead3c525089b814879e002cd0c)

### Integrated behavior

- [375e97d8](https://github.com/pingdotgg/t3code/commit/375e97d85ebd27ead3c525089b814879e002cd0c) — Exact clipboard serialization fix retains local built-in editor file URLs using the existing local-editor allowlist. Bare editor links remain explicit Markdown anchors. Remote, credential-bearing, unknown and custom links are not promoted; code remains literal and existing machine/PDF/citation copy overrides retain priority. No file opening, routing or authorization change.

One upstream commit accounted for: integrated.

## Range 127: 375e97d8…91620d15 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/375e97d85ebd27ead3c525089b814879e002cd0c...91620d155fdeb28dac3db101f83cf31bda4afdb1)

### Integrated behavior

- [91620d15](https://github.com/pingdotgg/t3code/commit/91620d155fdeb28dac3db101f83cf31bda4afdb1) — Integrate localized Persian and Arabic-Indic numeric parsing in both mobile schedule drafts and the shared webhook maximum age parser. Preserve bounds, blank/unchanged settings, deduplication fields and schedule semantics; only normalize localized digits and the Arabic decimal separator in interval minutes. Tests cover both digit sets, invalid fractions and coalesce bounds.

### Excluded behavior

- [91620d15](https://github.com/pingdotgg/t3code/commit/91620d155fdeb28dac3db101f83cf31bda4afdb1) — Hold web number-field beforeinput integration: the prerequisite localizedDigits helper is not present in the fork. Require real-browser evidence for number input insertion, mixed digits, decimal separators, paste, caret and composition, with Chromium/Firefox/Safari fallback; preserve current web editor behavior.

One upstream commit accounted for: partial integration with the two web paths held.

## Range 128: 91620d15…cfd6e7e4 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/91620d155fdeb28dac3db101f83cf31bda4afdb1...cfd6e7e44f532470d779122c127f3ab87dc00aa6)

### Integrated behavior

- [cfd6e7e4](https://github.com/pingdotgg/t3code/commit/cfd6e7e44f532470d779122c127f3ab87dc00aa6) — Reuse the existing Bitbucket provider failure reason mapping across all seven source-control operations. Expose only audited static/status details for recognized tags and fixed messages for secret-provider failure, rate limiting and rejected URLs. Retain operation fallbacks for local/unknown errors. No raw response, host/URL, local path, secret-provider label or credential is newly exposed in visible detail. Existing causes, credential resolution, request, retry and transport behavior stay intact. Tests cover 401/403/429/404/500 for each operation, unresolved secrets without fallback, local body errors and rejected redirects.

### Excluded behavior

- [cfd6e7e4](https://github.com/pingdotgg/t3code/commit/cfd6e7e44f532470d779122c127f3ab87dc00aa6) — Do not forward arbitrary error detail based solely on the absence of a cwd field, or interpolate a configured secret-provider name. The narrower allowlist preserves diagnostic intent without expanding visible private metadata.

One upstream commit accounted for: adapted integration.

## Range 129: cfd6e7e4…edac38c6 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/cfd6e7e44f532470d779122c127f3ab87dc00aa6...edac38c63cba821d553f2d7f7451320adb2b3dbe)

### Excluded behavior

- [edac38c6](https://github.com/pingdotgg/t3code/commit/edac38c63cba821d553f2d7f7451320adb2b3dbe) — HOLD the coherent Wrapped reply-attribution and cache invalidation change. Deducing unknown-device replies from thread and timestamp conflates simultaneous typed prompts and responses across machines; ordering older/newer histories can also suppress known mobile attribution. The fork uses privacy-preserving slash-command classification and different cache/view readiness behavior, with the upstream countsPaths prerequisite held. Require collision-safe event matching or conservative non-inference, both mixed-version orderings, known mobile vs unknown, missing spend/offline cached behavior, threshold of 50 attributed prompts and unchanged agent-minutes metric. Preserve the fork's privacy and current report schema/cache; no new raw prompts or telemetry. All five implementation files stay unchanged.

One upstream commit accounted for: held.

## Range 130: edac38c6…48d7808f (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/edac38c63cba821d553f2d7f7451320adb2b3dbe...48d7808faa80eaf76b7499517f82f44b16711957)

### Integrated behavior

- [48d7808f](https://github.com/pingdotgg/t3code/commit/48d7808faa80eaf76b7499517f82f44b16711957) — Exact worktree base-name matching narrows false local branch/tag suffix matches. Read the full matching refs and configured remote names for slash-containing remote aliases. Existing custom namespace/symbolic resolution, wildcard rejection, Git argv boundaries, hasCommit-first behavior, startFromOrigin, project/path identity, leases and existing branch conflicts remain unchanged. Preserve existing behavior for unconfigured remote refs; a pre-existing ambiguity in the one-segment strip for slash-named remotes is not corrected by this patch. Regression covers local and remote suffix rejection, tag names, slash-named remote success, and existing worktree branch/case checks.

One upstream commit accounted for: integrated.

## Range 131: 48d7808f…8d22b69e (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/48d7808faa80eaf76b7499517f82f44b16711957...8d22b69eff7058fd26a5afddcbd21357c0d6b604)

### Excluded behavior

- [8d22b69e](https://github.com/pingdotgg/t3code/commit/8d22b69eff7058fd26a5afddcbd21357c0d6b604) — HOLD Cursor generated-image lazy pipeline because its prerequisite generated/read image artifact exposure (f5fdde62) remains excluded. The fork lacks generatedImages.ts and the adapter state/callers; importing the optimization would resurrect the held feature. Require authorized same-environment project/absolute image paths, escaping/bounds, no credential or cross-environment exposure, no duplicate embeds, one-shot path accumulation under concurrent child/parent events, interruption/import failure retry and no wrong-reply mutation. Preserve shared generatedImageMarkdown and all provider routing, credentials and quota behavior.

One upstream commit accounted for: held.

## Range 132: 8d22b69e…d3f9fe4c (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/8d22b69eff7058fd26a5afddcbd21357c0d6b604...d3f9fe4c68efa33afc2f113f08ca9f92278aa4b6)

### Excluded behavior

- [d3f9fe4c](https://github.com/pingdotgg/t3code/commit/d3f9fe4c68efa33afc2f113f08ca9f92278aa4b6) — HOLD Nitro active-tab thread shortcuts. The command palette's delayed after-sheet-dismissal action retains the old scoped thread while the proposed helper resolves the current tab at execution time; a tab/route change can push old-thread guest sharing or worktree UI onto the new stack. Keyboard callbacks may likewise retain the old active route. Require exact live environment/thread and originating stack guard, or cancellation if stale, with native compact/split-view, hidden Chats/Settings overflow, active Chats/Issues/PR tabs, permission-denied and Back/duplicate navigation tests, plus tab switches during dismissal and identical thread IDs on different environments. Preserve existing route and action behavior; all three paths unchanged.

One upstream commit accounted for: held.

## Range 133: d3f9fe4c…56e67261 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/d3f9fe4c68efa33afc2f113f08ca9f92278aa4b6...56e67261720c2534189a7ae57d999c769c68bb50)

### Integrated behavior

- [56e67261](https://github.com/pingdotgg/t3code/commit/56e67261720c2534189a7ae57d999c769c68bb50) — Exact atomic save of the pre-existing local health-state marker. Use the existing atomic-write helper, skip duplicate tier saves and preserve previous valid state if interrupted mid-write. Production telemetry remains permanently disabled by ForkTelemetryPolicy; no analytics events, transport, configuration, or data collection added. Test interrupted write and the initial run marker, existing atomic write and telemetry-disabled policy tests retained.

One upstream commit accounted for: integrated local-state hardening only.

## Range 134: 56e67261…b61b81ef (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/56e67261720c2534189a7ae57d999c769c68bb50...b61b81ef46a4ce9f797a3a356ad73f02155df6a9)

### Excluded behavior

- [b61b81ef](https://github.com/pingdotgg/t3code/commit/b61b81ef46a4ce9f797a3a356ad73f02155df6a9) — HOLD Captain thread reacquisition after release and additional work. Captains remain explicitly excluded; four Captain-specific files are absent, other orchestration/contracts/fork/subagent paths lack Captain metadata and requisite state. The apparent last-run helper is coupled to Captain withdrawal notices. Require coherent authorization/replay and cross-machine clock handling, stale claims, release/reacquisition with or without additional completed work, no inherited release metadata, and ownership and privacy tests before separate review. Preserve existing thread ownership, fork/subagent behavior, permissions and quota recovery. All nine affected paths unchanged.

One upstream commit accounted for: held.

## Range 135: b61b81ef…f5ae4530 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/b61b81ef46a4ce9f797a3a356ad73f02155df6a9...f5ae4530634e63bbb92927ddc264d9ccd42a34ec)

### Excluded behavior

- [f5ae4530](https://github.com/pingdotgg/t3code/commit/f5ae4530634e63bbb92927ddc264d9ccd42a34ec) — HOLD anonymous installation-ID retry and resumption of analytics after a failed read. The new path is unreachable under the fork's permanently Off production policy and offers no user benefit. Preserve existing fail-closed identity handling, no retry or acquisition behavior introduced. The permissive upstream test and retry-specific Identify comment are not imported. All three affected source/test paths unchanged; no telemetry enablement or transport change.

One upstream commit accounted for: held.

## Range 136: f5ae4530…aa0cca40 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/f5ae4530634e63bbb92927ddc264d9ccd42a34ec...aa0cca40b6a9b51b04681e86a9c1791f84586853)

### Excluded behavior

- [aa0cca40](https://github.com/pingdotgg/t3code/commit/aa0cca40b6a9b51b04681e86a9c1791f84586853) — HOLD reimport of native sessions previously owned by a removed project. The proposed bypass can reclaim individually deleted threads after project removal, and considers terminal failed/cancelled detach effects complete although a native runtime may remain attached. The test removes a pending outbox row without actual teardown. Require project-deletion provenance, successful detach/no live runtime proof durable across receipt pruning, canonical old/new workspace scope, exact driver/instance/native identity and transactional claim, and real project-removal/import teardown tests covering individually deleted, active/archived, failed/cancelled/restarted teardown, multiple accounts, Pi file paths and concurrent import. Preserve current ownership and privacy gates; both paths unchanged.

One upstream commit accounted for: held.

## Range 137: aa0cca40…832ff239 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/aa0cca40b6a9b51b04681e86a9c1791f84586853...832ff23977a49e7d475bc850a120a4ff364d37bb)

### Excluded behavior

- [832ff239](https://github.com/pingdotgg/t3code/commit/832ff23977a49e7d475bc850a120a4ff364d37bb) — HOLD coherent viewed-range batching across web/mobile/client/server. Concurrent 500-file RPC chunks undermine per-RPC 25-path spacing and can let newer same-path toggles overtake delayed old writes; partial host mutation followed by rollback of an entire client batch obscures successful updates. Require bounded timeout, per-verified-account rate serialization, latest same-path ordering across flush/reentry/revision, partial-success reconciliation and retry, interruption/rejection, environment-local mode and identity/permission checks. Bound the new truncated-read tracking map by pending path/PR revision with eviction. A separate narrow omitted-on-truncated-read correction may be reviewed without changing RPC behavior after stale mark and revision tests. Preserve exact existing scoped viewed state; all thirteen affected paths unchanged.

One upstream commit accounted for: held.

## Range 138: 832ff239…63212f25 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/832ff23977a49e7d475bc850a120a4ff364d37bb...63212f2541ca0e6e9aae928de4da35b5971afb23)

### Excluded behavior

- [63212f25](https://github.com/pingdotgg/t3code/commit/63212f2541ca0e6e9aae928de4da35b5971afb23) — HOLD the coordinated zstd socket compression, native/wasm decoders, dependencies, packaging and CI. The web decoder appends decompressed text without a cumulative output ceiling; native checks output only after append and the C stream lacks an explicit window limit. Server negotiation enables compression from its query even without frame-part negotiation, risking synchronous large-frame compression; codec acceptance scans a batch for a marker before processing order. Require fail-closed ordered negotiation, bounded input/output/window/CPU, backpressure and slow-peer behavior, old/new mixed-client compatibility, corrupt/oversize frame and revocation/close tests. Preserve fork remote identity/DPoP/failover and wire-byte traffic accounting vs decoded attribution, isolation across environment sessions, native generated bridges and reproducible licensed WASM with actual cross-platform builds. No partial protocol, library/vendor or build-system import. All 78 affected paths unchanged or absent; fork telemetry and permissions unchanged.

One upstream commit accounted for: held.

## Range 139: 63212f25…731758a7 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/63212f2541ca0e6e9aae928de4da35b5971afb23...731758a7a982f254cf24f6bf498f87b9e1edf363)

### Integrated behavior

- [731758a7](https://github.com/pingdotgg/t3code/commit/731758a7a982f254cf24f6bf498f87b9e1edf363) — Preserve the original SSH suggestion port: config aliases persist null so each connection follows its current OpenSSH configuration, while explicit known-host ports remain overrides. Keep the existing resolved alias/hostname/username and expected-environment identity, session guards, manual entry and tunnel routing unchanged. Browser regressions include resolved config port, explicit and portless known hosts, IPv6 and manual override with expected identity.

One upstream commit accounted for: integrated.

## Range 140: 731758a7…50ac6401 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/731758a7a982f254cf24f6bf498f87b9e1edf363...50ac64011b40ddf7414a78d88d67e7aab9c2ef1b)

### Integrated behavior

- [50ac6401](https://github.com/pingdotgg/t3code/commit/50ac64011b40ddf7414a78d88d67e7aab9c2ef1b) — Bind mobile push/create-PR after feature branch creation to the actual returned refName, using existing server branch guards. Preserve checkout/worktree identity, permission checks, existing combined commit actions and failure handling.

One upstream commit accounted for: integrated.

## Range 141: 50ac6401…76c956bf (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/50ac64011b40ddf7414a78d88d67e7aab9c2ef1b...76c956bf95c1146bb0a3930b2675686f7df47785)

### Integrated behavior

- [76c956bf](https://github.com/pingdotgg/t3code/commit/76c956bf95c1146bb0a3930b2675686f7df47785) — Prioritize visible selected annotation targets before hidden ones during Erase. Preserve selected-style restoration, annotation cleanup, active pointer guards, preview identity and file permissions.

One upstream commit accounted for: integrated.

## Range 142: 76c956bf…b541b07f (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/76c956bf95c1146bb0a3930b2675686f7df47785...b541b07f82ae905a7c9e9f7465bdd72ea8d4716a)

### Excluded behavior

- [b541b07f](https://github.com/pingdotgg/t3code/commit/b541b07f82ae905a7c9e9f7465bdd72ea8d4716a) — HOLD early PR-watch CI baseline change. Fork lacks checksUnknown contract, stored field and prerequisite reducer lifecycle. Require tri-state unknown/pending/known outcomes, baseline before first read, head changes, known red suppression, explicit checksPending=false and settled/archived/subagent/recovery guards. All affected files unchanged.

One upstream commit accounted for: held.

## Range 143: b541b07f…d4befd6e (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/b541b07f82ae905a7c9e9f7465bdd72ea8d4716a...d4befd6e1b7b4bfbd3c73efbd21a6af9519590db)

### Integrated behavior

- [d4befd6e](https://github.com/pingdotgg/t3code/commit/d4befd6e1b7b4bfbd3c73efbd21a6af9519590db) — Require a PR number when an explicit repository is supplied, so missing number cannot fall back to a branch PR in a different repository. Preserve existing thread, provider, project and permission gates.

One upstream commit accounted for: integrated.

## Range 144: d4befd6e…8fdf5718 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/d4befd6e1b7b4bfbd3c73efbd21a6af9519590db...8fdf57183275e4b8d3c35e98ab1a0ce2dbbd2a69)

### Excluded behavior

- [8fdf5718](https://github.com/pingdotgg/t3code/commit/8fdf57183275e4b8d3c35e98ab1a0ce2dbbd2a69) — HOLD disabled GitHub host row retention; sourceControlAccounts implementation and tests are absent from this fork pending coherent provider/account settings integration. Keep disabled hosts disabled and explicit re-enable required; both paths unchanged.

One upstream commit accounted for: held.

## Range 145: 8fdf5718…886a3534 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/8fdf57183275e4b8d3c35e98ab1a0ce2dbbd2a69...886a3534f908d351e46027db08b860d66d39c4ba)

### Excluded behavior

- [886a3534](https://github.com/pingdotgg/t3code/commit/886a3534f908d351e46027db08b860d66d39c4ba) — HOLD OpenCode script settlement, overlaps previously held wake/reconnect/replay lifecycle. Require held root/subagent identical job IDs, user stop, cancellation, late discovery, reconnect, no resurrection/cross-session suppression; preserve existing stopScript state and recovery.

One upstream commit accounted for: held.

## Range 146: 886a3534…51511733 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/886a3534f908d351e46027db08b860d66d39c4ba...5151173328bcd9be48bea2ae660365007798b66d)

### Excluded behavior

- [51511733](https://github.com/pingdotgg/t3code/commit/5151173328bcd9be48bea2ae660365007798b66d) — HOLD Nitro offline/cache/outbox architecture. Fork lacks durable document storage prerequisite and currently has OS-clearable cache; require safe unsent attachment/draft migration, fresh paired identity/thread/model/dispatch state and revoked-permission checks before reconnect dispatch, replay same IDs on ambiguous receipt, edit/delete/cancel and Android/iOS cold/reconnect tests. No offline send or cache behavior imported.

One upstream commit accounted for: held.

## Range 147: 51511733…6cf3c08c (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/5151173328bcd9be48bea2ae660365007798b66d...6cf3c08c303b8a4b45d8b7ed6163214372f095e1)

### Excluded behavior

- [6cf3c08c](https://github.com/pingdotgg/t3code/commit/6cf3c08c303b8a4b45d8b7ed6163214372f095e1) — HOLD cross-client host yield scheduling and cache/registry lifecycle; fork existing cancellable timer differs, upstream default callback drops cancellation cleanup and depends on held offline runtime. Require scheduling/interrupt/backpressure and platform proof; preserve current adapters.

One upstream commit accounted for: held.

## Range 148: 6cf3c08c…a40064dc (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/6cf3c08c303b8a4b45d8b7ed6163214372f095e1...a40064dc191042adbffa1fd0059c1aad5ce6294f)

### Integrated behavior

- [a40064dc](https://github.com/pingdotgg/t3code/commit/a40064dc191042adbffa1fd0059c1aad5ce6294f) — Narrow Bitbucket Cloud download page recognition by adding get to the existing strict file-page allowlist, preserving reserved name, encoded path, .git, custom host, credentials and port validation; regression covers positive and negative variants.

One upstream commit accounted for: integrated.

## Range 149: a40064dc…cd089581 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/a40064dc191042adbffa1fd0059c1aad5ce6294f...cd089581355c8c17ce16c63e373d3d37c2560c70)

### Excluded behavior

- [cd089581](https://github.com/pingdotgg/t3code/commit/cd089581355c8c17ce16c63e373d3d37c2560c70) — HOLD Captain thread usage list change; Captain contract/panel implementations absent and Captains remain expressly held. Preserve existing thread ownership/visibility and no hidden feature placeholder.

One upstream commit accounted for: held.

## Range 150: cd089581…231b973f (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/cd089581355c8c17ce16c63e373d3d37c2560c70...231b973fa90b4a86553f529c77738fbb6105189b)

### Integrated behavior

- [231b973f](https://github.com/pingdotgg/t3code/commit/231b973fa90b4a86553f529c77738fbb6105189b) — Clamp negative ordered Markdown list markers to zero outside table cells; preserve current table numbering cap and citation/selection semantics. HOLD separate details-in-table serializer refactor (requires escaping/selection regression proof).

One upstream commit accounted for: partially integrated; separate details-in-table refactor held.

## Range 151: 231b973f…cc746692 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/231b973fa90b4a86553f529c77738fbb6105189b...cc746692a6fe23e90b0dd997c619d8f5e3e4e034)

### Integrated behavior

- [cc746692](https://github.com/pingdotgg/t3code/commit/cc746692a6fe23e90b0dd997c619d8f5e3e4e034) — Omit run-bound /compact user messages from thread find using the same existing compaction predicate as the timeline divider. Retain the fork render/cache/large segment implementation and existing empty embedded-result fallback; runless commands and prose remain visible.

One upstream commit accounted for: integrated.

## Range 152: cc746692…fafc34bb (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/cc746692a6fe23e90b0dd997c619d8f5e3e4e034...fafc34bbef16c63e28c2cf7af103893106a901c5)

### Excluded behavior

- [fafc34bb](https://github.com/pingdotgg/t3code/commit/fafc34bbef16c63e28c2cf7af103893106a901c5) — HOLD desktop terminal focus across pop-outs. New map keyed only by thread overwrites same-thread roots in separate documents; upstream test uses same window, cannot prove actual pop-out close/reparent and cross-realm element handling. Require isolated per-document request ordering, stale grants and canOperate checks, real pop-out lifecycle tests.

One upstream commit accounted for: held.

## Range 153: fafc34bb…911011a5 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/fafc34bbef16c63e28c2cf7af103893106a901c5...911011a5ee781f67aa33c114da9783ea4eb9282d)

### Excluded behavior

- [911011a5](https://github.com/pingdotgg/t3code/commit/911011a5ee781f67aa33c114da9783ea4eb9282d) — HOLD narrow sidebar/command palette global callbacks and hidden undo claims. Late async closure can affect a newly registered shell; a hidden operation notice can claim Cmd-Z over composer text undo. Require real narrow viewport dialog/sidebar lifecycle, cancel/route/window transitions and distinct text vs thread undo; preserve fork grouping/snooze/settle, window routing and custom actions.

One upstream commit accounted for: held.

## Range 154: 911011a5…4fc99760 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/911011a5ee781f67aa33c114da9783ea4eb9282d...4fc997601d5691524faeb09fb892b1883a439bdb)

### Integrated behavior

- [4fc99760](https://github.com/pingdotgg/t3code/commit/4fc997601d5691524faeb09fb892b1883a439bdb) — Use correct singular or plural for omitted findings; preserve prompt bound, untrusted-data warning, attachments and review scope.

One upstream commit accounted for: integrated.

## Range 155: 4fc99760…289bb210 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/4fc997601d5691524faeb09fb892b1883a439bdb...289bb2109ea70ed44f77df3ae6d824b2a965901b)

### Excluded behavior

- [289bb210](https://github.com/pingdotgg/t3code/commit/289bb2109ea70ed44f77df3ae6d824b2a965901b) — HOLD cross-client settings writer migration with broad shared queue/cache, Access/SourceControl/TelemetryExport, provider, MCP and star prompt rewiring; missing fork prerequisite modules and distinct requiredScope checks. Require mixed rapid writes/stale echoes, disconnect/reconnect identity, revocation while queued, inheritance/override clear and older-server fields; no telemetry/star activation. All affected paths unchanged except previously integrated independent behavior.

One upstream commit accounted for: held.

## Range 156: 289bb210…555a8e87 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/289bb2109ea70ed44f77df3ae6d824b2a965901b...555a8e87f384c9e7a3e83ee7efda4acb261b12b7)

### Integrated behavior

- [555a8e87](https://github.com/pingdotgg/t3code/commit/555a8e87f384c9e7a3e83ee7efda4acb261b12b7) — Show managed-policy startup refusal in desktop recovery UI even after visible boot. Keep policy enforcement, retry behavior, backend startup and user permissions unchanged.

One upstream commit accounted for: integrated.

## Range 157: 555a8e87…d0468d4a (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/555a8e87f384c9e7a3e83ee7efda4acb261b12b7...d0468d4a3c6892d80bd66203d9429ea688f61fab)

### Integrated behavior

- [d0468d4a](https://github.com/pingdotgg/t3code/commit/d0468d4a3c6892d80bd66203d9429ea688f61fab) — Narrow Forgejo pasted local checkout commands parser: derive PR number without executing flags, reject unknown/repository overrides and extra refs, preserve strict fork URL/repo fallback, mounted host/port, project authorization and bare-number semantics.

One upstream commit accounted for: integrated.

R147/R155 footprint accounting: eight upstream paths disappeared at this pin. Five existing fork files are retained byte-for-byte; three files were already absent from fork main. Retire only their 868 now-inapplicable upstream-owned baseline lines, without removing any fork source or test. The broad host-yield and settings migration remains held.

## Range 158: d0468d4a…b9bbfdf0 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/d0468d4a3c6892d80bd66203d9429ea688f61fab...b9bbfdf03a86098e4304b9df9950f8ddf6e02a6f)

### Integrated behavior

- [b9bbfdf0](https://github.com/pingdotgg/t3code/commit/b9bbfdf03a86098e4304b9df9950f8ddf6e02a6f) — Classify .spec.md and other documentation extensions as documents rather than test files; keep real spec source tests, existing generated/mocks classification and fork fixtures.

One upstream commit accounted for: integrated.

## Range 159: b9bbfdf0…5d93b5d5 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/b9bbfdf03a86098e4304b9df9950f8ddf6e02a6f...5d93b5d5be685073c405daa1c562598e3fe6e645)

### Integrated behavior

- [5d93b5d5](https://github.com/pingdotgg/t3code/commit/5d93b5d5be685073c405daa1c562598e3fe6e645) — Treat Markdown delimiters within recognized HTML opening tags as literal text in the rich-text composer; keep existing syntax/offset mapping and literal escaping, and no HTML execution.

One upstream commit accounted for: integrated.

## Range 160: 5d93b5d5…adb58a9c (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/5d93b5d5be685073c405daa1c562598e3fe6e645...adb58a9cc18ea04374c3082042e489e57b8fc2fa)

### Integrated behavior

- [adb58a9c](https://github.com/pingdotgg/t3code/commit/adb58a9cc18ea04374c3082042e489e57b8fc2fa) — Use saved bounded text or other valid preview representation if a notebook chart exceeds the existing image length cap. Preserve notebook output/cell count, image/text limits, SVG/HTML rendering and sanitization, and reject oversized image when no fallback exists.

One upstream commit accounted for: integrated.

## Range 161: adb58a9c…2b5bfd84 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/adb58a9cc18ea04374c3082042e489e57b8fc2fa...2b5bfd84b093a88484cd1df8b2f0663c3c8904ea)

### Integrated behavior

- [2b5bfd84](https://github.com/pingdotgg/t3code/commit/2b5bfd84b093a88484cd1df8b2f0663c3c8904ea) — Clear stale pre-compaction per-message context breakdown and live usage dedup only on successful compaction, while keeping cumulative turn usage. Preserve fork cache HUD and policy evidence with independent last observed cache lifetime, reused only on a subsequent actual message report, never attributed to a context-only compaction summary. Test cached input/write totals, no stale context counts, and subsequent read-only cache lifetime.

One upstream commit accounted for: integrated.

## Range 162: 2b5bfd84…7eb9aefc (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/2b5bfd84b093a88484cd1df8b2f0663c3c8904ea...7eb9aefcbb616faea1bf356576ea28b2d35d41eb)

### Excluded behavior

- [7eb9aefc](https://github.com/pingdotgg/t3code/commit/7eb9aefcbb616faea1bf356576ea28b2d35d41eb) — HOLD Captains folded groups across thread activity; Captain thread panel and ownership/projection behavior remain explicitly held. Preserve ordinary sidebar grouping, no partial feature or fixtures introduced.

One upstream commit accounted for: held.

## Range 163: 7eb9aefc…bdf3825e (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/7eb9aefcbb616faea1bf356576ea28b2d35d41eb...bdf3825e3da19bddbf50c5b7c32d977eb5461fca)

### Integrated behavior

- [bdf3825e](https://github.com/pingdotgg/t3code/commit/bdf3825e3da19bddbf50c5b7c32d977eb5461fca) — Recognize skill triggers after full-width punctuation following a path. Preserve existing file/PR and path detection, currency guards, completed mention handling and command behavior.

One upstream commit accounted for: integrated.

## Range 164: bdf3825e…a345924e (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/bdf3825e3da19bddbf50c5b7c32d977eb5461fca...a345924eff403b961b64603061d1df01c2730b94)

### Integrated behavior

- [a345924e](https://github.com/pingdotgg/t3code/commit/a345924eff403b961b64603061d1df01c2730b94) — Suppress shared transcript-directory warnings only for Cursor account synthetic source identifiers, without changing source claiming, physical identity, supplemental partial cells, cost, sessions or cross-environment accounting. Tests keep distinct accounts and actual directory warnings.

One upstream commit accounted for: integrated.

## Range 165: a345924e…7c6d59f6 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/a345924eff403b961b64603061d1df01c2730b94...7c6d59f64c1f40dad100bfa90c207eeceadef439)

### Integrated behavior

- [7c6d59f6](https://github.com/pingdotgg/t3code/commit/7c6d59f64c1f40dad100bfa90c207eeceadef439) — Recognize no-space PowerShell assignments for syntax highlighting while retaining Bash case-arm detection; no execution parser or command behavior changed.

One upstream commit accounted for: integrated.

## Range 166: 7c6d59f6…2190fda4 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/7c6d59f64c1f40dad100bfa90c207eeceadef439...2190fda47aadb2bf46d81c084afad1b638c86c84)

### Excluded behavior

- [2190fda4](https://github.com/pingdotgg/t3code/commit/2190fda47aadb2bf46d81c084afad1b638c86c84) — HOLD Linux frame nudge subscription redesign. WeakSet membership is not ownership or generation; old deferred callback or detached tab cleanup can end a replacement subscription on the same WebContents, and synchronous begin/end failures can break nudging. Require token-scoped ownership, stale/deferred callback and detach/reopen tests, exception cleanup, overlapping screenshot/focus coordination and actual Linux Electron proof. Preserve existing preview behavior and permissions.

One upstream commit accounted for: held.

## Range 167: 2190fda4…637f48a3 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/2190fda47aadb2bf46d81c084afad1b638c86c84...637f48a391f6bced309a453878bdc556703bb214)

### Integrated behavior

- [637f48a3](https://github.com/pingdotgg/t3code/commit/637f48a391f6bced309a453878bdc556703bb214) — Use confirmed returned branch name and existing expected-branch commit guard after feature branch creation. Verify actual post-checkout branch before recording checkout, retain existing lease and lock scope, and reject checkout hook or pre-staging switch back to main; actual Git tests assert original branch and index untouched.

One upstream commit accounted for: integrated.

## Range 168: 637f48a3…9f16c821 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/637f48a391f6bced309a453878bdc556703bb214...9f16c82132d2cda850f5adb69309ec1785b6cc7b)

### Integrated behavior

- [9f16c821](https://github.com/pingdotgg/t3code/commit/9f16c82132d2cda850f5adb69309ec1785b6cc7b) — Use safe center alignment for a short scrollable right-panel launcher, preserving normal centering, actions and permissions. Browser regression verifies the first action is reachable in an overflowing short panel.

One upstream commit accounted for: integrated.

## Range 169: 9f16c821…fad518ed (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/9f16c82132d2cda850f5adb69309ec1785b6cc7b...fad518edce23a8f58209b9d03fefcbb2fd6df098)

### Excluded behavior

- [fad518ed](https://github.com/pingdotgg/t3code/commit/fad518edce23a8f58209b9d03fefcbb2fd6df098) — HOLD TIFF LZW early-width EOI heuristic. At width transition, widened data code 514 or 515 can share old-width 257 prefix; pinned tiff 7.1.3 decoder may expand additional data until EOI beyond validator-verified output. Require exact decoder parity or normalized bounded termination, malformed/truncated/nonzero pad, partial strip/tile and all width transitions with existing limits intact. No proven exploit claimed; preserve existing validation and worker isolation.

One upstream commit accounted for: held.

## Range 170: fad518ed…50315d89 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/fad518edce23a8f58209b9d03fefcbb2fd6df098...50315d89a6bc80ff668e0a90ee28ba39f88392ec)

### Excluded behavior

- [50315d89](https://github.com/pingdotgg/t3code/commit/50315d89a6bc80ff668e0a90ee28ba39f88392ec) — HOLD Nitro native bottom-sheet touch/scroll renderer patch and lockfile changes pending actual native Android proof. New sheet behavior disables nested refresh handling, so require physical/instrumented scroll up versus dismiss, drag handle, normal refresh outside sheet, repeated reparent and signed build; no lockfile-only import.

One upstream commit accounted for: held.

## Range 171: 50315d89…e9567a9f (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/50315d89a6bc80ff668e0a90ee28ba39f88392ec...e9567a9f0b81a238fc96640b88e102d9dcf48aac)

### Excluded behavior

- [e9567a9f](https://github.com/pingdotgg/t3code/commit/e9567a9f0b81a238fc96640b88e102d9dcf48aac) — HOLD moved-copy resync change. Actual added Registry regression failed when destination was disabled then immediately re-enabled while synchronizing: stale remembered negative answer still hides reachable source despite idle TTL 0. Require explicit Registry-local source/destination identity-bound evidence reset on disable, listed continuation, offline/error, identity changes; tests for different environments and pending/failed family reads. Restore both original paths; no route/auth/identity changes.

One upstream commit accounted for: held.

## Range 172: e9567a9f…a88fb80b (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/e9567a9f0b81a238fc96640b88e102d9dcf48aac...a88fb80b926c2781fff210832e6d585682da7d33)

### Excluded behavior

- [a88fb80b](https://github.com/pingdotgg/t3code/commit/a88fb80b926c2781fff210832e6d585682da7d33) — Old-server safety is already equivalent across web, React Native and Nitro: side chats cannot continue without project. HOLD upstream relaxation depending on scratchHandoffGzip and held compression; preserve strict existing lineage and permission gates. Ported only the old-server browser regression and fake capability fixture; actual browser regression passed.

One upstream commit accounted for: held.

R172 footprint retirement: ThreadWorkspaceDialog.tsx is now byte-identical between fork main and upstream a88fb80b (blob 24addcdf4d8f7ccff5d83b0520fb51168d7edc9e). Retire only the obsolete 18-line mount baseline; no source or feature is removed.

## Range 173: a88fb80b…440d9870 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/a88fb80b926c2781fff210832e6d585682da7d33...440d98703fb08c7f0f95ed1eeee487796bf23293)

### Excluded behavior

- [440d9870](https://github.com/pingdotgg/t3code/commit/440d98703fb08c7f0f95ed1eeee487796bf23293) — HOLD rendered Markdown restored-row pin. Actual Chromium reproduces a tall uneven virtual row reading-position error of 1640 px after switching files, and the proposed upstream pin plus bounded selected-row deduplication still produces the same error. Footnote copy remains green, but no restored-position proof. Require actual restore with measured row/offset, shorter file clamp, environment/thread/file scoping, selection span scoped to current key and stale callback handling before changing fork preview. All paths restored.

One upstream commit accounted for: held.

## Range 174: 440d9870…1bc9b733 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/440d98703fb08c7f0f95ed1eeee487796bf23293...1bc9b733b5a57895effcb0e1171a26ef2af29c2d)

### Excluded behavior

- [1bc9b733](https://github.com/pingdotgg/t3code/commit/1bc9b733b5a57895effcb0e1171a26ef2af29c2d) — HOLD narrow-sidebar close + undo shortcut sequencing. Fork lacks mobileSidebar and Captain lifecycle prerequisites; upstream hidden notices can still claim text Cmd-Z and global callbacks risk wrong pop-out or new shell. Require coherent separate window/route/selection/undo behavior and actual narrow viewport tests; no Captain stubs or grouping change.

One upstream commit accounted for: held.

## Range 175: 1bc9b733…c9874af4 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/1bc9b733b5a57895effcb0e1171a26ef2af29c2d...c9874af437625cabea8d4a58b306ea867db5b6bb)

### Integrated behavior

- [c9874af4](https://github.com/pingdotgg/t3code/commit/c9874af437625cabea8d4a58b306ea867db5b6bb) — Regression-only port for normal and Boring sidebar render isolation, retaining fork draft isolation and settings restore. Both real Chromium cases passed with unchanged production: fork custom sensor does not capture unstable projectFolders in upstream callback. Do not transplant incompatible Captain drag code.

One upstream commit accounted for: integrated.

## Range 176: c9874af4…9f678a90 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/c9874af437625cabea8d4a58b306ea867db5b6bb...9f678a903d139d94abb10ffa98d8203a4d00e6e9)

### Integrated behavior

- [9f678a90](https://github.com/pingdotgg/t3code/commit/9f678a903d139d94abb10ffa98d8203a4d00e6e9) — Bound Scratch collision folder suffix to 64 sanitized ASCII ID characters, keeping existing 8-character first name and random suffix fallback. Preserve root authorization, path confinement and atomic directory claim. Actual long and Japanese delegated request-key collision tests passed.

One upstream commit accounted for: integrated.

## Range 177: 9f678a90…d30978bc (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/9f678a903d139d94abb10ffa98d8203a4d00e6e9...d30978bcea2f2650b63e298cad7ac951d7ba2ba6)

### Integrated behavior

- [d30978bc](https://github.com/pingdotgg/t3code/commit/d30978bcea2f2650b63e298cad7ac951d7ba2ba6) — Use existing RN safe-area image header even for images without media actions, preserving gallery, zoom, hardware back, close, share and attachment behavior. Add explicit Android-only Nitro modal close action with exact close id guard; iOS navigation and existing menus unchanged. RN close regression, full Nitro tests and both mobile typechecks passed; signed Android hosted check required, real device smoke not claimed.

One upstream commit accounted for: integrated.

## Range 178: d30978bc…938cf659 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/d30978bcea2f2650b63e298cad7ac951d7ba2ba6...938cf6598994fcf0fe8691d4bd1a53bbee01071e)

### Integrated behavior

- [938cf659](https://github.com/pingdotgg/t3code/commit/938cf6598994fcf0fe8691d4bd1a53bbee01071e) — Do not reset managed text-generation selection when an authorized provider manager disables the selected unlocked provider; keep fork custom generator precedence, canWriteSettings, current environment policy and server provider lock/allowed-driver validation. Existing effective fallback remains unchanged and stored selection unchanged. Actual server tests confirm empty patch succeeds for unlocked provider but whole-instance managed lock rejects; scope and per-driver limits unchanged. Test nested selection lock, both mobile and web callers.

One upstream commit accounted for: integrated.

## Range 179: 938cf659…3a605e32 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/938cf6598994fcf0fe8691d4bd1a53bbee01071e...3a605e3277a09b60fe9762b60ab46764974f5084)

### Integrated behavior

- [3a605e32](https://github.com/pingdotgg/t3code/commit/3a605e3277a09b60fe9762b60ab46764974f5084) — Correct folded duration of a failed provider retry to the completion time clamped to creation; preserve interrupted, cancelled, successful and non-error failures, existing subagent exclusion, authoritative run/wake intervals, and fork response timing, TPS and citation behavior.

One upstream commit accounted for: integrated.

## Range 180: 3a605e32…4684b33f (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/3a605e3277a09b60fe9762b60ab46764974f5084...4684b33f531e57cca17a7f89e3f724096bdd165c)

### Integrated behavior

- [4684b33f](https://github.com/pingdotgg/t3code/commit/4684b33f531e57cca17a7f89e3f724096bdd165c) — Suppress repeated key activation during SnapShot recording and validate compositor shortcut chords using the same predicate as desktop. Preserve recording ownership and suppression cleanup, default/explicit modifiers, config preview and confirmation, and existing fork keybindings.

One upstream commit accounted for: integrated.

## Range 181: 4684b33f…5486585c (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/4684b33f531e57cca17a7f89e3f724096bdd165c...5486585c8ef7bbca7947a16f01744d3aa62cd98a)

### Integrated behavior

- [5486585c](https://github.com/pingdotgg/t3code/commit/5486585c8ef7bbca7947a16f01744d3aa62cd98a) — Match precomposed and decomposed Hindi nukta spellings, keep original source offsets and reject partial base-letter matches. Preserve private fork case-fold helper, existing Unicode and whitespace behavior, and query reuse.

One upstream commit accounted for: integrated.

## Range 182: 5486585c…20cab549 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/5486585c8ef7bbca7947a16f01744d3aa62cd98a...20cab54947c617ed3856a0b2e92212469fa0180f)

### Integrated behavior

- [20cab549](https://github.com/pingdotgg/t3code/commit/20cab54947c617ed3856a0b2e92212469fa0180f) — Align project favicon URL request extensions with the existing shared image allowlist, including case-insensitive APNG, BMP, HEIC/HEIF, JFIF and TIFF. The active project lookup, saved override authority, canonical workspace confinement, source/target image checks, signed asset claims and MIME handling remain unchanged; no new file access scope.

One upstream commit accounted for: integrated.

## Range 183: 20cab549…e45b3dc6 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/20cab54947c617ed3856a0b2e92212469fa0180f...e45b3dc6c1d852622a630129f50d43eda9293c26)

### Excluded behavior

- [e45b3dc6](https://github.com/pingdotgg/t3code/commit/e45b3dc6c1d852622a630129f50d43eda9293c26) — HOLD captain-specific screen-reader turn/step coalescing. Captains are explicitly held, including absent CaptainStatusLine and captain state implementation; keep existing ordinary thread, subagent, and accessibility announcements unchanged. Review with the coherent Captain feature only if authorized later.

One upstream commit accounted for: held.

## Range 184: e45b3dc6…e31af91d (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/e45b3dc6c1d852622a630129f50d43eda9293c26...e31af91dcb86f20f33202d8b4b96f4b462c08ad5)

### Excluded behavior

- [e31af91d](https://github.com/pingdotgg/t3code/commit/e31af91dcb86f20f33202d8b4b96f4b462c08ad5) — HOLD additional ChatGPT auth callbackMode telemetry projection. Fork telemetry stays hard-off; no new projected field, sender, analytics or auth behavior.

One upstream commit accounted for: held.

## Range 185: e31af91d…5e633736 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/e31af91dcb86f20f33202d8b4b96f4b462c08ad5...5e6337362685c8384e2c3866ea4771ae454d0c82)

### Excluded behavior

- [5e633736](https://github.com/pingdotgg/t3code/commit/5e6337362685c8384e2c3866ea4771ae454d0c82) — HOLD remote updater feed error reporting together with its absent stale-offer retry and downloadAccepted reservation prerequisites. Preserve fork release tracks, minimum target, download/install ownership and permission behavior; require per-attempt feed result rather than global last-check state, offline and stale-feed cases, overlapping checks and unchanged prepared install tests before porting.

One upstream commit accounted for: held.

## Range 186: 5e633736…b8454f2d (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/5e6337362685c8384e2c3866ea4771ae454d0c82...b8454f2de564309db81ab88e0cb973294f979f33)

### Integrated behavior

- [b8454f2d](https://github.com/pingdotgg/t3code/commit/b8454f2de564309db81ab88e0cb973294f979f33) — Disable autocorrect and capitalization for the existing worktree base-ref input in web, React Native and Nitro. Adapt the Nitro FieldRow to preserve punctuation only for the opted-in base ref, retaining disabled and takesEdit interception and all other verbatim new-ref normalization. Existing Git validation, permissions, checkout and worktree creation logic unchanged.

One upstream commit accounted for: integrated.

## Range 187: b8454f2d…0c70bf03 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/b8454f2de564309db81ab88e0cb973294f979f33...0c70bf0378ad99c8961119a7a5260e475439efc9)

### Integrated behavior

- [0c70bf03](https://github.com/pingdotgg/t3code/commit/0c70bf0378ad99c8961119a7a5260e475439efc9) — Already superseded by the stronger independently implemented fork regression stabilization in #560: actual cancelled announcement, identity transforms, inactive transitions before retry, realistic centered primary mouse pointer, all original collision/cancel/no-reorder and exact retry assertions. Preserve the tested fork fixture; no production changes or timeout increase.

One upstream commit accounted for: equivalent.

## Range 188: 0c70bf03…8e014636 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/0c70bf0378ad99c8961119a7a5260e475439efc9...8e0146363b47005538ede1853136585170e94976)

### Integrated behavior

- [8e014636](https://github.com/pingdotgg/t3code/commit/8e0146363b47005538ede1853136585170e94976) — Add one-pass ASCII decimal normalization for Persian and Arabic-Indic digits and separators; reuse it for both mobile schedule interval forms, Nitro auto-settle prompt, shared custom snooze, usage price form and device coordinate parsing. Preserve blank versus zero, all existing finite/bound/permission checks, schedule, snooze, and coordinate semantics. Usage price normalization is deliberately nonrecursive (upstream recursively converts repeated malformed decimal marks and can exhaust the stack); strict regex, nonnegative finite and underflow rejection remain; regression tests cover mixed digits, invalid and long malformed fields.

### Excluded behavior

- [8e014636](https://github.com/pingdotgg/t3code/commit/8e0146363b47005538ede1853136585170e94976) — HOLD browser/Electron number-field beforeinput helper/export/wrapper, preload and bundle hook, BrowserDeviceToolbar source/test, EAS/Simlock and web auto-settle number fields pending the prior 91620d15 proof for actual cross-browser/IME, paste, decimal, caret and fallback when execCommand fails. Do not introduce the absent worktree cleanup implementation or destructive cleanup behavior.

One upstream commit accounted for: partially integrated.

## Range 189: 8e014636…cbca0783 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/8e0146363b47005538ede1853136585170e94976...cbca0783514166319ec81f26acfed55b62ba53ce)

### Integrated behavior

- [cbca0783](https://github.com/pingdotgg/t3code/commit/cbca0783514166319ec81f26acfed55b62ba53ce) — Already covered by the stronger fork SVG stylesheet regression: await the lazy parser import, settle dynamic import during act, and assert stylesheet middleware is used. Retain the existing test rather than replace it with a static warm import.

One upstream commit accounted for: equivalent.

## Range 190: cbca0783…2926c2f6 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/cbca0783514166319ec81f26acfed55b62ba53ce...2926c2f65606af4fc4865e431f4b1aa7125f1b6a)

### Integrated behavior

- [2926c2f6](https://github.com/pingdotgg/t3code/commit/2926c2f65606af4fc4865e431f4b1aa7125f1b6a) — Isolate held issue row derivations and memoized group rows from selection and uncommitted search renders. Exact web source and browser regression; narrow RN hook extraction and compiler coverage retain current fork list/pagination/refresh behavior, environment and project identity, hidden filters, continuation guards, live prefetch checks, current URL selection and permissions. Do not import previously held app-returning/reconnect or Home behavior.

One upstream commit accounted for: integrated.

## Range 191: 2926c2f6…ac98da1a (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/2926c2f65606af4fc4865e431f4b1aa7125f1b6a...ac98da1a6faa1c13f5f1cb66e58f19b148b95ddf)

### Excluded behavior

- [ac98da1a](https://github.com/pingdotgg/t3code/commit/ac98da1a6faa1c13f5f1cb66e58f19b148b95ddf) — HOLD scripted wait-steer deduplication: fork lacks awaitUserSteer prerequisite and related callers. New global messageId+waitedOn map lacks explicit caller, environment and run ownership. Require coherent scoped wait identity, expiry, overlap, unread/new steer, reconnect and delivery authorization tests before changing existing wait behavior.

One upstream commit accounted for: held.

## Range 192: ac98da1a…ae133111 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/ac98da1a6faa1c13f5f1cb66e58f19b148b95ddf...ae133111c480be5e2aa376cf10265b23f16e2871)

### Integrated behavior

- [ae133111](https://github.com/pingdotgg/t3code/commit/ae133111c480be5e2aa376cf10265b23f16e2871) — Narrow non-UTF-8 Forgejo display diff fix: explicit display getDiff opt-in only, successful GET raw PR or commit diff path at both original and final same-origin API URL, decoding loss confined to counted hunk content lines (reject filename, revision, hunk/control headers). Retain strict revision metadata, structured/error responses, credentials/redirect checks and 8 MiB limit. Mixed valid and Latin-1 file patch test and negative HTTP/redirect/header/truncation cases exercise actual mocked HTTP transport. Do not silently alias filenames or return lossy revision maps.

One upstream commit accounted for: integrated.

## Range 193: ae133111…2f3f49ef (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/ae133111c480be5e2aa376cf10265b23f16e2871...2f3f49ef429da6bda064ce8d7b36ded4c07fdf6b)

### Excluded behavior

- [2f3f49ef](https://github.com/pingdotgg/t3code/commit/2f3f49ef429da6bda064ce8d7b36ded4c07fdf6b) — HOLD ACP refused-selection reconciliation and supporting schema/ingestor/story changes as a coherent unit. Existing fork writeOption/permission ownership differs; shared pending IDs and live config read do not establish native session, account, run/model and current option category identity after a provider switch. Require per-session/attempt generation, final live category and policy-owned option checks, stale same-model/value ABA and account/model switch tests, resume/fork/cancel and ordinary effort refusal coverage. Keep existing policy/auth/network failure semantics untouched.

One upstream commit accounted for: held.

## Range 194: 2f3f49ef…3298732d (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/2f3f49ef429da6bda064ce8d7b36ded4c07fdf6b...3298732d250a87407f639f93ba4899e0ed2847d9)

### Excluded behavior

- [3298732d](https://github.com/pingdotgg/t3code/commit/3298732d250a87407f639f93ba4899e0ed2847d9) — HOLD captain-specific failed-thread timestamp display. Captains remain explicitly held and CaptainThreadsPanel is absent; do not introduce a placeholder or alter ordinary thread timing.

One upstream commit accounted for: held.

## Range 195: 3298732d…85974ea9 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/3298732d250a87407f639f93ba4899e0ed2847d9...85974ea9577cf4fb431268d811013603f874da7b)

### Integrated behavior

- [85974ea9](https://github.com/pingdotgg/t3code/commit/85974ea9577cf4fb431268d811013603f874da7b) — Adapt screen-reader browse-mode activation of the composer placeholder to the existing fork editor. Only the placeholder itself may focus an enabled, editable editor; retain pointer-event handling, descendant behavior, disabled/read-only state, and all fork context/citation and input behavior. Browser tests cover direct activation, typing and disabled activation.

One upstream commit accounted for: integrated.

## Range 196: 85974ea9…628861e1 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/85974ea9577cf4fb431268d811013603f874da7b...628861e16b78bf78ad2f6135f8ee952466596b2f)

### Integrated behavior

- [628861e1](https://github.com/pingdotgg/t3code/commit/628861e16b78bf78ad2f6135f8ee952466596b2f) — Apply the exact upstream PR summary keyboard-focus outline above sticky headings; existing absolute tab wrapper anchors it, and pointer events remain disabled on the decoration. Browser regression covers focus, outline style, scroll and blur; no authorization, navigation or content changes.

One upstream commit accounted for: integrated.

## Range 197: 628861e1…6ed043bb (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/628861e16b78bf78ad2f6135f8ee952466596b2f...6ed043bb0f8969693bc13e8e9546ef8f9663f5bf)

### Integrated behavior

- [6ed043bb](https://github.com/pingdotgg/t3code/commit/6ed043bb0f8969693bc13e8e9546ef8f9663f5bf) — Count successful PR read pages by reported host/repository/number or compact input environment/repository/number (including branch default). Keep failures and unidentified calls distinct, preserve the existing attempted/completed summary behavior. Display-only; no PR routing, permissions, credential or network changes.

One upstream commit accounted for: integrated.

## Range 198: 6ed043bb…7a63e594 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/6ed043bb0f8969693bc13e8e9546ef8f9663f5bf...7a63e5940f72375f4c564493cafb7c63e91b57af)

### Integrated behavior

- [7a63e594](https://github.com/pingdotgg/t3code/commit/7a63e5940f72375f4c564493cafb7c63e91b57af) — Integrate narrow OpenCode nested subagent thread run ownership: a runless nested call inherits the caller's adopting run rather than following an ancestor's later call. A direct reattachment still uses existing child transfer semantics. Keep root/session identity, child derivation, policy writeRules, permission/request routing, reconnect, cancellation and all held lifecycle behavior unchanged. Strengthen upstream regression to assert Deep is accepted by Middle's original run only, rather than merely one run. Baseline regression reproduced lost Deep thread.

One upstream commit accounted for: integrated.

## Range 199: 7a63e594…0f825781 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/7a63e5940f72375f4c564493cafb7c63e91b57af...0f82578195fb028fa7aeb9dc8c61c2eae22a0ba5)

### Integrated behavior

- [0f825781](https://github.com/pingdotgg/t3code/commit/0f82578195fb028fa7aeb9dc8c61c2eae22a0ba5) — Narrow owning-window frame scheduling for composer suggestion lock release and post-replacement focus. Preserve pending answer, citation, speech-input and draft routing; focus additionally requires mounted instance, original attachment target and unchanged prompt. Browser regression picks two suggestions in a distinct thread pop-out while main window frames are withheld, verifies both links retained and main draft unchanged.

### Excluded behavior

- HOLD the remaining mobile blur/expand/collapse and auxiliary focus frame migrations. The fork uses global document.activeElement and cross-realm element checks in those related paths; require coordinated owner-window/document/realm checks, paired schedule/cancel and cleanup, stale owner/reparent/unmount, mobile keyboard, citation and background composer regressions before migrating them. Do not mix owner frame IDs and global cancellation.

One upstream commit accounted for: partial integration with explicit holds.

## Range 200: 0f825781…605f6c7a (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/0f82578195fb028fa7aeb9dc8c61c2eae22a0ba5...605f6c7a8bc9960f214cdae493e1ccab100815d7)

### Integrated behavior

- [605f6c7a](https://github.com/pingdotgg/t3code/commit/605f6c7a8bc9960f214cdae493e1ccab100815d7) — Narrow free-swap predicate: zero total swap or at most 5% free triggers the existing no-swap MemoryHigh=infinity path, with unchanged hard MemoryMax formula, synchronous per-launch update barrier, failed-set retry, owned/shared slice identity, OOM/stop and recovery behavior. Missing or malformed positive-total readings and unreadable meminfo retain conservative throttling; zero total still works without SwapFree. Fake systemd regression covers threshold/refill, exhausted swap, malformed/missing/unreadable data and retry, asserting all hard caps remain unchanged.

### Excluded behavior

- HOLD shared systemd drop-in path/cache and background refreshMemoryLimits changes. The fork lacks the held resource-victim/preference changes; a stale same-total cross-server MemoryMax cannot be proven from a MemoryHigh drop-in, missing/read failures are treated as equal, and asynchronous refresh changes the synchronous launch barrier and layer/owned/shared-scope lifetime. Require actual Linux user-manager/cgroup-v2 cross-server concurrency and version/path checks, shutdown/resize/swap and owned/shared stop/OOM regression before reconsidering. No native pressure behavior claimed by fake tests.

One upstream commit accounted for: partial integration with explicit holds.

## Range 201: 605f6c7a…721c45ba (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/605f6c7a8bc9960f214cdae493e1ccab100815d7...721c45baecfed7ed4a21bd7da7ce10f59eeb1430)

### Integrated behavior

- [721c45ba](https://github.com/pingdotgg/t3code/commit/721c45baecfed7ed4a21bd7da7ce10f59eeb1430) — Exact generated-file classifier entries for skills-lock.json and typed-router.d.ts; add basename, case-insensitive, and near-match tests. Classification only; no file filtering, mutation or access behavior changed.

One upstream commit accounted for: integrated.

## Range 202: 721c45ba…d89ded2b (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/721c45baecfed7ed4a21bd7da7ce10f59eeb1430...d89ded2be67560ba4e90edd6d2578c52f2ac4d23)

### Integrated behavior

- [d89ded2b](https://github.com/pingdotgg/t3code/commit/d89ded2be67560ba4e90edd6d2578c52f2ac4d23) — Narrow starter identity fix for named delegated-work wait: when a source-less notification starts a background wake, later ordinary steer messages do not reclassify the run as independent. Retain the previous explicit kept/dropped source-run checks, missing-starter conservative fallback, restart, permission/project scope and unanswered steer result selection. Upstream wait-while-wake-running regression included.

### Excluded behavior

- HOLD the broader source-run lookup and missing-starter/drop-rule refactor until missing projection, explicit dropped and kept sources, and answered/steered restart cases are proven. Preserve current reporting and ownership for those cases.

One upstream commit accounted for: partial integration with explicit holds.

## Range 203: d89ded2b…ae9e73ed (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/d89ded2be67560ba4e90edd6d2578c52f2ac4d23...ae9e73edb404d146de607664655dc52159c0092e)

### Excluded behavior

- [ae9e73ed](https://github.com/pingdotgg/t3code/commit/ae9e73edb404d146de607664655dc52159c0092e) — HOLD native review-guide notification and late activation: prerequisite delivered/redelivery tracking and renderer close acknowledgement were deliberately held; guide failure fallback bypasses pending-native-identity and hydrated settings/environment pruning, and late action selection does not prove live target access before navigation/close. Browser tag/persistence mitigation alone does not establish late Windows Action Center delivery. Require coherent owner/generation, permission and disabled settings, removed/unreadable environment, repeated/late click, renderer shutdown/restart, redirect/reject/ack and actual Windows activation tests; preserve current notification/permission/window ownership and XML sanitization.

One upstream commit accounted for: held.

## Range 204: ae9e73ed…e75cd5da (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/ae9e73edb404d146de607664655dc52159c0092e...e75cd5da1425562d96669ca40b0b7d7de302de5e)

### Integrated behavior

- [e75cd5da](https://github.com/pingdotgg/t3code/commit/e75cd5da1425562d96669ca40b0b7d7de302de5e) — Guard non-Captain thread metadata and title candidate queries against syntactically malformed JSON. Keep the existing guarded title extract and final ranking exclusion of hits without valid thread metadata; no changes to project/archive/deleted/subagent/delegated/departed/rollback/stop visibility. Adapt damaged tool-only, rolled-back and matching-answer regressions with healthy title/message and unrelated-project scope checks for both user and agent search. Does not claim recovery of every structurally invalid payload.

### Excluded behavior

- HOLD both Captain-specific query hunks; Captains remain explicitly held and the fork does not have Captain search paths.

One upstream commit accounted for: partial integration with explicit holds.

## Range 205: e75cd5da…299dde93 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/e75cd5da1425562d96669ca40b0b7d7de302de5e...299dde93c443b92ca11d666cda7cb555cb07acea)

### Excluded behavior

- [299dde93](https://github.com/pingdotgg/t3code/commit/299dde93c443b92ca11d666cda7cb555cb07acea) — HOLD React Native damaged-draft empty-state reset, reporter, translations and tests as a coherent unit. Catching arbitrary parse/decode failure and returning empty state can overwrite recoverable truncated or intact-but-incompatible drafts, unreadable records, signed-out cloud archives, account and attachment ownership and share receipts; numeric mismatched-version check is insufficient, no immutable backup, and the reporter prerequisite is held. Nitro is not covered; do not make persistence loss consistent across clients. Preserve current fail-closed fork behavior. Require coordinated RN/Nitro durable quarantine of original bytes before replacement, no reset on unreadable/unsupported/missing/string schema or backup failure, no raw draft logging, account/attachment/share ownership retention and restart/concurrency/cleanup tests. Notification-only improvement may be separately reviewed without storage changes.

One upstream commit accounted for: held.

## Range 206: 299dde93…c9479f79 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/299dde93c443b92ca11d666cda7cb555cb07acea...c9479f79aee7ec2b57b110c21049a1cbd8ea3ff8)

### Integrated behavior

- [c9479f79](https://github.com/pingdotgg/t3code/commit/c9479f79aee7ec2b57b110c21049a1cbd8ea3ff8) — Shared display-only key for verified canonical public GitHub PR URLs: provider and row host match github.com, exact HTTPS owner/repo/pull/positive integer route, row repository and number match; reject dot segments, unknown host and opaque suffix. Fold case only for that validated key; retain original row, URL, viewer/account and first-environment precedence with same-environment recency. Priority list uses the same key. Tests retain reversed batches and newer second environment and cover both case spellings, different hosts/providers/repos/numbers, non-GitHub path case, query and port distinctions.

### Excluded behavior

- HOLD blanket whole-URL lowercasing across providers, self-hosted/mounted authorities, opaque paths and queries. Their case equivalence is not proven and could collapse distinct scoped results. Existing reference parser and action/permission routing unchanged.

One upstream commit accounted for: partial integration with explicit holds.

## Range 207: c9479f79…0fe34128 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/c9479f79aee7ec2b57b110c21049a1cbd8ea3ff8...0fe341284863c85ef2d210635232da0f450d2e26)

### Excluded behavior

- [0fe34128](https://github.com/pingdotgg/t3code/commit/0fe341284863c85ef2d210635232da0f450d2e26) — HOLD automatic queued user-message release after restart continuation (source/story/docs). Fork lacks the prerequisite restart-only held-run provenance (unheldQueuedRunIds absent) and helpers; queueHeld conflates user Stop/rehold, quota, rollback, worktree setup and provider failure. Preserve existing releaseUnattendedHolds guards, user queue pause, worktree and provider gate and limit recovery. Require durable exact hold ownership before recovery, invalidation on later Stop/rehold/account/permission change, successful latest continuation with compaction failure checks, mixed queue, retry/second restart, stale completion and ordered at-most-once tests across providers.

One upstream commit accounted for: held.

## Range 208: 0fe34128…4222d503 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/0fe341284863c85ef2d210635232da0f450d2e26...4222d503d09eecb3fec5e927fe82f16a20b2fd43)

### Excluded behavior

- [4222d503](https://github.com/pingdotgg/t3code/commit/4222d503d09eecb3fec5e927fe82f16a20b2fd43) — HOLD parent follow-up refusal dedup. The fork lacks notifyUndeliveredMessageSenders/refusedMessageId and held refusal lifecycle fbe592ac/aa36ff42. Existing notifyDroppedSteerSenders has distinct cancellation semantics; applying stored-run task lookups to it could suppress a legitimate notice. Require coherent persisted thread/run/task ownership, current authorized parent/delivery identity, completion-vs-refusal exact-once notification, non-parent sender and dropped-steer distinction, missing/stale record and restart/retry regressions. No change to source or story.

One upstream commit accounted for: held.

## Range 209: 4222d503…169ff706 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/4222d503d09eecb3fec5e927fe82f16a20b2fd43...169ff7069fcfe40405b227888621314370305174)

### Integrated behavior

- [169ff706](https://github.com/pingdotgg/t3code/commit/169ff7069fcfe40405b227888621314370305174) — Narrow client-only fallback for canonical HTTPS public TanStack Source PR links from the explicitly scoped originating GitHub checkout when lending is enabled and no existing repository/host target exists. Use existing strict provider parser, exact public host/path, safe positive number, no userinfo, port, opaque query or other environment. Existing matched checkout takes precedence; preserve private companion parser normalization and preview rules. Server already supports checkout-free public host routing through its provider-owned capability. No server, provider registry, credential/account selection, RPC read/write scope or action permissions changes. Client tests verify scoped origin, same-ID remote exclusion, config unavailable, false lending, exact checkout precedence, unsupported hosts/URL variants, companion normalization and preview unaffected.

### Excluded behavior

- HOLD the broad public-host cross-provider lending and server-to-shared capability relocation across GitHub/Bitbucket/Forgejo/TanStack. Shared static hint cannot substitute server provider availability, host/account/credential scope and read versus write authorization. Require coherent actual read-only route, denied mutation, host/account mismatch, self-host/port, cross-environment and native-client regression before generalizing. Preserve existing server flags and strict GitHub URL fallback.

One upstream commit accounted for: partial integration with explicit holds.

## Range 210: 169ff706…464cafd2 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/169ff7069fcfe40405b227888621314370305174...464cafd21d47abb79e317253fb7c0ac5c6c81417)

### Excluded behavior

- [464cafd2](https://github.com/pingdotgg/t3code/commit/464cafd21d47abb79e317253fb7c0ac5c6c81417) — HOLD remote-browser non-Latin clipboard shortcut translation. Recomputing normalized keys on keyup when modifier release arrives first can send mismatched down/up (and an unmatched paste keyup); existing fork hidden-input sentinel/controller and SSH fallback behavior differs, and RN/Nitro hardware paste-event delivery is unproven. Require per-pressed-key normalized identity through up/blur, suppressed paste pairing, AltGraph/IME/229 preservation, actual Chromium remote copy/cut/paste exactly once, modifier-release-first and watcher refusal, actual Android/iOS WebView tests for both mobile clients. Keep existing native clipboard/guest/controller permissions and fork SSH fallback.

One upstream commit accounted for: held.

## Range 211: 464cafd2…8c38e71e (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/464cafd21d47abb79e317253fb7c0ac5c6c81417...8c38e71e0041b94e1ce49b5c44c9ce5678c084ce)

### Excluded behavior

- [8c38e71e](https://github.com/pingdotgg/t3code/commit/8c38e71e0041b94e1ce49b5c44c9ce5678c084ce) — HOLD all five SQLite atomic-read/projection wave paths. Fork has exclusive reader admission and writer-only batch protocol; shared reader claim/reassignment/deferred begin prerequisites and earlier atomic EventSink/projection changes held. New protocol and broad ProjectionStore read waves span permission/lineage, quota/queue gates, thread shell/timeline/PR/pending guests/handoffs and recovery. No unused or partially applied reader API. Require actual Node26 worker snapshot interleaving, cancellation/backpressure/rollback/stale reader relocation, nested transaction/read-your-writes, full fork projection parity and ownership/recovery, actual query-count/wait and cold/large history memory/performance benchmarks and persistence regressions.

One upstream commit accounted for: held.

## Range 212: 8c38e71e…af1335cd (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/8c38e71e0041b94e1ce49b5c44c9ce5678c084ce...af1335cdd4aa8b1047366b0d01c7500dd13c8ed2)

### Integrated behavior

- [af1335cd](https://github.com/pingdotgg/t3code/commit/af1335cdd4aa8b1047366b0d01c7500dd13c8ed2) — Exact pure capture-config edit finds the newline inside existing Hyprland/Lua ranges, rather than consuming the following blank line. Preserve unrelated lines/whitespace, CRLF, multiple captures, final line without newline and Niri inline/sibling structure. Exact-string tests fail before fix and pass after. No change to native capture, permissions, routing or real configuration.

One upstream commit accounted for: integrated.

## Range 213: af1335cd…0e8cc16d (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/af1335cdd4aa8b1047366b0d01c7500dd13c8ed2...0e8cc16d4eb6b8f2c4acf897d42fe7b04ba748bd)

### Excluded behavior

- [0e8cc16d](https://github.com/pingdotgg/t3code/commit/0e8cc16d4eb6b8f2c4acf897d42fe7b04ba748bd) — HOLD all 23 mixed-environment mobile auto-settle/maintenance and shared writer paths. The fork lacks the held 289bb210 shared settings queue/cache prerequisite and has independent RN/Nitro scoped writers with explicit write/managed/pending checks and synchronization. Optimistic timed expiry, old-response equality and detached Access timer cannot establish authority under delayed/offline/reconnect/revoke/ABA or prior echoes. Removing existing explanatory/sync controls without a coherent fork plan could overwrite mixed settings with first target. Require two-client parity using per-target plan/writer and explicit selected machines, dispatch-time permission and managed-policy checks, mixed null/days/project overrides, partial/refused/offline/older server, revocation during queue, stale echo/restart and no Access/telemetry expansion. Keep current auto-settle and maintenance behavior and existing settings policy.

- Exact equivalent: ListToggleRow.tsx already removed the same oneLine prop in the fork, and the final upstream blob is byte-identical (`7eea74062fa9992abd4e90faeb2868d60babd9ee`). No source change; retire only the obsolete one-line allowance.

One upstream commit accounted for: held.

## Range 214: 0e8cc16d…2b4bcdd3 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/0e8cc16d4eb6b8f2c4acf897d42fe7b04ba748bd...2b4bcdd35cdb4ba316c5ec0e6b2b26783dbdaa34)

### Excluded behavior

- [2b4bcdd3](https://github.com/pingdotgg/t3code/commit/2b4bcdd35cdb4ba316c5ec0e6b2b26783dbdaa34) — HOLD all nine project script/provider/scoped-writer paths. Required shared settingsWriter and scoped server/writer modules absent due prior holds. Fork uses local per-environment queue, fresh scope checks, authoritative acknowledged settings vs pending display overlay, managed-policy and partial-save reporting. Upstream withSavedScript can resurrect a deleted queued action and pre-lock ID allocation can overwrite concurrent adds/shortcut claims. Require coherent existing fork dispatch-time writer/replan across all entry paths, stale or disconnected replan rejection, fresh per-environment/project scope/capability/managed policy and current acknowledged state (never pending overlay as authority), ID allocation under lock, no resurrection, role/shortcut uniqueness, partial failure and concurrent chat/settings/provider/background refresh, stale server echo and revoked-scope/machine isolation regressions. Preserve existing settings and action behavior.

One upstream commit accounted for: held.

## Range 215: 2b4bcdd3…fc1c026a (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/2b4bcdd35cdb4ba316c5ec0e6b2b26783dbdaa34...fc1c026a365d5f88e52f46df581708a471a2878a)

### Excluded behavior

- [fc1c026a](https://github.com/pingdotgg/t3code/commit/fc1c026a365d5f88e52f46df581708a471a2878a) — HOLD multi-environment mobile guest links/workflows Labs and shared settings UI/writer changes across all 34 paths. Fork-public Boring sidebar, group color, Fold updates and Nitro Fast Worktree Checkout would be removed/replaced; missing held scoped settings writer and target helpers. Require explicit selected environments, per-target current capability/connect-account/policy checks, managed/offline/guest scope handling, dispatch revalidation, partial/refused writes, preserving public fork controls and held Captains. Shared deletion confirmation also held: misleading wider permanent deletion wording does not describe the fork's retained messages/answers and long tool input/output from before compaction (2d/size guard). Require precise retention wording and target-bound confirmation with cancel/revocation/scope change/offline tests. No source or translations changed.

One upstream commit accounted for: held.

## Range 216: fc1c026a…bf6b69ea (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/fc1c026a365d5f88e52f46df581708a471a2878a...bf6b69eaf8b1f7e5b588934a0e3a85a60df0eb3e)

### Integrated behavior

- [bf6b69ea](https://github.com/pingdotgg/t3code/commit/bf6b69eaf8b1f7e5b588934a0e3a85a60df0eb3e) — Display-only grouping of verified canonical public GitHub issues. Require tracker, row host, ASCII owner/repo, anchored HTTPS issues route, matching scope and string key, positive safe integer. Keep first original row, environment/project, order and saved-list/filter behavior. Other hosts/providers, malformed/mismatched rows, port, userinfo, escapes and opaque suffixes retain exact URL spelling.

### Excluded behavior

- HOLD blanket whole-URL lowercasing across providers and scopes; no cache, continuation, routing, action or permission changes.

One upstream commit accounted for: partial integration with explicit holds.

## Range 217: bf6b69ea…cf6b765b (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/bf6b69eaf8b1f7e5b588934a0e3a85a60df0eb3e...cf6b765b2df0cf5048486d39cf8769c5257920aa)

### Excluded behavior

- [cf6b765b](https://github.com/pingdotgg/t3code/commit/cf6b765b2df0cf5048486d39cf8769c5257920aa) — HOLD Nitro send-time worktree repository filtering as written. Existing helper distinguishes explicit empty/default and drops removed repositories when choices are known; choice query can expose cached prior rows on waiting/failure/offline, so upstream may silently discard valid selection from stale snapshot. Require authoritative successful nonwaiting same-environment/project repository result, only current nonreference worktree launch, unknown/loading/failed/offline preserves original, persisted draft/share/attachment and outbox rollback unchanged. Test removed/surviving/all removed/default, stale/same-ID cross-machine, local/reference/scratch, and enqueue failure. RN's existing path remains unchanged.

One upstream commit accounted for: held.

## Range 218: cf6b765b…6f294bf1 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/cf6b765b2df0cf5048486d39cf8769c5257920aa...6f294bf1bec1a133aabd5afc251421697998f495)

### Excluded behavior

- [6f294bf1](https://github.com/pingdotgg/t3code/commit/6f294bf1bec1a133aabd5afc251421697998f495) — HOLD 89 mobile clock format, project order, confirmation and native notification paths as mixed migration. RN upstream replaces fork ConversationListOptions/defaults, working-first and expansion persistence, new device-global project sort does not preserve #384 server-owned manual group/thread order. Native all-thread notification suppression depends on held native lifecycle; write/revoke/stale after confirmation and bulk permission semantics unproven. Separate clock PR requires validated persistence and reactive startup/hydration, all snooze/task/timezone/localized labels, no desktop/global effects. Separate ordering preserve existing fork device and server-owned ordering, cross-machine/offline/pinned/archived/restart both clients. Separate confirmations preserve secure defaults and revalidate per-thread scope/permission, cancel/bulk partial failure, native tests. No source, contracts, translations or native changes; fork-public controls and Captains hold maintained.

One upstream commit accounted for: held.

## Range 219: 6f294bf1…f952b376 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/6f294bf1bec1a133aabd5afc251421697998f495...f952b376331838f223443dec2754081c9f89a4de)

### Integrated behavior

- [f952b376](https://github.com/pingdotgg/t3code/commit/f952b376331838f223443dec2754081c9f89a4de) — Exact incomplete workspace text preview detection uses advertised response size (identity encoding only) with existing explicit immutable size; bounded prefix and cancel, unchanged one-retry/refresh authorization and same environment/resource/revision. Existing range parser contract unchanged. RN comment only, shared tests cover incomplete 200/206, complete bounded prefix, compressed/missing headers and abort. No new transport, URL, credentials or permissions.

One upstream commit accounted for: integrated.

## Range 220: f952b376…8345b428 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/f952b376331838f223443dec2754081c9f89a4de...8345b42844c43c35f750d66e7779070bd6422ead)

### Integrated behavior

- [8345b428](https://github.com/pingdotgg/t3code/commit/8345b42844c43c35f750d66e7779070bd6422ead) — Allow a single copied 1Password double quote pair around a valid op:// reference only when recognized provider accepts raw and rejects quoted, without CR/LF inside. Shared and web paths retain schema/provider validation; unsupported/unknown provider opaque identity and literal secret input unchanged. Synthetic tests only.

### Excluded behavior

- HOLD generic quote stripping for arbitrary providers/opaque references because unknown provider fallback accepts raw identity; no server credential execution, policy or permission changes.

One upstream commit accounted for: partial integration with explicit holds.

## Range 221: 8345b428…25bdd9a2 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/8345b42844c43c35f750d66e7779070bd6422ead...25bdd9a27087978e1c494c15f34ad64a4610aafc)

### Integrated behavior

- [25bdd9a2](https://github.com/pingdotgg/t3code/commit/25bdd9a27087978e1c494c15f34ad64a4610aafc) — Exact desktop preview annotation deselect refreshes controls only when first selection removed and style editor expanded; existing baseline restore, later selection unsaved input, last selection visibility and browser isolation unchanged. Real jsdom first and nonfirst removal via select/erase regression, baseline fails without fix. No native gesture, focus or permission changes.

One upstream commit accounted for: integrated.

## Range 222: 25bdd9a2…dfa2d46e (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/25bdd9a27087978e1c494c15f34ad64a4610aafc...dfa2d46eef4836422a2bc14cf47e78fd107dd78e)

### Integrated behavior

- [dfa2d46e](https://github.com/pingdotgg/t3code/commit/dfa2d46eef4836422a2bc14cf47e78fd107dd78e) — Exact Nitro project picker permits explicit All projects reset when selected project no longer appears and no groups selectable (existing reset handler, no automatic broadening). Shared scheduled-task timezone label collects split Hermes iOS GMT offset parts, preserving en-US formatter, UTC/DST and invalid handling; focused mock split GMT+1, UTC/invalid tests. Source branch checks for stale selection, no groups, and normal menu; native rendering not claimed.

### Excluded behavior

- HOLD remaining mobile scheduled-task editors, last-run navigation, external links, useGuardedDraft/useLeaveGuard global hold/reopen, cross-environment subscriptions and translations. Existing #402 exact environment/task identity and thread menus must remain; new links could replace dirty editor or surface cached unauthorized records without fresh scoped permission/session/generation checks. Require two-client dirty-edit cancellation/reopen, session and stale link handling, task revocation/offline/cross-machine, current run identity, deep link and native tests; no server or ownership changes.

One upstream commit accounted for: partial integration with explicit holds.

## Range 223: dfa2d46e…0937ede2 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/dfa2d46eef4836422a2bc14cf47e78fd107dd78e...0937ede2a8cff1104a1d82b218ed8ee1ac61208b)

### Excluded behavior

- [0937ede2](https://github.com/pingdotgg/t3code/commit/0937ede2a8cff1104a1d82b218ed8ee1ac61208b) — HOLD 54 mobile webhook delivery/signature migration paths; depends on held R222 navigation, R218 clock/UI and earlier scoped settings/Cloud Link. Delivery screens render headers/query/body/prompt and copy, acceptAnyOutcome: require current authorized environment/task/delivery identity, no stale cached payload after permission loss/disconnect, server redaction/no secret persistence. Signature draft global session mutation and rebase stored scheme+write-only secret need same task/env/revision checks, no stale secret across route; safe toggle off/on, whitespace semantics, revocation/concurrent edits, independent native links and mobile permission/secret retention tests. No unused helper/labels or broad changes. Preserve existing mobile task menus, scheduler, webhook/server rules and permission behavior.

- Obsolete comparison allowance: upstream renamed scheduledTaskForm.test.ts to packages/client-runtime/src/scheduledTaskSchedule.test.ts; the fork retains apps/mobile-nitro/src/features/settings/scheduledTaskForm.test.ts byte-identically (f8c2c1160a0c430d9f38fc0ebd18685e5a4fdc1e), now a fork-owned added path. Retire only the old 26-line comparison allowance, not the test or behavior; record the retained original test in the fork feature manifest as an explicit legacy coverage requirement.

One upstream commit accounted for: held.

## Range 224: 0937ede2…29b90c8f (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/0937ede2a8cff1104a1d82b218ed8ee1ac61208b...29b90c8ffe7d556bc9a8349db14072c807eb1533)

### Excluded behavior

- [29b90c8f](https://github.com/pingdotgg/t3code/commit/29b90c8ffe7d556bc9a8349db14072c807eb1533) — HOLD RemoteDelegation source/test. Required held a81ac923 prelaunch IdAllocator delegatedTaskNode lookup, taskReplayConflict and delegateLocks absent; fork determines local command ID after remote forwarding. Preserve existing remote namespace/session, replay event projection, peer forwarding and scope protections. Require immutable durable caller namespace/thread/command ID + destination environment/project/model/options/modes/isolation/task reservation, keyed lock before remote launch and recovery after forwarding before record; same-target retry no new launch, different-target/task/project/provider/options reject, concurrent/restart/missing projection/revoked link and permissions tests. No partial machine check without coherent replay identity.

One upstream commit accounted for: held.

## Range 225: 29b90c8f…3d4c83d9 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/29b90c8ffe7d556bc9a8349db14072c807eb1533...3d4c83d93896b1a3fa39a15ef1c4543e1f223e65)

### Excluded behavior

- [3d4c83d9](https://github.com/pingdotgg/t3code/commit/3d4c83d93896b1a3fa39a15ef1c4543e1f223e65) — HOLD both server delegated Scratch launch paths. Fork ThreadLaunchService has no admitChild API or scheduleRunPreparation reservation; delegateTask selects worktree for isolation, otherwise inherits shared parent workspace, no fresh Scratch child admission. Inferring from existing_worktree would suppress actual Git branch probe for existing/reused checkout. Preserve existing top-level Scratch optimization 3685215c and source behavior. Need explicit fresh Scratch allocation provenance owned by same project/thread/command receipt, confinement/atomic claim, dedup and retry, shared/worktree/remote distinction and current caller/project/instance/policy guards. Tests genuine existing Git worktree probes, fresh Scratch child skips, retry after Git init probes, duplicate/reused receipt, wrong project/remote, stop/interruption and revoked provider/permission.

One upstream commit accounted for: held.

## Range 226: 3d4c83d9…67364a9d (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/3d4c83d93896b1a3fa39a15ef1c4543e1f223e65...67364a9d0ce477b625a23b5d4982b1bcbb8a3744)

### Integrated behavior

- [67364a9d](https://github.com/pingdotgg/t3code/commit/67364a9d0ce477b625a23b5d4982b1bcbb8a3744) — Exact one-line Nitro forge-media attachment identity includes URL so changed attachment at same positional ID remounts preview and resets stale knownKind detection/player. Existing fork markup parsing, environment/location, asset/proxy authority, URL resolution and gallery behavior unchanged. No claim of native gesture/render proof or broader same-URL environment-cache change.

One upstream commit accounted for: integrated.

## Range 227: 67364a9d…92dec959 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/67364a9d0ce477b625a23b5d4982b1bcbb8a3744...92dec9590e664bc31f91f0127896241186e66152)

### Integrated behavior

- [92dec959](https://github.com/pingdotgg/t3code/commit/92dec9590e664bc31f91f0127896241186e66152) — Narrow local create_threads replay prompt-conflict check with existing stable per-session/index message and dispatch command IDs. Compare retained immutable receipt message.updated event for matching ID before fallback dispatch; omitted prompt conflicts if fallback accepted; compare captured replay dispatch result before parent recording. Preserve intentional empty→first prompt activation, target rechecks, direct dispatch, runtime/interaction permission limits, current group/run selection and original session scope. Regression both provider branches tests exact retry, changed/omitted prompt refusal, no new run/message; initial prompted and empty-then-prompt cases.

### Excluded behavior

- HOLD broader upstream besideLinkedLaunches/run-replay selection and durable full-request conflict assumptions; pruned events deliberately may replay without proof and batches are not atomic across earlier indices. No remote delegation or held lifecycle change.

One upstream commit accounted for: partial integration with explicit holds.

## Range 228: 92dec959…49b41bb7 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/92dec9590e664bc31f91f0127896241186e66152...49b41bb7e33473db18c93732b3df6b778ee13e5d)

### Integrated behavior

- [49b41bb7](https://github.com/pingdotgg/t3code/commit/49b41bb7e33473db18c93732b3df6b778ee13e5d) — Exact web Button icon variants and ThreadDetailsControl icon/secondary mark icon-only and avoid hover scale prepromotion; preserve active scale, text hover, popup/disabled gates, aria, touch targets, fork styling and handlers. Fractional zoom computed style regression covers icon versus text versus popup; no physical pixel/device claim.

One upstream commit accounted for: integrated.

## Range 229: 49b41bb7…b09e0913 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/49b41bb7e33473db18c93732b3df6b778ee13e5d...b09e0913746ae9333dc2eb12af08f0890e058a0a)

### Integrated behavior

- [b09e0913](https://github.com/pingdotgg/t3code/commit/b09e0913746ae9333dc2eb12af08f0890e058a0a) — Nitro thread-file parser preserves one raw leading empty path segment for POSIX absolute file URLs, only nonempty decoded safe segments without slash/backslash/control or dot traversal; prevent triple slash/UNC and malformed encoding from producing a new absolute target. Existing relative, encoded absolute and Windows paths remain exact; parse once, host allowlist and environment/thread identity unchanged; invalid new routes fall back to thread as before. Focused actual parser tests cover spaces/Unicode/%25/%23, same thread other env, malformed/traversal/control, exact host/port/userinfo refusal and unsupported draft route. Preserve existing FileScreen read access and server resource authorization.

### Excluded behavior

- HOLD RN generic raw absolute URL rewrite/subscription migration: fork uses raw launch identity/Android notification consumption and Android-only subscribe, upstream broad regex accepts arbitrary schemes/hosts and changes native initial/warm listener semantics. Require exact allowed prefix/same scoped path normalization only after raw identity checks, native Android/iOS cold/warm exactly-once and draft identity tests; no new filesystem authority or machine-aware reference/citation changes.

One upstream commit accounted for: partial integration with explicit holds.

## Range 230: b09e0913…5dd9e515 (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/b09e0913746ae9333dc2eb12af08f0890e058a0a...5dd9e515901942ff0c1a0416d90ad169db02ed4b)

### Integrated behavior

- [5dd9e515](https://github.com/pingdotgg/t3code/commit/5dd9e515901942ff0c1a0416d90ad169db02ed4b) — Exact OpenCode file metadata and search-root edge whitespace preservation with three shared wire codec fields using existing NonBlankString. Keep blank names rejected, ordinary rename unchanged, literal paths resolved as originally supplied, prior fork timeout classification and grammar/citation limits unchanged. Actual codec roundtrip of spaced paths and rename, blank-path rejection/fallback and ordinary rename tests. No new file access, authority, adapter or parser grammar changes.

One upstream commit accounted for: integrated.

## Range 231: 5dd9e515…c533128b (1 upstream commit)

[Upstream range](https://github.com/pingdotgg/t3code/compare/5dd9e515901942ff0c1a0416d90ad169db02ed4b...c533128bc909702724adbe23c0b065b8b7ef3957)

### Integrated behavior

- [c533128b](https://github.com/pingdotgg/t3code/commit/c533128bc909702724adbe23c0b065b8b7ef3957) — Scoped startup recovery of a deleted child with still-active app-owned task on a live parent. Exact candidate-only SQL extension preserves project filters and other recovery categories. Fork adapts internal recovery to canonical thread record (public shell hides deleted children) and checks deleted child's live parent within existing parent dispatch lock; existing finalizer lineage, ownership, result and delivery dedup guards unchanged. Derive inactive nested work only for deleted child's progress in the existing held-message reader, without mutating actual nested records or changing live child progress. Actual Node26 runtime tests cover nested live task stays running, deleted child candidate, active live parent becomes cancelled once, repeat recovery exact subagents/messages/transfers, deleted parent excluded and unchanged. No public visibility, permission, scope or other run/queue/continuation changes.

### Excluded behavior

- HOLD upstream limited-run/readDelegatedWaitState continuation reshaping; fork retains existing held-message and bounded/full child control fallback, ownership, current result and delivery lifecycle.

One upstream commit accounted for: partial integration with explicit holds.

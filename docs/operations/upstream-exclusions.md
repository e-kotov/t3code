# Upstream integration exclusions

This ledger records selective, history-preserving upstream integrations in this fork. An upstream commit in the history does not necessarily mean every behavior in that commit is present. For each range, keep the integrated behavior and remaining exclusions separate; revisit excluded behavior with the listed compatibility and regression checks. Do not assume a later merge will restore an excluded change.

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

import { RegistryContext, useAtomValue } from "@effect/atom-react";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { T3UIKit } from "app-t3uikit";
import { msg } from "gt-i18n";
import { Platform } from "nitro-ui-core";
import { renderRoot, Text, TextInput, ViewController } from "nitro-ui-renderer";
import { useMemo, useState, useSyncExternalStore } from "react";

import { m as mNow, useMessages } from "../../i18n/messages.ts";
import {
  activeNavigationRouteAtom,
  openAppLink,
  openNewChatWithDraft,
} from "../../navigation/rootNavigation.ts";
import { t3Platform, toArrayBuffer } from "../../platform/native.ts";
import {
  addSharedAttachmentFiles,
  readDraftAttachments,
  flushSharedDraftFiles,
  loadSharedDraftFiles,
} from "../../state/composerAttachments.ts";
import {
  flushComposerDrafts,
  readComposerDraft,
  waitForComposerDraftsLoaded,
} from "../../state/composerDrafts.ts";
import { environmentCatalog } from "../../state/environments.ts";
import { rememberSharedNewChat } from "../../state/forkSharedNewChat.ts";
import {
  beginNewChat,
  newChatDraftAtom,
  newChatSent,
  restoreSharedNewChat,
} from "../../state/newChat.ts";
import { appAtomRegistry } from "../../state/registry.ts";
import { environmentProjects, environmentThreadShells } from "../../state/threads.ts";
import { GroupedSection } from "../../ui/Grouped.tsx";
import { Pressable } from "../../ui/Pressable.tsx";
import { ScrollPage } from "../../ui/ScrollPage.tsx";
import { useTheme } from "../../ui/theme.ts";
import { showAlert, showToast } from "../../ui/uikit.ts";
import { queueComposerDraft } from "../thread/Composer.tsx";
import { globalVoiceSession } from "../voice/voiceSession.ts";
import {
  decodeForkPendingShare,
  filterForkShareThreads,
  type ForkNewShareTarget,
  type ForkShareDestination,
  type ForkShareSnapshot,
  type ForkShareThread,
  makeForkShareController,
  mergeSharedTextOnce,
} from "./forkShareDestinations.ts";
import {
  incomingShareFingerprint,
  mergeSharedText,
  parseIncomingSharePayloads,
  type ParsedIncomingShare,
} from "./incomingShareModel.ts";

const PENDING_FILE = "fork-share-pending.json";
const MAX_LISTED = 60;

const refOf = (destination: ForkShareDestination): ScopedThreadRef => ({
  environmentId: EnvironmentId.make(destination.environmentId),
  threadId: ThreadId.make(destination.threadId),
});

function sharedAttachmentPrefix(key: string, fingerprint: string): string {
  const encoded = new TextEncoder().encode(JSON.stringify([key, fingerprint]));
  const digest = new Uint8Array(t3Platform().digest("SHA-256", toArrayBuffer(encoded)));
  const hex = Array.from(digest, (byte) => byte.toString(16).padStart(2, "0")).join("");
  return `share_${hex}_`;
}

async function applyShare(
  share: ParsedIncomingShare,
  target: ScopedThreadRef,
  resumed = false,
): Promise<void> {
  await Promise.all([waitForComposerDraftsLoaded(), loadSharedDraftFiles()]);
  const key = `${target.environmentId}:${target.threadId}`;
  globalVoiceSession.cancelPendingSend(key);
  if (share.text) {
    const merge = resumed ? mergeSharedTextOnce : mergeSharedText;
    queueComposerDraft(target, merge(readComposerDraft(key).text, share.text));
  }
  if (share.fileURLs.length > 0) {
    const prefix = sharedAttachmentPrefix(key, share.fingerprint);
    const warnings = new Set<string>();
    for (const [index, fileURL] of share.fileURLs.entries()) {
      const imported = await addSharedAttachmentFiles({
        key,
        environmentId: target.environmentId,
        fileURLs: [fileURL],
        attachmentId: `${prefix}${index}`,
      });
      for (const warning of imported.warnings) warnings.add(warning);
    }
    if (warnings.size > 0) {
      void showAlert(mNow(msg("Some shared content was skipped")), [...warnings].join("\n"));
    }
  }
  await Promise.all([flushComposerDrafts(true), flushSharedDraftFiles()]);
}

export function restoreAndroidSharedDraftFiles(): void {
  if (Platform.OS === "android") void loadSharedDraftFiles().catch(() => undefined);
}

let native: T3UIKit | undefined;
let sheet: ViewController | undefined;
let presented = false;
let hideWaiting: (() => void) | undefined;
const uikit = () => (native ??= new T3UIKit());

const controller = makeForkShareController({
  readPending: () =>
    t3Platform()
      .readCacheFile(PENDING_FILE)
      .catch(() => undefined)
      .then(decodeForkPendingShare),
  writePending: (pending) =>
    t3Platform().writeCacheFile(PENDING_FILE, pending === null ? "" : JSON.stringify(pending)),
  currentThread: () => {
    const route = appAtomRegistry.get(activeNavigationRouteAtom);
    return route.name === "Thread" ? route.threadRef : null;
  },
  validate: (destination) => {
    if (destination.newChat !== undefined) return null;
    const shell = appAtomRegistry.get(environmentThreadShells.threadShellAtom(refOf(destination)));
    return shell == null || shell.archivedAt !== null
      ? mNow(msg("That conversation is unavailable. Reconnect to its server and try again."))
      : null;
  },
  moveBlockReason: async (share, destination) => {
    await Promise.all([waitForComposerDraftsLoaded(), loadSharedDraftFiles()]);
    const key = `${destination.environmentId}:${destination.threadId}`;
    const text = share.text.trim();
    const prefix =
      share.fileURLs.length === 0 ? null : sharedAttachmentPrefix(key, share.fingerprint);
    if (
      (text === "" || !readComposerDraft(key).text.includes(text)) &&
      (prefix === null || !readDraftAttachments(key).some(({ id }) => id.startsWith(prefix)))
    ) {
      return null;
    }
    return mNow(
      msg(
        "Some content is already in this draft. Finish the import here, or clear that content before choosing another conversation.",
      ),
    );
  },
  apply: async (share, destination, resumed) => {
    const ref = refOf(destination);
    await applyShare(share, ref, resumed);
    if (destination.newChat !== undefined) {
      const projectId = destination.newChat.projectId;
      await rememberSharedNewChat(ref, projectId === null ? null : ProjectId.make(projectId));
    }
  },
  newChatDestination: (target) => {
    beginNewChat();
    const draft = appAtomRegistry.get(newChatDraftAtom);
    return draft === null
      ? null
      : {
          environmentId: target.environmentId,
          threadId: draft.threadId,
          newChat: { projectId: target.projectId },
        };
  },
  release: async (share) => {
    const platform = t3Platform();
    await Promise.all(
      share.allFileURIs.map((uri) => platform.removeFileAtUri(uri).catch(() => undefined)),
    );
    try {
      if (incomingShareFingerprint(platform.getIncomingSharePayloads()) === share.fingerprint) {
        platform.clearIncomingSharePayloads();
      }
    } catch {}
  },
  nextShare: () => parseIncomingSharePayloads(t3Platform().getIncomingSharePayloads()),
  openDestination: (destination) => {
    if (destination.newChat === undefined) {
      openAppLink({ kind: "thread", ...destination });
      return;
    }
    const projectId = destination.newChat.projectId;
    restoreSharedNewChat(refOf(destination), projectId === null ? null : ProjectId.make(projectId));
    openNewChatWithDraft();
  },
  showSheet: () => {
    hideWaiting?.();
    hideWaiting = undefined;
    if (sheet === undefined) {
      sheet = new ViewController();
      renderRoot(
        <RegistryContext.Provider value={appAtomRegistry}>
          <ShareChooserHost />
        </RegistryContext.Provider>,
        sheet,
      );
    }
    if (presented) return;
    presented = true;
    uikit().presentSheet(
      sheet,
      mNow(msg("Share to conversation")),
      "",
      () => {},
      () => {
        presented = false;
        controller.close();
      },
    );
  },
  hideSheet: () => {
    hideWaiting?.();
    hideWaiting = undefined;
    if (!presented) return;
    presented = false;
    uikit().dismissSheet();
  },
  showWaiting: () => {
    hideWaiting?.();
    hideWaiting = showToast({
      message: mNow(msg("Shared content waiting")),
      actionTitle: mNow(msg("Continue")),
      onAction: () => controller.reopen(),
      onDismiss: () => {},
    });
  },
  errorText: (error) =>
    error instanceof Error && error.message
      ? error.message
      : mNow(msg("The shared content could not be saved.")),
  noServerText: () => mNow(msg("Connect to a server to start a new conversation.")),
});

export function usePendingAndroidShare(): boolean {
  return useSyncExternalStore(controller.subscribe, () => controller.getSnapshot() !== null);
}

export function reopenPendingAndroidShare(): void {
  controller.reopen();
}

let awaitingCatalog: ParsedIncomingShare | null = null;
let stopCatalog: (() => void) | null = null;

/**
 * Android's share chooser: an existing conversation found by search, the open one, or a new
 * one. The native share is acknowledged only once its content is in a draft, so a closed chooser
 * or an interrupted import can be resumed, retried, moved to another conversation or discarded.
 */
export async function forkOfferIncomingShare(share: ParsedIncomingShare): Promise<boolean> {
  if (Platform.OS !== "android") return false;
  const draft = appAtomRegistry.get(newChatDraftAtom);
  if (draft !== null) await newChatSent(draft.threadId);
  if (appAtomRegistry.get(environmentCatalog.catalogValueAtom).isReady) {
    await controller.offer(share);
    return true;
  }
  awaitingCatalog = share;
  stopCatalog ??= appAtomRegistry.subscribe(environmentCatalog.catalogValueAtom, (catalog) => {
    if (!catalog.isReady || awaitingCatalog === null) return;
    const waiting = awaitingCatalog;
    awaitingCatalog = null;
    stopCatalog?.();
    stopCatalog = null;
    void controller.offer(waiting);
  });
  return true;
}

function ShareChooserHost() {
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  if (snapshot === null) return null;
  return <ShareChooser key={snapshot.share.fingerprint} snapshot={snapshot} />;
}

function useShareThreads(): ReadonlyArray<ForkShareThread> {
  const shells = useAtomValue(environmentThreadShells.visibleThreadShellsAtom);
  const projects = useAtomValue(environmentProjects.projectsAtom);
  const catalog = useAtomValue(environmentCatalog.catalogValueAtom);
  return useMemo(() => {
    const projectNames = new Map(
      projects.map((project) => [`${project.environmentId}:${project.id}`, project.title]),
    );
    return shells
      .filter(
        (shell) => shell.archivedAt === null && shell.lineage.relationshipToParent !== "subagent",
      )
      .map((shell) => ({
        environmentId: shell.environmentId,
        threadId: shell.id,
        title: shell.title,
        updatedAt: shell.updatedAt,
        projectName: projectNames.get(`${shell.environmentId}:${shell.projectId}`) ?? "",
        environmentName: catalog.entries.get(shell.environmentId)?.target.label ?? "",
      }));
  }, [shells, projects, catalog]);
}

function ChoiceRow(props: {
  readonly title: string;
  readonly detail?: string;
  readonly tone?: "danger";
  readonly onPress: () => void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={props.onPress}
      layout={{ gap: 2, minHeight: 50, padding: 12, paddingLeft: 16, justifyContent: "center" }}
    >
      <Text
        fontSize={16}
        color={props.tone === "danger" ? theme.danger : theme.foreground}
        numberOfLines={1}
      >
        {props.title}
      </Text>
      {props.detail ? (
        <Text fontSize={13} color={theme.muted} numberOfLines={1}>
          {props.detail}
        </Text>
      ) : null}
    </Pressable>
  );
}

function shareSummary(share: ParsedIncomingShare, m: ReturnType<typeof useMessages>): string {
  const names = share.allFileURIs.map((uri) => {
    const name = uri.split(/[\\/]/).pop() ?? uri;
    try {
      return decodeURIComponent(name);
    } catch {
      return name;
    }
  });
  const text = share.text.length > 160 ? `${share.text.slice(0, 160)}…` : share.text;
  return [text, names.join(", ")].filter(Boolean).join("\n") || m(msg("Shared text"));
}

function ShareNewConversationTargets(props: {
  readonly onSelect: (target: ForkNewShareTarget) => void;
  readonly onBack: () => void;
}) {
  const m = useMessages();
  const catalog = useAtomValue(environmentCatalog.catalogValueAtom);
  const projects = useAtomValue(environmentProjects.projectsAtom);
  return (
    <>
      {Array.from(catalog.entries.values())
        .filter((entry) => entry.enabled)
        .map(({ target }) => (
          <GroupedSection key={target.environmentId} title={target.label}>
            <ChoiceRow
              title={m(msg("New conversation"))}
              onPress={() =>
                props.onSelect({ environmentId: target.environmentId, projectId: null })
              }
            />
            {projects
              .filter(
                (project) =>
                  project.environmentId === target.environmentId && project.archivedAt == null,
              )
              .map((project) => (
                <ChoiceRow
                  key={project.id}
                  title={project.title}
                  onPress={() =>
                    props.onSelect({ environmentId: target.environmentId, projectId: project.id })
                  }
                />
              ))}
          </GroupedSection>
        ))}
      <GroupedSection>
        <ChoiceRow title={m(msg("Back"))} onPress={props.onBack} />
      </GroupedSection>
    </>
  );
}

function ShareChooser(props: { readonly snapshot: ForkShareSnapshot }) {
  const theme = useTheme();
  const m = useMessages();
  const threads = useShareThreads();
  const [query, setQuery] = useState("");
  const [pickingNewTarget, setPickingNewTarget] = useState(false);
  const { snapshot } = props;
  const label = (destination: ForkShareDestination) =>
    destination.newChat !== undefined
      ? m(msg("New conversation"))
      : threads.find(
          (thread) =>
            thread.environmentId === destination.environmentId &&
            thread.threadId === destination.threadId,
        )?.title || m(msg("Untitled conversation"));
  const matches = filterForkShareThreads(threads, query).slice(0, MAX_LISTED);

  return (
    <ScrollPage
      gap={16}
      paddingTop={16}
      paddingBottom={24}
      paddingHorizontal={20}
      background={theme.sheet}
    >
      <Text fontSize={14} color={theme.secondary} numberOfLines={4}>
        {shareSummary(snapshot.share, m)}
      </Text>
      <Text fontSize={13} color={theme.muted}>
        {m(msg("Choose a draft. Nothing is sent automatically."))}
      </Text>
      {snapshot.error === null ? null : (
        <Text fontSize={14} color={theme.danger}>
          {snapshot.error}
        </Text>
      )}
      {snapshot.busy ? (
        <Text fontSize={15} color={theme.secondary}>
          {m(msg("Attaching shared content…"))}
        </Text>
      ) : snapshot.reserved !== null ? (
        <GroupedSection
          footer={m(msg("This share is reserved for the conversation selected earlier."))}
        >
          <ChoiceRow
            title={m(msg("Retry import"))}
            detail={label(snapshot.reserved)}
            onPress={() => void controller.retry()}
          />
          <ChoiceRow
            title={m(msg("Choose another conversation"))}
            onPress={() => void controller.move()}
          />
        </GroupedSection>
      ) : pickingNewTarget ? (
        <ShareNewConversationTargets
          onSelect={(target) => void controller.newChat(target)}
          onBack={() => setPickingNewTarget(false)}
        />
      ) : (
        <>
          <GroupedSection>
            {snapshot.current === null ? null : (
              <ChoiceRow
                title={m(msg("Current conversation"))}
                detail={label(snapshot.current)}
                onPress={() => void controller.choose(snapshot.current!)}
              />
            )}
            <ChoiceRow
              title={m(msg("New conversation"))}
              onPress={() => setPickingNewTarget(true)}
            />
          </GroupedSection>
          <TextInput
            defaultValue=""
            placeholder={m(msg("Find existing conversation"))}
            onTextChanged={(change) => setQuery(change.text)}
          />
          {matches.length === 0 ? (
            <Text fontSize={13} color={theme.muted}>
              {m(
                msg("No matching conversations. Connect to the server to load its conversations."),
              )}
            </Text>
          ) : (
            <GroupedSection>
              {matches.map((thread) => (
                <ChoiceRow
                  key={`${thread.environmentId}:${thread.threadId}`}
                  title={thread.title || m(msg("Untitled conversation"))}
                  detail={[thread.projectName, thread.environmentName].filter(Boolean).join(" · ")}
                  onPress={() => void controller.choose(thread)}
                />
              ))}
            </GroupedSection>
          )}
        </>
      )}
      {snapshot.busy ? null : (
        <GroupedSection>
          <ChoiceRow
            title={m(msg("Discard share"))}
            tone="danger"
            onPress={() => void controller.discard()}
          />
        </GroupedSection>
      )}
    </ScrollPage>
  );
}

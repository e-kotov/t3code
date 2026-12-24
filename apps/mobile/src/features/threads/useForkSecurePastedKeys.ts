import {
  pastedSecretNameProblem,
  pastedSecretReference,
  pastedSecretReferenceFiles,
  pastedSecretsInEdit,
  uniquePastedSecretName,
} from "@t3tools/client-runtime/secret-request";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { useGT } from "gt-react-native";
import { useLayoutEffect, useMemo, useRef, useState } from "react";

import type { ComposerEditorProps } from "../../components/ComposerEditor";
import * as Dialog from "../../components/ui/Dialog";
import { rootNavigationRef } from "../../lib/rootNavigation";
import { serverEnvironment } from "../../state/server";
import {
  getComposerDraftSnapshot,
  insertComposerDraftText,
  rememberComposerDraftSelection,
} from "../../state/use-composer-drafts";
import { useAtomCommand } from "../../state/use-atom-command";
import {
  approveOrdinaryPaste,
  safePrivatePasteAlias,
  securePasteStillCurrent,
} from "./forkSecurePasteLogic";
import { fillPendingSecretRequest } from "./SecretRequestCard";
import { watchShownPage } from "./threadForkNavigation";

type Paste = NonNullable<ReturnType<typeof pastedSecretsInEdit>>;

export function useSecurePastedKeys(input: {
  readonly environmentId: EnvironmentId;
  readonly threadId: ThreadId;
  readonly draftKey: string;
  readonly scope: string;
  readonly hidden: boolean;
  readonly readResetGeneration: () => number;
  readonly onQuarantine: () => void;
  readonly restoreFocus: () => void;
  readonly ownsActiveDraft: () => boolean;
  readonly canStore: boolean;
  readonly canFill: boolean;
}) {
  const gt = useGT();
  const storeKey = useAtomCommand(serverEnvironment.storePastedSecret, {
    label: "store pasted secret",
    reportFailure: false,
    reportDefect: false,
  });
  const [awaitingOwner, setAwaitingOwner] = useState<object | null>(null);
  const [generation, setGeneration] = useState(0);
  const currentGeneration = useRef(0);
  const revision = useRef(0);
  const pending = useRef<(() => void) | null>(null);
  const scope = useRef<object | null>(null);
  const { scope: ownerKey, hidden, canStore, canFill } = input;
  const ownerToken = useMemo(
    () => ({ ownerKey, hidden, canStore, canFill }),
    [ownerKey, hidden, canStore, canFill],
  );
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- retires the native dialog transaction when the owning draft or its permissions change
  useLayoutEffect(() => {
    scope.current = ownerToken;
    return () => {
      scope.current = null;
      pending.current?.();
    };
  }, [ownerToken]);

  // React Native has already accepted an inline paste before emitting onChangeText.
  // Replace that native editor, including its undo buffer, rather than only changing its value.
  const offer = (
    paste: Paste,
    previous: string,
    previousEnd: number,
    asText: () => void,
    retiresEditor: boolean,
  ) => {
    if (pending.current || !scope.current || input.hidden || !input.ownsActiveDraft()) return;
    if (getComposerDraftSnapshot(input.draftKey).text !== previous) return;
    revision.current += 1;
    input.onQuarantine();
    if (retiresEditor) {
      currentGeneration.current += 1;
      setGeneration(currentGeneration.current);
    }

    const resetGeneration = input.readResetGeneration();
    const owner = scope.current;
    const onPage = watchShownPage();
    let unsubscribe: (() => void) | undefined;
    const done = () => {
      if (pending.current !== done) return;
      pending.current = null;
      unsubscribe?.();
      if (scope.current !== null) setAwaitingOwner(null);
      if (!retiresEditor) return;
      const settledRevision = revision.current;
      requestAnimationFrame(() => {
        if (
          scope.current === owner &&
          input.ownsActiveDraft() &&
          pending.current === null &&
          onPage() &&
          revision.current === settledRevision &&
          input.readResetGeneration() === resetGeneration
        )
          input.restoreFocus();
      });
    };
    const valid = () =>
      securePasteStillCurrent({
        pending: pending.current === done,
        ownsDraft: input.ownsActiveDraft(),
        sameOwner: scope.current === owner,
        samePage: onPage(),
        capturedReset: resetGeneration,
        currentReset: input.readResetGeneration(),
        previous,
        current: getComposerDraftSnapshot(input.draftKey).text,
      });
    pending.current = done;
    setAwaitingOwner(owner);
    unsubscribe = rootNavigationRef.addListener("state", () => {
      if (!onPage()) done();
    });

    const [only] = paste.secrets;
    if (
      valid() &&
      input.canFill &&
      only !== undefined &&
      paste.secrets.length === 1 &&
      paste.text === "" &&
      fillPendingSecretRequest(input.environmentId, input.threadId, only.value)
    ) {
      done();
      return;
    }

    const secure = async () => {
      const taken = new Set(pastedSecretReferenceFiles(previous).map((ref) => ref.name));
      const references: string[] = [];
      let failed = false;
      for (const secret of paste.secrets) {
        if (!valid()) return;
        try {
          const result = await storeKey({
            environmentId: input.environmentId,
            input: { threadId: input.threadId, value: secret.value },
          });
          if (result._tag === "Success") {
            // An assignment label can itself be another credential. Never put it in a reference.
            const name = uniquePastedSecretName(
              safePrivatePasteAlias(
                secret.name,
                paste.secrets.map((entry) => entry.value),
                (name) => pastedSecretNameProblem(name, []) === null,
              ),
              taken,
            );
            taken.add(name);
            references.push(pastedSecretReference(name, result.value.file));
          } else {
            failed = true;
          }
        } catch {
          failed = true;
        }
      }
      if (!valid()) return;
      const body = paste.text;
      const before = body.length > 0 ? body.at(-1) : previous[paste.start - 1];
      const prefix = before !== undefined && !/\s/u.test(before) ? " " : "";
      const tail = references.length > 0 ? `${prefix}${references.join(" ")} ` : "";
      insertComposerDraftText(input.draftKey, body + tail, {
        text: previous,
        start: paste.start,
        end: previousEnd,
      });
      if (failed) Dialog.alert(gt`Could not save the secret. Try again.`);
    };

    const choices: Parameters<typeof Dialog.alert>[2] = [
      { text: gt`Cancel`, style: "cancel", onPress: done },
      {
        text: gt`Paste as text`,
        onPress: () => approveOrdinaryPaste(valid, done, asText),
      },
    ];
    if (input.canStore) {
      choices.push({ text: gt`Save privately`, onPress: () => void secure().finally(done) });
    }
    Dialog.alert(
      gt`API key detected`,
      input.canStore
        ? gt`Save keys outside chat. Your agent can read saved keys for 24 hours.`
        : gt`Private storage is unavailable. Paste as text only if you want the key in this draft.`,
      choices,
      { cancelable: true, onDismiss: done },
    );
  };

  const acceptsEditorEvent = () =>
    !input.hidden && generation === currentGeneration.current && pending.current === null;
  const interceptExplicitPaste = (
    previous: string,
    start: number,
    end: number,
    text: string,
    asText: () => void,
  ) => {
    const paste = pastedSecretsInEdit("", text);
    if (!paste) return false;
    offer(
      { ...paste, start, text: text.slice(0, paste.start) + paste.text + text.slice(paste.end) },
      previous,
      end,
      asText,
      false,
    );
    return true;
  };

  return {
    generation,
    readRevision: () => revision.current,
    canContinue: (stamp: number) => stamp === revision.current && pending.current === null,
    guardFocus: (callback: () => void) => () => {
      if (!input.hidden && generation === currentGeneration.current) callback();
    },
    awaitingDecision: awaitingOwner === ownerToken,
    // Any callbacks queued by a retired native editor are inert, even after the dialog closes.
    acceptsEditorEvent,
    isPending: () => pending.current !== null,
    interceptEdit(previous: string, next: string, asText: (caret: number) => void) {
      const paste = pastedSecretsInEdit(previous, next);
      if (!paste) return false;
      offer(
        paste,
        previous,
        paste.end + previous.length - next.length,
        () => asText(paste.end),
        true,
      );
      return true;
    },
    interceptExplicitPaste,
    guardNativePaste:
      (acceptsDraft: () => boolean) =>
      (acceptPaste: (paste: EditorPaste) => void) =>
      (paste: EditorPaste) => {
        if (!acceptsDraft() || !acceptsEditorEvent()) return;
        if (
          !interceptExplicitPaste(
            paste.value,
            paste.selection.start,
            paste.selection.end,
            paste.text,
            () => acceptPaste(paste),
          )
        ) {
          acceptPaste(paste);
        }
      },
  };
}

type EditorPaste = Parameters<NonNullable<ComposerEditorProps["onPasteText"]>>[0];

/** Adapt the native event paths without duplicating composer draft or attachment behavior. */
export function forkSecurePasteEditorGuards(
  gate: ReturnType<typeof useSecurePastedKeys>,
  draftKey: string,
  acceptsDraft: () => boolean,
  change: ComposerEditorProps["onChangeText"],
  select: NonNullable<ComposerEditorProps["onSelectionChange"]>,
  recordKey: () => void,
): Pick<ComposerEditorProps, "acceptEditorTextEdit" | "acceptContextPaste"> {
  return {
    acceptEditorTextEdit(text) {
      recordKey();
      return (
        acceptsDraft() &&
        gate.acceptsEditorEvent() &&
        !gate.interceptEdit(getComposerDraftSnapshot(draftKey).text, text, (caret) => {
          change(text);
          const selection = { start: caret, end: caret };
          rememberComposerDraftSelection(draftKey, text, selection);
          select(selection);
        })
      );
    },
    acceptContextPaste(clipboard) {
      return (
        acceptsDraft() &&
        gate.acceptsEditorEvent() &&
        !gate.interceptExplicitPaste(
          clipboard.value,
          clipboard.selection.start,
          clipboard.selection.end,
          clipboard.text,
          () =>
            insertComposerDraftText(draftKey, clipboard.text, {
              text: clipboard.value,
              ...clipboard.selection,
            }),
        )
      );
    },
  };
}

import {
  pastedSecretNameProblem,
  pastedSecretReference,
  pastedSecretReferenceFiles,
  pastedSecretsInEdit,
  uniquePastedSecretName,
} from "@t3tools/client-runtime/secret-request";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useGT } from "gt-react-native";
import { useLayoutEffect, useRef, useState } from "react";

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
  const [awaitingDecision, setAwaitingDecision] = useState(false);
  const [generation, setGeneration] = useState(0);
  const currentGeneration = useRef(0);
  const revision = useRef(0);
  const pending = useRef<(() => void) | null>(null);
  const scope = useRef<object | null>(null);
  useLayoutEffect(() => {
    scope.current = {};
    setAwaitingDecision(false);
    return () => {
      scope.current = null;
      pending.current?.();
    };
  }, [input.scope, input.hidden, input.canStore, input.canFill]);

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
      if (scope.current !== null) setAwaitingDecision(false);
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
      pending.current === done &&
      input.ownsActiveDraft() &&
      scope.current === owner &&
      onPage() &&
      input.readResetGeneration() === resetGeneration &&
      getComposerDraftSnapshot(input.draftKey).text === previous;
    pending.current = done;
    setAwaitingDecision(true);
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
            const alias = secret.name.toLowerCase();
            const credentialAlias =
              pastedSecretNameProblem(secret.name, []) !== null ||
              paste.secrets.some((entry) => alias.includes(entry.value.toLowerCase()));
            const name = uniquePastedSecretName(credentialAlias ? "API_KEY" : secret.name, taken);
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
        onPress: () => {
          const canPaste = valid();
          done();
          if (canPaste) asText();
        },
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

  return {
    generation,
    readRevision: () => revision.current,
    canContinue: (stamp: number) => stamp === revision.current && pending.current === null,
    guardFocus: (callback: () => void) => () => {
      if (!input.hidden && generation === currentGeneration.current) callback();
    },
    awaitingDecision,
    // Any callbacks queued by a retired native editor are inert, even after the dialog closes.
    acceptsEditorEvent: () =>
      !input.hidden && generation === currentGeneration.current && pending.current === null,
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
    interceptExplicitPaste(
      previous: string,
      start: number,
      end: number,
      text: string,
      asText: () => void,
    ) {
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
    },
    deferNativePaste(
      paste: EditorPaste,
      acceptsDraft: () => boolean,
      acceptPaste: () => void,
    ): boolean {
      return (
        !acceptsDraft() ||
        !this.acceptsEditorEvent() ||
        this.interceptExplicitPaste(
          paste.value,
          paste.selection.start,
          paste.selection.end,
          paste.text,
          acceptPaste,
        )
      );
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

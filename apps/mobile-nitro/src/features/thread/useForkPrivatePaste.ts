import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { PROVIDER_SEND_TURN_MAX_INPUT_CHARS } from "@t3tools/contracts/chatAttachment";
import {
  detectPastedSecret,
  type pastedSecretsInEdit,
} from "@t3tools/client-runtime/secret-request";
import { msg } from "gt-i18n";

import { m } from "../../i18n/messages.ts";
import { copyText } from "../../platform/native.ts";
import { showAlert } from "../../ui/uikit.ts";
import { type ComposerEditorHandle } from "../../ui/ComposerEditor.tsx";
import { fillPendingSecretRequest } from "./AgentRequestCards.tsx";
import { confirmSecurePaste, storePastedKeys } from "./composerSecret.ts";
import {
  privatePasteFits,
  privatePasteResult,
  safePrivatePasteAliases,
} from "./forkPrivatePasteText.ts";

export function useForkPrivatePaste(input: {
  draftKey: string;
  draftRef: RefObject<string>;
  latestDraftKey: RefObject<string | null>;
  navigation: {
    isFocused(): boolean;
    addListener(event: "blur", callback: () => void): () => void;
  };
  environmentId: EnvironmentId;
  threadId: ThreadId;
  canAddSecret: boolean;
  canOperate: boolean;
  imagePasteOwner: RefObject<ComposerEditorHandle | null>;
  setLoadingPaste: (loading: boolean) => void;
}) {
  const {
    draftKey,
    draftRef,
    latestDraftKey,
    navigation,
    environmentId,
    threadId,
    canAddSecret,
    canOperate,
    imagePasteOwner,
    setLoadingPaste,
  } = input;
  const pendingPaste = useRef<object | null>(null);
  const [savingPaste, setSavingPaste] = useState(false);
  const editorEpochRef = useRef(0);
  const [editorEpoch, setEditorEpoch] = useState(0);
  useLayoutEffect(() => {
    const discard = () => {
      pendingPaste.current = null;
      setSavingPaste(false);
    };
    discard();
    const unsubscribe = navigation.addListener("blur", () => {
      if (latestDraftKey.current !== draftKey) return;
      discard();
      imagePasteOwner.current = null;
      setLoadingPaste(false);
      setEditorEpoch(++editorEpochRef.current);
    });
    return () => {
      pendingPaste.current = null;
      unsubscribe();
    };
  }, [draftKey, imagePasteOwner, latestDraftKey, navigation, setLoadingPaste]);
  const editorIsCurrent = () =>
    editorEpochRef.current === editorEpoch &&
    latestDraftKey.current === draftKey &&
    navigation.isFocused();
  const offerToSecurePastedKeys = (
    detectedPaste: NonNullable<ReturnType<typeof pastedSecretsInEdit>>,
    ordinaryPaste: () => void,
    target: { before: string; after: string },
    acceptPrivate: (text: string, cursor: number) => void,
  ) => {
    if (pendingPaste.current !== null) return;
    const paste = {
      ...detectedPaste,
      secrets: safePrivatePasteAliases(
        detectedPaste.secrets,
        (name) => detectPastedSecret(name) !== null,
      ),
    };
    const token = {};
    pendingPaste.current = token;
    const previous = draftRef.current;
    const current = () =>
      pendingPaste.current === token &&
      latestDraftKey.current === draftKey &&
      navigation.isFocused() &&
      draftRef.current === previous;
    const finish = () => {
      if (pendingPaste.current !== token) return;
      pendingPaste.current = null;
      setSavingPaste(false);
    };
    setSavingPaste(true);
    const [only] = paste.secrets;
    if (
      canOperate &&
      only !== undefined &&
      paste.secrets.length === 1 &&
      paste.text === "" &&
      fillPendingSecretRequest(environmentId, threadId, only.value, current, finish)
    ) {
      return;
    }
    void (async () => {
      const roomForReferences = privatePasteFits(target, paste, PROVIDER_SEND_TURN_MAX_INPUT_CHARS);
      const choice = await confirmSecurePaste(
        paste,
        canAddSecret && roomForReferences,
        canAddSecret && !roomForReferences,
      );
      if (!current()) return;
      if (choice === "ordinary") {
        ordinaryPaste();
        return;
      }
      if (choice !== "private" || !canAddSecret || !roomForReferences) return;
      const references = await storePastedKeys({
        environmentId,
        threadId: threadId,
        paste,
        draft: previous,
        isCurrent: current,
      });
      if (!current()) return;
      const replacement = privatePasteResult(
        target,
        paste.text,
        previous,
        references,
        PROVIDER_SEND_TURN_MAX_INPUT_CHARS,
      );
      if (replacement.kind !== "copy") {
        acceptPrivate(replacement.text, replacement.cursor);
        if (replacement.kind === "references-only") {
          void showAlert(
            m(msg("Private references added")),
            m(
              msg(
                "The rest of the paste was too long. Your original draft was kept. Paste the remaining text separately.",
              ),
            ),
          );
        }
      } else {
        const action = await showAlert(
          m(msg("Private references did not fit")),
          m(
            msg(
              "Your original draft was kept. Copy the saved references and paste them into a shorter message. The clipboard will not contain the keys.",
            ),
          ),
          [{ title: m(msg("Cancel")), style: "cancel" }, { title: m(msg("Copy references")) }],
        );
        if (action === 1 && current()) copyText(replacement.text);
      }
    })()
      .catch(() => {
        // Never pass an error that could contain a key to logging.
      })
      .finally(finish);
  };

  return {
    pendingPaste,
    savingPaste,
    editorEpoch,
    editorIsCurrent,
    offerToSecurePastedKeys,
    resetEditor: () => setEditorEpoch(++editorEpochRef.current),
  };
}

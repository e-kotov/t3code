import {
  type collectAssistantCitations,
  serializeAssistantCitation,
  withAssistantCitationComment,
} from "@t3tools/shared/assistantCitations";

type DuplicateCitationMatch = ReturnType<typeof collectAssistantCitations>[number];

let nextDuplicateVoiceKey = 0;

function withoutTargetComment(prompt: string, match: DuplicateCitationMatch): string {
  const marker = serializeAssistantCitation(withAssistantCitationComment(match.citation, ""));
  return prompt.slice(0, match.start) + marker + prompt.slice(match.end);
}

export function createDuplicateCitationIdentity(prompt: string, match: DuplicateCitationMatch) {
  nextDuplicateVoiceKey += 1;
  return { prompt: withoutTargetComment(prompt, match), key: nextDuplicateVoiceKey };
}

export function matchesDuplicateCitationIdentity(
  prompt: string,
  match: DuplicateCitationMatch,
  duplicate: { readonly prompt: string },
) {
  return duplicate.prompt === withoutTargetComment(prompt, match);
}

export function createCitationCommentInput(initialText: string) {
  let text = initialText;
  let pending = true;
  let cancelled = false;
  let onChange: ((text: string) => void) | undefined;
  return {
    get text() {
      return text;
    },
    get pending() {
      return pending;
    },
    get cancelled() {
      return cancelled;
    },
    cancel() {
      cancelled = true;
      pending = false;
      onChange?.(text);
    },
    backspace() {
      text = Array.from(text).slice(0, -1).join("");
      onChange?.(text);
    },
    append(chunk: string) {
      text += chunk;
      onChange?.(text);
    },
    release() {
      pending = false;
    },
    subscribe(listener: (text: string) => void) {
      onChange = listener;
      listener(text);
      return () => {
        pending = false;
        onChange = undefined;
      };
    },
  };
}

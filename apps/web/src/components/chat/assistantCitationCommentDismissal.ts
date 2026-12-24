import {
  ASSISTANT_CITATION_MAX_COMMENT_LENGTH,
  type AssistantCitation,
} from "@t3tools/contracts/assistantCitations";
import {
  collectAssistantCitations,
  formatAssistantCitationHref,
  serializeAssistantCitation,
  withAssistantCitationComment,
} from "@t3tools/shared/assistantCitations";

type AssistantCitationCommentDismissal =
  | { kind: "commit"; comment: string }
  | { kind: "close" }
  | { kind: "keep-open" };

/** Whether a comment draft differs from the saved comment; whitespace at either end does not count. */
export function assistantCitationCommentChanged(draft: string, savedComment: string | undefined) {
  return draft.trim() !== (savedComment ?? "").trim();
}

export function resolveAssistantCitationCommentDismissal({
  reason,
  draft,
  savedComment,
}: {
  reason: string;
  draft: string | null;
  savedComment: string | undefined;
}): AssistantCitationCommentDismissal {
  if (reason === "escape-key" || draft === null) return { kind: "close" };
  if (!assistantCitationCommentChanged(draft, savedComment)) return { kind: "close" };
  if (draft.length > ASSISTANT_CITATION_MAX_COMMENT_LENGTH) return { kind: "keep-open" };
  return { kind: "commit", comment: draft };
}

function assistantCitationBaseHref(citation: AssistantCitation): string {
  return formatAssistantCitationHref(withAssistantCitationComment(citation, ""));
}

/** Identifies a stored citation without retargeting a changed or reordered duplicate. */
export type AssistantCitationOccurrence = {
  readonly baseHref: string;
  readonly index: number;
  readonly count: number;
  readonly duplicate?: { readonly prompt: string; readonly key: number };
};

let nextDuplicateVoiceKey = 0;

function withoutTargetComment(
  prompt: string,
  match: ReturnType<typeof collectAssistantCitations>[number],
): string {
  const marker = serializeAssistantCitation(withAssistantCitationComment(match.citation, ""));
  return prompt.slice(0, match.start) + marker + prompt.slice(match.end);
}

function matchingCitations(prompt: string, baseHref: string) {
  return collectAssistantCitations(prompt).filter(
    (match) => assistantCitationBaseHref(match.citation) === baseHref,
  );
}

/** The occurrence of `citation` whose markdown starts at `mdStart` in `prompt`, or null. */
export function findAssistantCitationOccurrence(
  prompt: string,
  mdStart: number,
  citation: AssistantCitation,
): AssistantCitationOccurrence | null {
  const baseHref = assistantCitationBaseHref(citation);
  const matches = matchingCitations(prompt, baseHref);
  const index = matches.findIndex((match) => match.start === mdStart);
  const match = matches[index];
  if (!match) return null;
  const count = matches.length;
  if (count === 1) return { baseHref, index, count };
  nextDuplicateVoiceKey += 1;
  return {
    baseHref,
    index,
    count,
    duplicate: {
      prompt: withoutTargetComment(prompt, match),
      key: nextDuplicateVoiceKey,
    },
  };
}

function locateAssistantCitationOccurrence(
  prompt: string,
  occurrence: AssistantCitationOccurrence,
) {
  const matches = matchingCitations(prompt, occurrence.baseHref);
  if (matches.length !== occurrence.count) return null;
  const match = matches[occurrence.index];
  // Switching threads can save the target's typed comment. Ignore that comment,
  // but reject any other prompt change that could mean the duplicate was replaced.
  if (
    !match ||
    (occurrence.duplicate && occurrence.duplicate.prompt !== withoutTargetComment(prompt, match))
  ) {
    return null;
  }
  return match;
}

/** The stored comment of `occurrence` in `prompt`, or null once it can no longer be identified. */
export function readStoredAssistantCitationComment(
  prompt: string,
  occurrence: AssistantCitationOccurrence,
): string | null {
  const match = locateAssistantCitationOccurrence(prompt, occurrence);
  return match ? (match.citation.comment ?? "") : null;
}

/** `prompt` with `occurrence`'s comment replaced, or null if it is gone or the comment too long. */
export function writeStoredAssistantCitationComment(
  prompt: string,
  occurrence: AssistantCitationOccurrence,
  comment: string,
): string | null {
  const match = locateAssistantCitationOccurrence(prompt, occurrence);
  if (!match) return null;
  const next = withAssistantCitationComment(match.citation, comment);
  if (next.comment !== undefined && next.comment.length > ASSISTANT_CITATION_MAX_COMMENT_LENGTH) {
    return null;
  }
  if (next.comment === match.citation.comment) return prompt;
  return `${prompt.slice(0, match.start)}${serializeAssistantCitation(next)}${prompt.slice(match.end)}`;
}

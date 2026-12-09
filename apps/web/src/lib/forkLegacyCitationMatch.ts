import {
  findAssistantCitationText,
  type AssistantTextSelector,
} from "@t3tools/shared/assistantCitations";

function hasSavedContext(
  text: string,
  match: { start: number; end: number } | null,
  selector: AssistantTextSelector,
): boolean {
  if (match === null) return false;
  const normalized = text.replace(/\s+/g, " ");
  const prefix = selector.prefix.replace(/\s+/g, " ");
  const suffix = selector.suffix.replace(/\s+/g, " ");
  return (
    normalized.slice(Math.max(0, match.start - prefix.length), match.start) === prefix &&
    normalized.slice(match.end, match.end + suffix.length) === suffix
  );
}

export function resolveCitationWithLegacy<Stream extends { text: string }>(
  read: (legacy: boolean) => Stream,
  selector: AssistantTextSelector,
) {
  const clean = read(false);
  const match = findAssistantCitationText(clean.text, selector);
  if (hasSavedContext(clean.text, match, selector)) return { stream: clean, match };

  // Older links may contain code labels. Only let matching saved context
  // displace a unique clean quote, which may be an unrelated occurrence.
  const legacy = read(true);
  const legacyMatch = findAssistantCitationText(legacy.text, selector);
  return match === null || hasSavedContext(legacy.text, legacyMatch, selector)
    ? { stream: legacy, match: legacyMatch }
    : { stream: clean, match };
}

type SurroundingText = { readonly before: string; readonly after: string };

// A generated reference has a nonempty name and a /secrets/files/<32 hex> path.
// Exact path and deduplicated name are only known after storage.
const MIN_REFERENCE_CHARS =
  "X (saved in `/secrets/files/00000000000000000000000000000000`; read it inside commands and never print it)"
    .length;

export function privatePasteFits(
  target: SurroundingText,
  paste: { readonly text: string; readonly secrets: ReadonlyArray<unknown> },
  limit: number,
): boolean {
  return (
    target.before.length +
      target.after.length +
      paste.text.length +
      paste.secrets.length * MIN_REFERENCE_CHARS <=
    limit
  );
}

export function privatePasteReplacement(
  target: SurroundingText,
  nonSecretText: string,
  references: ReadonlyArray<string>,
): { text: string; cursor: number } {
  const prefix = target.before + nonSecretText;
  const start = prefix && !/\s$/u.test(prefix) ? " " : "";
  const end = target.after && !/^\s/u.test(target.after) ? " " : "";
  const inserted = references.length > 0 ? start + references.join(" ") + end : "";
  return { text: prefix + inserted + target.after, cursor: prefix.length + inserted.length };
}

export function privatePasteResult(
  target: SurroundingText,
  nonSecretText: string,
  previous: string,
  references: ReadonlyArray<string>,
  limit: number,
) {
  const full = privatePasteReplacement(target, nonSecretText, references);
  if (full.text.length <= limit) return { kind: "full", ...full } as const;

  // Keep the entire prior draft (including any selected text). Drop only the new non-secret
  // paste from the inline result, with a notice. A larger overflow needs an explicit copy.
  const refsOnly = privatePasteReplacement({ before: previous, after: "" }, "", references);
  if (refsOnly.text.length <= limit) return { kind: "references-only", ...refsOnly } as const;
  return { kind: "copy", text: references.join(" ") } as const;
}

/** Pasted assignment names are untrusted too; they can be credential-shaped. */
export function safePrivatePasteAliases<T extends { name: string; value: string }>(
  secrets: ReadonlyArray<T>,
  isCredential: (name: string) => boolean,
): ReadonlyArray<T> {
  const values = secrets.map(({ value }) => value);
  return secrets.map((secret) =>
    /^[A-Za-z_][A-Za-z0-9_]{0,63}$/u.test(secret.name) &&
    !isCredential(secret.name) &&
    !values.some((value) => value.length > 0 && secret.name.includes(value))
      ? secret
      : { ...secret, name: "PASTED_SECRET" },
  );
}

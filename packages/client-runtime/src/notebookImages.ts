const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
const IMAGE_MAX_LENGTH = 4 * 1024 * 1024;

export function notebookRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

/** Jupyter saves text as one string or as a list of its lines. */
export function joinNotebookText(value: unknown): string {
  if (typeof value === "string") return value;
  return Array.isArray(value) ? value.filter((part) => typeof part === "string").join("") : "";
}

/** Saved JSON as literal text. Bound the depth and serialized size before constructing it. */
export function notebookJsonText(value: unknown, maxLength: number): string {
  let remaining = maxLength;
  const consume = (length: number) => {
    remaining -= length;
    return remaining >= 0;
  };
  const measure = (item: unknown, depth: number): boolean => {
    if (depth > 64) return false;
    if (item === null || typeof item === "boolean" || typeof item === "number") {
      const serialized = JSON.stringify(item);
      return serialized !== undefined && consume(serialized.length);
    }
    if (typeof item === "string") {
      return item.length <= remaining - 2 && consume(JSON.stringify(item).length);
    }
    if (typeof item !== "object" || !consume(2)) return false;
    if (Array.isArray(item)) {
      if (item.length > remaining) return false;
      for (let index = 0; index < item.length; index += 1) {
        const entry = Object.getOwnPropertyDescriptor(item, index);
        if (!entry || !("value" in entry) || (index > 0 && !consume(1))) return false;
        if (!measure(entry.value, depth + 1)) return false;
      }
      return true;
    }
    const prototype = Object.getPrototypeOf(item);
    if (prototype !== Object.prototype && prototype !== null) return false;
    let first = true;
    for (const key in item) {
      if (!Object.hasOwn(item, key)) continue;
      const entry = Object.getOwnPropertyDescriptor(item, key);
      if (!entry || !("value" in entry) || (!first && !consume(1))) return false;
      if (!measure(key, depth + 1) || !consume(1) || !measure(entry.value, depth + 1)) return false;
      first = false;
    }
    return true;
  };
  try {
    if (!Number.isSafeInteger(maxLength) || maxLength < 0 || !measure(value, 0)) return "";
    const text = JSON.stringify(value) ?? "";
    return text.length <= maxLength ? text : "";
  } catch {
    return "";
  }
}

/** The first picture in a Jupyter MIME bundle that `fits`, as a data URL. */
export function notebookImage(
  bundle: Record<string, unknown>,
  fits: (base64: string) => boolean,
  onTooLarge?: () => never,
): string | undefined {
  for (const mime of IMAGE_TYPES) {
    const saved = joinNotebookText(bundle[mime]);
    if (saved.length > IMAGE_MAX_LENGTH) {
      onTooLarge?.();
      continue;
    }
    const base64 = saved.replaceAll(/\s/g, "");
    if (base64 && fits(base64)) return `data:${mime};base64,${base64}`;
  }
  return undefined;
}

/**
 * The pictures pasted into a Markdown cell, by name. Jupyter saves them with the cell, which shows
 * one as ![alt](attachment:name). A picture that cannot be drawn is left out.
 */
export function notebookAttachedImages(
  attachments: unknown,
  fits: (base64: string) => boolean,
): ReadonlyMap<string, string> | undefined {
  const images = new Map<string, string>();
  for (const [name, bundle] of Object.entries(notebookRecord(attachments))) {
    const image = notebookImage(notebookRecord(bundle), fits);
    if (image) images.set(name, image);
  }
  return images.size > 0 ? images : undefined;
}

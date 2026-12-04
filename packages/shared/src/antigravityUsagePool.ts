type AntigravityUsagePool = "gemini" | "3p";

// agy meters Gemini separately from Claude and GPT.
export function antigravityModelUsagePool(model: string | null): AntigravityUsagePool | undefined {
  if (model?.startsWith("gemini-")) return "gemini";
  if (model?.startsWith("claude-") || model?.startsWith("gpt-")) return "3p";
  return undefined;
}

export function antigravityWindowUsagePool(windowId: string): AntigravityUsagePool | undefined {
  if (windowId.startsWith("gemini-")) return "gemini";
  if (windowId.startsWith("3p-")) return "3p";
  return undefined;
}

const POOL_RANK: Record<AntigravityUsagePool, number> = { gemini: 0, "3p": 1 };

/**
 * Lists agy's Gemini windows before its Claude and GPT windows, keeping each family's order.
 * Only agy bucket ids carry these prefixes, so other providers' windows keep their order.
 */
export function orderAntigravityUsageWindows<T extends { readonly id: string }>(
  windows: readonly T[],
): readonly T[] {
  const rank = (window: T) => {
    const pool = antigravityWindowUsagePool(window.id);
    return pool ? POOL_RANK[pool] : 2;
  };
  return [...windows].sort((left, right) => rank(left) - rank(right));
}

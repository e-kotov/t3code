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

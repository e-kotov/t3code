import upstream from "./agentContextBudget.json" with { type: "json" };

// What the fork's own instructions and tools add. Upstream's file stays untouched, so its changes
// merge cleanly and move this budget with them. When the fork's text changes, change the number.
const FORK_ADDS = {
  claudeSystemAppendBytes: 132,
  codexAdditionalContextBytes: 19,
  mcpToolListJsonBytes: 1780,
};

const budget = {
  claudeSystemAppendBytes: upstream.claudeSystemAppendBytes + FORK_ADDS.claudeSystemAppendBytes,
  codexAdditionalContextBytes:
    upstream.codexAdditionalContextBytes + FORK_ADDS.codexAdditionalContextBytes,
  mcpToolListJsonBytes: upstream.mcpToolListJsonBytes + FORK_ADDS.mcpToolListJsonBytes,
};

export default budget;

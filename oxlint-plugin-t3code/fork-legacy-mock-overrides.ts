import mockCounts from "./fork-legacy-mock-counts.json" with { type: "json" };

type MockBudget = ["error", { maxOccurrences: number }];

// Keep fork tests already present before upstream's lint rule, but reject growth.
export const forkLegacyMockOverrides = Object.entries(mockCounts).map(([file, maxOccurrences]) => ({
  files: [file],
  rules: { "t3code/no-mock-soup-in-tests": ["error", { maxOccurrences }] as MockBudget },
}));

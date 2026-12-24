import legacyMockFiles from "./fork-legacy-mock-files.json" with { type: "json" };

// Fork tests that predate upstream's lint rule. Upstream removed the rule's per-file limit, so a
// listed file is exempt as a whole. Do not add files; remove one when its mocks are gone.
export const forkLegacyMockOverrides = [
  { files: legacyMockFiles, rules: { "t3code/no-mock-soup-in-tests": "off" as const } },
];

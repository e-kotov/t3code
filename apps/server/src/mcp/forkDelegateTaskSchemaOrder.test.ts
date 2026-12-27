import { expect, it } from "@effect/vitest";

import { advertisedJsonSchema } from "./advertisedJsonSchema.ts";
import { OrchestratorToolkit } from "./toolkits/orchestrator/tools.ts";

it("advertises delegate_task target after scalar options", () => {
  const schema = advertisedJsonSchema(OrchestratorToolkit.tools.delegate_task) as {
    properties?: Record<string, unknown>;
  };
  const keys = Object.keys(schema.properties ?? {});
  const targetIndex = keys.indexOf("target");

  expect(targetIndex).toBeGreaterThan(-1);
  for (const field of ["role", "mode", "runtimeMode", "interactionMode"]) {
    const fieldIndex = keys.indexOf(field);
    expect(fieldIndex).toBeGreaterThan(-1);
    expect(targetIndex).toBeGreaterThan(fieldIndex);
  }
});

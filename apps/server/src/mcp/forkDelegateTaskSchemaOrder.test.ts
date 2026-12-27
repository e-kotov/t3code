import { expect, it } from "@effect/vitest";

import { advertisedJsonSchema } from "./advertisedJsonSchema.ts";
import { OrchestratorToolkit } from "./toolkits/orchestrator/tools.ts";
import { ProjectToolkit } from "./toolkits/project/tools.ts";

function expectFieldAfter(
  properties: Record<string, unknown> | undefined,
  field: string,
  preceding: ReadonlyArray<string>,
) {
  const keys = Object.keys(properties ?? {});
  const targetIndex = keys.indexOf(field);

  expect(targetIndex).toBeGreaterThan(-1);
  for (const earlier of preceding) {
    const earlierIndex = keys.indexOf(earlier);
    expect(earlierIndex).toBeGreaterThan(-1);
    expect(targetIndex).toBeGreaterThan(earlierIndex);
  }
}

it("advertises delegate_task target after scalar options", () => {
  const schema = advertisedJsonSchema(OrchestratorToolkit.tools.delegate_task) as {
    properties?: Record<string, unknown>;
  };
  expectFieldAfter(schema.properties, "target", ["role", "mode", "runtimeMode", "interactionMode"]);
});

it("advertises create_threads target after scalar options", () => {
  const schema = advertisedJsonSchema(OrchestratorToolkit.tools.create_threads) as {
    properties?: { threads?: { items?: { properties?: Record<string, unknown> } } };
  };
  expectFieldAfter(schema.properties?.threads?.items?.properties, "target", [
    "prompt",
    "title",
    "runtimeMode",
    "interactionMode",
  ]);
});

it("advertises schedule_task target after scalar options", () => {
  const schema = advertisedJsonSchema(OrchestratorToolkit.tools.schedule_task) as {
    properties?: Record<string, unknown>;
  };
  expectFieldAfter(schema.properties, "target", [
    "scheduledTaskId",
    "title",
    "enabled",
    "bindToCurrentThread",
    "freshSession",
    "sendMode",
    "clientRequestId",
  ]);
});

it("advertises t3_thread_launch modelSelection after scalar options", () => {
  const schema = advertisedJsonSchema(ProjectToolkit.tools.t3_thread_launch) as {
    properties?: Record<string, unknown>;
  };
  expectFieldAfter(schema.properties, "modelSelection", [
    "title",
    "generateTitle",
    "runtimeMode",
    "interactionMode",
    "message",
    "clientRequestId",
    "notifyOnCompletion",
  ]);
});

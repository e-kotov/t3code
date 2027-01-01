import {
  EnvironmentId,
  ProjectId,
  ProviderThreadId,
  ThreadId,
} from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { OrchestrationV2ProviderThread } from "@t3tools/contracts/orchestrationV2";
import {
  EMPTY_ENVIRONMENT_THREAD_STATE,
  type EnvironmentThreadState,
} from "@t3tools/client-runtime/state/threads";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it } from "vite-plus/test";
import { makeThreadProjectionFixture } from "../test-fixtures";
import { createForkTrafficMetadataStateAtom, lookupForkTrafficThreadMetadata } from "./forkTraffic";

const thread = ThreadId.make("fixture-thread");
function live(
  project: string,
  drivers: readonly string[],
  status: EnvironmentThreadState["status"] = "live",
) {
  const projection = makeThreadProjectionFixture();
  const providerThreads = drivers.map((driver, i): OrchestrationV2ProviderThread => ({
    id: ProviderThreadId.make(`provider-${i}`),
    driver: ProviderDriverKind.make(driver),
    providerInstanceId: ProviderInstanceId.make(driver),
    providerSessionId: null,
    appThreadId: thread,
    ownerNodeId: null,
    nativeThreadRef: null,
    nativeConversationHeadRef: null,
    status: "idle",
    firstRunOrdinal: null,
    lastRunOrdinal: null,
    handoffIds: [],
    forkedFrom: null,
    pendingBackgroundTasks: [],
    contextUsage: null,
    nativeMetadata: null,
    goal: null,
    createdAt: projection.updatedAt,
    updatedAt: projection.updatedAt,
  }));
  return AsyncResult.success<EnvironmentThreadState>({
    ...EMPTY_ENVIRONMENT_THREAD_STATE,
    status,
    data: Option.some({
      ...projection,
      thread: { ...projection.thread, id: thread, projectId: ProjectId.make(project) },
      providerThreads,
    }),
  });
}
it("observes only already-mounted live projections, scopes metadata by environment, clears stale state", () => {
  const tasks: Array<() => void> = [];
  const registry = AtomRegistry.make({
    scheduleTask: (task) => {
      tasks.push(task);
      return () => {};
    },
  });
  const flush = () => {
    for (let task = tasks.shift(); task; task = tasks.shift()) task();
  };
  const envA = EnvironmentId.make("metadata-a");
  const envB = EnvironmentId.make("metadata-b");
  const a = Atom.make(live("p-a", ["codex"])).pipe(Atom.setIdleTTL(0));
  const b = Atom.make(live("p-b", ["claudeAgent"])).pipe(Atom.setIdleTTL(0));
  const observed = createForkTrafficMetadataStateAtom((environment) =>
    environment === envA ? a : b,
  );
  try {
    expect(lookupForkTrafficThreadMetadata(envA, thread)).toBeUndefined();
    const stopA = registry.mount(observed(envA, thread));
    const stopB = registry.mount(observed(envB, thread));
    flush();
    expect(lookupForkTrafficThreadMetadata(envA, thread)).toEqual({
      project: "p-a",
      harness: "codex",
    });
    expect(lookupForkTrafficThreadMetadata(envB, thread)).toEqual({
      project: "p-b",
      harness: "claude",
    });
    const original = lookupForkTrafficThreadMetadata(envA, thread);
    registry.set(a, live("p-a", ["codex"]));
    flush();
    expect(lookupForkTrafficThreadMetadata(envA, thread)).toBe(original);
    registry.set(a, live("p-changed", ["codex", "claudeAgent"]));
    flush();
    expect(lookupForkTrafficThreadMetadata(envA, thread)).toEqual({
      project: "p-changed",
      harness: "+",
    });
    registry.set(a, live("p-changed", ["codex"], "synchronizing"));
    flush();
    expect(lookupForkTrafficThreadMetadata(envA, thread)).toBeUndefined();
    stopA();
    stopB();
    flush();
    expect(lookupForkTrafficThreadMetadata(envB, thread)).toBeUndefined();
  } finally {
    registry.dispose();
  }
});

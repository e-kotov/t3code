import { EnvironmentId, RunId, RuntimeRequestId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type {
  OrchestrationV2ShellSnapshot,
  OrchestrationV2ThreadFamily,
} from "@t3tools/contracts/orchestrationV2";
import * as DateTime from "effect/DateTime";
import * as Option from "effect/Option";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { describe, expect, it } from "vite-plus/test";

import { PrimaryConnectionTarget } from "../connection/model.ts";
import type { EnvironmentConnectionPhase } from "../connection/presentation.ts";
import type { EnvironmentShellState } from "./shell.ts";
import { v2Now, v2ShellSnapshot, v2ThreadShell } from "./orchestrationV2TestFixtures.ts";
import { createEnvironmentThreadShellAtoms } from "./threadShell.ts";
import { forkSideChatIsRunning } from "./forkSideChatStatus.ts";
import { resolveThreadRequest } from "./threadStatus.ts";

const environmentId = EnvironmentId.make("environment-v2");
const remoteEnvironmentId = EnvironmentId.make("remote-environment-v2");

function makeHarness(environmentIds: ReadonlyArray<EnvironmentId> = [environmentId]) {
  const connectionPhaseAtom = Atom.family((_environmentId: EnvironmentId) =>
    Atom.make<EnvironmentConnectionPhase>("connected"),
  );
  const snapshotAtom = Atom.family((_environmentId: EnvironmentId) =>
    Atom.make<OrchestrationV2ShellSnapshot | null>(v2ShellSnapshot),
  );
  const shellStateAtom = Atom.family((_environmentId: EnvironmentId) =>
    Atom.make<Pick<EnvironmentShellState, "status" | "removedAt">>({
      status: "live",
      removedAt: new Map(),
    }),
  );
  const familyAtom = Atom.family((_key: string) =>
    Atom.make<AsyncResult.AsyncResult<OrchestrationV2ThreadFamily, unknown>>(AsyncResult.initial()),
  );
  const threadFamilyAtom = (familyEnvironmentId: EnvironmentId, threadId: ThreadId) =>
    familyAtom(JSON.stringify([familyEnvironmentId, threadId]));
  const threadGroupsEnabledAtom = Atom.family((_environmentId: EnvironmentId) => Atom.make(true));
  const catalogValueAtom = Atom.make({
    isReady: true,
    entries: new Map(
      environmentIds.map((id) => [
        id,
        {
          target: new PrimaryConnectionTarget({
            environmentId: id,
            label: "Environment",
            httpBaseUrl: "https://example.test",
            wsBaseUrl: "wss://example.test",
          }),
          profile: Option.none(),
          enabled: true,
        },
      ]),
    ),
  });
  return {
    registry: AtomRegistry.make(),
    snapshotAtom,
    catalogValueAtom,
    connectionPhaseAtom,
    shellStateAtom,
    threadFamilyAtom,
    threadGroupsEnabledAtom,
    threads: createEnvironmentThreadShellAtoms({
      catalogValueAtom,
      snapshotAtom,
      connectionPhaseAtom,
      shellStateAtom,
      threadFamilyAtom,
      hiddenThreadTagsAtom: () => Atom.make(null),
      threadGroupsEnabledAtom,
    }),
  };
}

describe("side chat running status", () => {
  it("updates local and delegated work without replacing the rows on streaming ticks", () => {
    const { registry, threads, snapshotAtom } = makeHarness([environmentId, remoteEnvironmentId]);
    const parent = v2ThreadShell;
    const side = {
      ...parent,
      id: ThreadId.make("side"),
      lineage: {
        ...parent.lineage,
        parentThreadId: parent.id,
        relationshipToParent: "fork" as const,
        sideChat: true,
      },
    };
    const chats = threads.sideChatsAtom({ environmentId, threadId: parent.id });
    const dispose = registry.mount(chats);
    const setLocal = (thread: typeof side) =>
      registry.set(snapshotAtom(environmentId), { ...v2ShellSnapshot, threads: [parent, thread] });
    const current = () => registry.get(chats)[0]!;
    setLocal(side);
    expect(forkSideChatIsRunning(current())).toBe(false);

    const running = {
      ...side,
      status: "running" as const,
      activityRunStatus: "running" as const,
      latestRunId: RunId.make("side-run"),
    };
    setLocal(running);
    expect(forkSideChatIsRunning(current())).toBe(true);
    const stable = registry.get(chats);
    setLocal({ ...running, updatedAt: DateTime.makeUnsafe("2026-06-20T00:00:01.000Z") });
    expect(registry.get(chats)).toBe(stable);
    setLocal({
      ...running,
      pendingRuntimeRequest: {
        id: RuntimeRequestId.make("approval"),
        kind: "command",
        createdAt: v2Now,
      },
    });
    expect(resolveThreadRequest(current())).toBe("approval");
    setLocal(side);
    expect(forkSideChatIsRunning(current())).toBe(false);

    setLocal({ ...side, pendingBackgroundTasks: [{ taskId: "build", kind: "subagent" }] });
    expect(forkSideChatIsRunning(current())).toBe(true);
    setLocal(side);
    expect(forkSideChatIsRunning(current())).toBe(false);

    const delegate = {
      ...v2ThreadShell,
      id: ThreadId.make("remote-child"),
      status: "running" as const,
      latestRunId: RunId.make("remote-run"),
      activityRunStatus: "running" as const,
      delegatedFrom: { environmentId, threadId: side.id, title: side.title },
    };
    registry.set(snapshotAtom(remoteEnvironmentId), { ...v2ShellSnapshot, threads: [delegate] });
    expect(current().remoteWorking).toBe(true);
    expect(forkSideChatIsRunning(current())).toBe(true);
    registry.set(snapshotAtom(remoteEnvironmentId), { ...v2ShellSnapshot, threads: [] });
    expect(forkSideChatIsRunning(current())).toBe(false);
    dispose();
    registry.dispose();
  });
});

import { assert, it } from "@effect/vitest";
import {
  EnvironmentId,
  EventId,
  MessageId,
  NodeId,
  ProjectId,
  RunId,
  ThreadId,
  TurnItemId,
} from "@t3tools/contracts/baseSchemas";
import type { ModelSelection } from "@t3tools/contracts/modelSelection";
import { ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as DateTime from "effect/DateTime";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

import * as SqlitePersistence from "../persistence/Sqlite.ts";
import * as ProjectionStore from "./ProjectionStore.ts";
import { THREAD_HISTORY_SNAPSHOT_ROW_LIMIT } from "./threadHistoryPaging.ts";
import * as ThreadTreeLinks from "./ThreadTreeLinks.ts";

const layerTest = Layer.mergeAll(
  ProjectionStore.layer.pipe(
    Layer.provide(NodeCrypto.layerDigest),
    Layer.provideMerge(SqlitePersistence.layerMemory),
  ),
  SqlitePersistence.layerMemory,
);
const modelSelection = {
  instanceId: ProviderInstanceId.make("codex"),
  model: "gpt-5.4",
} satisfies ModelSelection;
const here = EnvironmentId.make("env-laptop");
const server = EnvironmentId.make("env-server");
const at = (second: number) => DateTime.makeUnsafe(Date.UTC(2026, 0, 1, 0, 0, second));

const threadCreated = (
  threadId: ThreadId,
  creation: { readonly createdBy: "user" | "agent"; readonly creationSource: "web" | "mcp" },
  fields: object = {},
) =>
  ({
    id: EventId.make(`event:${threadId}:created`),
    type: "thread.created",
    threadId,
    providerInstanceId: modelSelection.instanceId,
    occurredAt: at(0),
    payload: {
      ...creation,
      id: threadId,
      projectId: ProjectId.make("project:tree"),
      title: threadId,
      providerInstanceId: modelSelection.instanceId,
      modelSelection,
      runtimeMode: "full-access",
      interactionMode: "default",
      branch: null,
      worktreePath: null,
      activeProviderThreadId: null,
      lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: threadId },
      forkedFrom: null,
      createdAt: at(0),
      updatedAt: at(0),
      archivedAt: null,
      settledOverride: null,
      settledAt: null,
      lastVisitedAt: null,
      deletedAt: null,
      ...fields,
    },
  }) as never;

const turnItem = (threadId: ThreadId, ordinal: number, payload: object) =>
  ({
    id: EventId.make(`event:${threadId}:item:${ordinal}`),
    type: "turn-item.updated",
    threadId,
    occurredAt: at(1),
    payload: {
      id: TurnItemId.make(`item:${threadId}:${ordinal}`),
      threadId,
      runId: RunId.make(`run:${threadId}`),
      nodeId: NodeId.make(`node:${threadId}`),
      providerThreadId: null,
      providerTurnId: null,
      nativeItemRef: null,
      parentItemId: null,
      ordinal,
      status: "completed",
      title: null,
      startedAt: at(1),
      completedAt: at(1),
      updatedAt: at(1),
      ...payload,
    },
  }) as never;

const launch = (input: object, output: unknown, status = "completed") => ({
  type: "dynamic_tool",
  toolName: "mcp__t3-code__t3_thread_launch",
  status,
  input,
  output,
});

const userMessage = (threadId: ThreadId, name: string, second: number, sender: object) =>
  ({
    id: EventId.make(`event:${threadId}:${name}`),
    type: "message.updated",
    threadId,
    occurredAt: at(second),
    payload: {
      createdBy: "agent",
      creationSource: "mcp",
      id: MessageId.make(`message:${threadId}:${name}`),
      threadId,
      runId: RunId.make(`run:${threadId}`),
      nodeId: NodeId.make(`node:${threadId}`),
      role: "user",
      text: name,
      attachments: [],
      streaming: false,
      createdAt: at(second),
      updatedAt: at(second),
      ...sender,
    },
  }) as never;

it.effect("finds launches older than the snapshot window, wherever they ran", () =>
  Effect.gen(function* () {
    const store = yield* ProjectionStore.ProjectionStoreV2;
    const coordinator = ThreadId.make("thread:coordinator");
    yield* store.apply(threadCreated(coordinator, { createdBy: "user", creationSource: "web" }));
    const items = [
      launch(
        { environmentId: server, title: "Supervisor", message: "Work" },
        {
          structuredContent: { threadId: "mcp:launch:remote", link: "[Supervisor](t3-thread://…)" },
        },
      ),
      launch({ title: "Here" }, { threadId: "thread:local-worker" }),
      launch({ title: "Refused" }, { isError: true, content: [{ type: "text", text: "no" }] }),
      launch({ title: "Undone" }, { threadId: "thread:undone", status: "rolled_back" }),
      launch({ title: "Broken" }, undefined, "failed"),
      {
        type: "dynamic_tool",
        toolName: "mcp__t3-code__t3_thread_send",
        input: {},
        output: { threadId: "thread:messaged" },
      },
      {
        type: "thread_created",
        targetThreadId: ThreadId.make("thread:created"),
        targetRunId: null,
        targetProviderInstanceId: modelSelection.instanceId,
        targetModel: modelSelection.model,
        title: "Created",
      },
      // Later work pushes the launches out of the bounded window clients receive.
      ...Array.from({ length: THREAD_HISTORY_SNAPSHOT_ROW_LIMIT + 20 }, () => ({
        type: "dynamic_tool",
        toolName: "mcp__t3-code__t3_thread_read",
        input: {},
        output: { threadId: "thread:read-only" },
      })),
    ];
    for (const [index, item] of items.entries()) {
      yield* store.apply(turnItem(coordinator, index + 1, item));
    }

    const links = yield* ThreadTreeLinks.read(store, Effect.succeed(here), coordinator);
    assert.isNull(links.parent);
    assert.deepEqual(
      links.children.map((child) => [child.environmentId, child.threadId, child.kind, child.title]),
      [
        [server, "mcp:launch:remote", "launched", "Supervisor"],
        [here, "thread:local-worker", "launched", "Here"],
        [here, "thread:created", "launched", "Created"],
      ],
    );
  }).pipe(Effect.provide(layerTest)),
);

it.effect("names the launcher stored on the thread, never a message sender", () =>
  Effect.gen(function* () {
    const store = yield* ProjectionStore.ProjectionStoreV2;
    const coordinator = ThreadId.make("thread:coordinator");
    const remoteWorker = ThreadId.make("mcp:launch:worker");
    yield* store.apply(
      threadCreated(
        remoteWorker,
        { createdBy: "agent", creationSource: "mcp" },
        { launchedBy: { environmentId: server, threadId: coordinator, title: "Routing" } },
      ),
    );
    // Another thread sends the first message to a worker launched without a prompt.
    yield* store.apply(
      userMessage(remoteWorker, "first", 2, { senderThreadId: ThreadId.make("thread:other") }),
    );
    const worker = yield* ThreadTreeLinks.read(store, Effect.succeed(here), remoteWorker);
    assert.deepEqual(worker.parent, {
      environmentId: server,
      threadId: coordinator,
      kind: "launched",
      title: "Routing",
    });

    // Without a stored launcher, an agent's first message names no parent.
    const unrecorded = ThreadId.make("mcp:launch:older");
    yield* store.apply(threadCreated(unrecorded, { createdBy: "agent", creationSource: "mcp" }));
    yield* store.apply(userMessage(unrecorded, "first", 2, { senderThreadId: coordinator }));
    const older = yield* ThreadTreeLinks.read(store, Effect.succeed(here), unrecorded);
    assert.isNull(older.parent);
  }).pipe(Effect.provide(layerTest)),
);

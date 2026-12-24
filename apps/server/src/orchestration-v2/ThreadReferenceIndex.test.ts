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
import * as Stream from "effect/Stream";
import * as SqlClient from "effect/sql/SqlClient";

import { EVENT_LOG_PRUNED_THROUGH } from "../persistence/OrchestrationEventStore.ts";
import * as SqlitePersistence from "../persistence/Sqlite.ts";
import type * as EventSink from "./EventSink.ts";
import * as ProjectionStore from "./ProjectionStore.ts";
import { messageReferences, turnItemReferences } from "./threadReferenceExtraction.ts";
import * as ThreadReferenceIndex from "./ThreadReferenceIndex.ts";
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
const laptop = EnvironmentId.make("env-laptop");
const server = EnvironmentId.make("env-server");
const coordinator = ThreadId.make("thread:coordinator");
const worker = ThreadId.make("thread:worker");
const reviewer = ThreadId.make("thread:reviewer");
const remoteWorker = ThreadId.make("mcp:launch:remote");
const at = (second: number) => DateTime.makeUnsafe(Date.UTC(2026, 0, 1, 0, 0, second));

const threadCreated = (threadId: ThreadId) =>
  ({
    id: EventId.make(`event:${threadId}:created`),
    type: "thread.created",
    threadId,
    providerInstanceId: modelSelection.instanceId,
    occurredAt: at(0),
    payload: {
      createdBy: "user",
      creationSource: "web",
      id: threadId,
      projectId: ProjectId.make("project:refs"),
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
    },
  }) as never;

const turnItem = (threadId: ThreadId, ordinal: number, second: number, payload: object) =>
  ({
    id: EventId.make(`event:${threadId}:item:${ordinal}:${second}`),
    type: "turn-item.updated",
    threadId,
    occurredAt: at(second),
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
      startedAt: at(second),
      completedAt: at(second),
      updatedAt: at(second),
      ...payload,
    },
  }) as never;

const message = (threadId: ThreadId, name: string, second: number, fields: object) =>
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
      role: "assistant",
      text: "",
      attachments: [],
      streaming: false,
      createdAt: at(second),
      updatedAt: at(second),
      ...fields,
    },
  }) as never;

const tool = (toolName: string, input: unknown, output: unknown) => ({
  type: "dynamic_tool",
  toolName,
  input,
  output,
});

const summary = (references: { readonly items: ReadonlyArray<unknown> }) =>
  (
    references.items as ReadonlyArray<{
      readonly environmentId: string;
      readonly threadId: string;
      readonly direction: string;
      readonly kinds: ReadonlyArray<{ readonly kind: string; readonly count: number }>;
    }>
  )
    .map(
      (item) =>
        `${item.direction} ${item.environmentId}/${item.threadId} ` +
        item.kinds
          .map((kind) => `${kind.kind}:${kind.count}`)
          .sort()
          .join(","),
    )
    .sort();

it("reads senders, links and chips from finished messages only", () => {
  const references = messageReferences(laptop, {
    threadId: worker,
    text: `See [the review](t3-thread://v2/${server}/${reviewer}) and <t3-thread://v1/${coordinator}>.`,
    linkedSender: { environmentId: server, threadId: remoteWorker, title: "Remote" },
    context: {
      version: 1,
      records: [
        { kind: "thread", environmentId: laptop, threadId: coordinator },
        { kind: "skill" },
      ],
    },
  });
  assert.deepEqual(
    references.map((reference) => [
      reference.kind,
      `${reference.source.environmentId}/${reference.source.threadId}`,
      `${reference.target.environmentId}/${reference.target.threadId}`,
    ]),
    [
      ["message", `${server}/${remoteWorker}`, `${laptop}/${worker}`],
      ["link", `${laptop}/${worker}`, `${server}/${reviewer}`],
      ["link", `${laptop}/${worker}`, `${laptop}/${coordinator}`],
    ],
  );
  assert.deepEqual(
    messageReferences(laptop, {
      threadId: worker,
      text: `<t3-thread://v1/${coordinator}>`,
      streaming: true,
    }),
    [],
  );
});

it("reads thread tool calls under either tool name spelling and skips failed ones", () => {
  const item = (toolName: string, input: unknown, output: unknown = { ok: true }) =>
    turnItemReferences(laptop, {
      threadId: coordinator,
      status: "completed",
      ...tool(toolName, input, output),
    });
  assert.deepEqual(
    item("mcp__t3-code__t3_thread_send", JSON.stringify({ threadId: worker })).map((r) => r.kind),
    ["sent"],
  );
  assert.deepEqual(
    item("t3-code.t3_thread_read", { threadId: reviewer, environmentId: server }).map((r) => [
      r.kind,
      r.target.environmentId,
    ]),
    [["read", server]],
  );
  assert.deepEqual(
    item(
      "mcp__t3-code__t3_thread_launch",
      { environmentId: server },
      { threadId: remoteWorker },
    ).map((r) => [r.kind, r.target.environmentId, r.target.threadId]),
    [["launched", server, remoteWorker]],
  );
  assert.deepEqual(
    item("mcp__t3-code__t3_thread_send", { threadId: worker }, { isError: true, content: [] }),
    [],
  );
  assert.deepEqual(item("mcp__t3-code__t3_thread_list", { threadId: worker }), []);
  assert.deepEqual(
    turnItemReferences(laptop, {
      threadId: coordinator,
      status: "running",
      ...tool("mcp__t3-code__t3_thread_send", { threadId: worker }, undefined),
    }),
    [],
  );
});

it.effect("rebuilds from history, counts a send once and drops deleted threads", () =>
  Effect.gen(function* () {
    const store = yield* ProjectionStore.ProjectionStoreV2;
    const sql = yield* SqlClient.SqlClient;
    for (const threadId of [coordinator, worker, reviewer])
      yield* store.apply(threadCreated(threadId));
    yield* store.apply(
      turnItem(coordinator, 1, 1, tool("mcp__t3-code__t3_thread_send", { threadId: worker }, {})),
    );
    yield* store.apply(
      turnItem(coordinator, 2, 2, tool("mcp__t3-code__t3_thread_send", { threadId: worker }, {})),
    );
    yield* store.apply(
      turnItem(
        coordinator,
        3,
        3,
        tool(
          "mcp__t3-code__t3_thread_launch",
          { environmentId: server },
          { threadId: remoteWorker },
        ),
      ),
    );
    yield* store.apply(
      message(worker, "from-coordinator", 2, { role: "user", senderThreadId: coordinator }),
    );
    yield* store.apply(
      message(reviewer, "mentions", 4, { text: `Checked <t3-thread://v2/${laptop}/${worker}>.` }),
    );

    yield* ThreadReferenceIndex.rebuild(sql, laptop, 0);
    const toWorker = yield* ThreadReferenceIndex.query(sql, {
      environmentId: laptop,
      threadId: worker,
    });
    assert.isFalse(toWorker.indexing);
    // Two sends the coordinator recorded and one the worker received: two, not three.
    assert.deepEqual(summary(toWorker), [
      `incoming ${laptop}/${coordinator} message:2`,
      `incoming ${laptop}/${reviewer} link:1`,
    ]);

    // Another environment's thread: only what this environment recorded about it.
    const toRemote = yield* ThreadReferenceIndex.query(sql, {
      environmentId: server,
      threadId: remoteWorker,
    });
    assert.deepEqual(summary(toRemote), [`incoming ${laptop}/${coordinator} launched:1`]);

    yield* sql`
      UPDATE orchestration_v2_projection_threads SET deleted_at = '2026-01-02T00:00:00.000Z'
      WHERE thread_id = ${reviewer}
    `;
    const afterDelete = yield* ThreadReferenceIndex.query(sql, {
      environmentId: laptop,
      threadId: worker,
    });
    assert.deepEqual(summary(afterDelete), [`incoming ${laptop}/${coordinator} message:2`]);
  }).pipe(Effect.provide(layerTest)),
);

it.effect("a live update of an item replaces what it recorded", () =>
  Effect.gen(function* () {
    const store = yield* ProjectionStore.ProjectionStoreV2;
    const sql = yield* SqlClient.SqlClient;
    for (const threadId of [coordinator, worker, reviewer])
      yield* store.apply(threadCreated(threadId));
    yield* ThreadReferenceIndex.rebuild(sql, laptop, 0);

    const first = turnItem(
      coordinator,
      1,
      1,
      tool("mcp__t3-code__t3_thread_read", { threadId: worker }, {}),
    );
    yield* ThreadReferenceIndex.applyEvent(sql, laptop, first);
    yield* ThreadReferenceIndex.applyEvent(sql, laptop, first);
    const retargeted = turnItem(
      coordinator,
      1,
      2,
      tool("mcp__t3-code__t3_thread_read", { threadId: reviewer }, {}),
    );
    yield* ThreadReferenceIndex.applyEvent(sql, laptop, retargeted);

    const fromCoordinator = yield* ThreadReferenceIndex.query(sql, {
      environmentId: laptop,
      threadId: coordinator,
    });
    assert.deepEqual(summary(fromCoordinator), [`outgoing ${laptop}/${reviewer} read:1`]);
  }).pipe(Effect.provide(layerTest)),
);

it.effect("answers references for another environment's thread without reading its records", () =>
  Effect.gen(function* () {
    const store = yield* ProjectionStore.ProjectionStoreV2;
    const sql = yield* SqlClient.SqlClient;
    yield* store.apply(threadCreated(coordinator));
    yield* store.apply(
      turnItem(
        coordinator,
        1,
        1,
        tool(
          "mcp__t3-code__t3_thread_launch",
          { environmentId: server },
          { threadId: remoteWorker },
        ),
      ),
    );
    yield* ThreadReferenceIndex.rebuild(sql, laptop, 0);

    const handler = ThreadTreeLinks.rpc(store, { getEnvironmentId: Effect.succeed(laptop) }, sql);
    const remote = yield* handler({
      threadId: remoteWorker,
      environmentId: server,
      references: true,
    });
    assert.isNull(remote.parent);
    assert.deepEqual(remote.children, []);
    assert.deepEqual(summary(remote.references ?? { items: [] }), [
      `incoming ${laptop}/${coordinator} launched:1`,
    ]);

    // Without the flag the answer keeps its earlier shape.
    const local = yield* handler({ threadId: coordinator });
    assert.isUndefined(local.references);
    assert.deepEqual(
      local.children.map((child) => child.threadId),
      [remoteWorker],
    );
  }).pipe(Effect.provide(layerTest)),
);

/** A sink at `latest` whose stream replays `events`, recording where each start asked from. */
const fakeSink = (latest: number, events: ReadonlyArray<unknown>, askedFrom: Array<number>) =>
  ({
    latestSequence: () => Effect.succeed(latest),
    stream: (input?: { readonly afterSequence?: number }) => {
      askedFrom.push(input?.afterSequence ?? 0);
      return Stream.fromIterable(
        events.map((event, index) => ({ sequence: latest + index + 1, commandId: null, event })),
      );
    },
  }) as unknown as EventSink.EventSinkV2Shape;

it.effect(
  "rebuilds on first start, resumes from its saved position, and rebuilds behind pruning",
  () =>
    Effect.gen(function* () {
      const store = yield* ProjectionStore.ProjectionStoreV2;
      const sql = yield* SqlClient.SqlClient;
      for (const threadId of [coordinator, worker, reviewer])
        yield* store.apply(threadCreated(threadId));
      yield* store.apply(
        turnItem(coordinator, 1, 1, tool("mcp__t3-code__t3_thread_send", { threadId: worker }, {})),
      );
      const askedFrom: Array<number> = [];
      const toWorker = () =>
        ThreadReferenceIndex.query(sql, { environmentId: laptop, threadId: worker }).pipe(
          Effect.map(summary),
        );

      // First start: history is read, then events after the position it read through.
      const live = turnItem(
        reviewer,
        1,
        2,
        tool("mcp__t3-code__t3_thread_read", { threadId: worker }, {}),
      );
      yield* ThreadReferenceIndex.run(sql, laptop, fakeSink(10, [live], askedFrom));
      assert.deepEqual(askedFrom, [10]);
      assert.deepEqual(yield* toWorker(), [
        `incoming ${laptop}/${coordinator} message:1`,
        `incoming ${laptop}/${reviewer} read:1`,
      ]);

      // A restart resumes from the saved position instead of reading history again.
      yield* store.apply(
        turnItem(reviewer, 2, 3, tool("mcp__t3-code__t3_thread_send", { threadId: worker }, {})),
      );
      yield* ThreadReferenceIndex.run(sql, laptop, fakeSink(20, [], askedFrom));
      assert.deepEqual(askedFrom, [10, 10]);
      assert.notInclude(yield* toWorker(), `incoming ${laptop}/${reviewer} message:1,read:1`);

      // Events it would replay were pruned, so it reads history again from the new head.
      yield* sql`
      INSERT OR REPLACE INTO orchestration_v2_projection_metadata (
        projection_name, schema_version, last_sequence, updated_at
      ) VALUES (${EVENT_LOG_PRUNED_THROUGH}, 1, 15, '2026-01-02T00:00:00.000Z')
    `;
      yield* ThreadReferenceIndex.run(sql, laptop, fakeSink(30, [], askedFrom));
      assert.deepEqual(askedFrom, [10, 10, 30]);
      // The live read was never stored as history, so only what history holds comes back.
      assert.deepEqual(yield* toWorker(), [
        `incoming ${laptop}/${coordinator} message:1`,
        `incoming ${laptop}/${reviewer} message:1`,
      ]);
    }).pipe(Effect.provide(layerTest)),
);

it.effect("starts over after an interrupted rebuild instead of staying unready", () =>
  Effect.gen(function* () {
    const store = yield* ProjectionStore.ProjectionStoreV2;
    const sql = yield* SqlClient.SqlClient;
    for (const threadId of [coordinator, worker]) yield* store.apply(threadCreated(threadId));
    yield* store.apply(
      turnItem(coordinator, 1, 1, tool("mcp__t3-code__t3_thread_send", { threadId: worker }, {})),
    );
    const askedFrom: Array<number> = [];
    yield* ThreadReferenceIndex.run(sql, laptop, fakeSink(10, [], askedFrom));

    // A later rebuild stopped part-way: the table is not ready and holds only part of history.
    yield* sql`UPDATE fork_thread_reference_state SET value = 0 WHERE key = 'ready'`;
    yield* sql`DELETE FROM fork_thread_references`;
    yield* ThreadReferenceIndex.run(sql, laptop, fakeSink(20, [], askedFrom));

    assert.deepEqual(askedFrom, [10, 20]);
    const toWorker = yield* ThreadReferenceIndex.query(sql, {
      environmentId: laptop,
      threadId: worker,
    });
    assert.isFalse(toWorker.indexing);
    assert.deepEqual(summary(toWorker), [`incoming ${laptop}/${coordinator} message:1`]);
  }).pipe(Effect.provide(layerTest)),
);

/** What a rewind past `runId` records: the run stays, marked rolled back. */
const runRolledBack = (threadId: ThreadId, runId: RunId, ordinal: number) =>
  ({
    id: EventId.make(`event:${runId}:rolled-back`),
    type: "run.updated",
    threadId,
    runId,
    providerInstanceId: modelSelection.instanceId,
    occurredAt: at(9),
    payload: {
      id: runId,
      threadId,
      ordinal,
      providerInstanceId: modelSelection.instanceId,
      modelSelection,
      providerThreadId: null,
      userMessageId: MessageId.make(`message:${runId}`),
      rootNodeId: null,
      activeAttemptId: null,
      status: "rolled_back",
      requestedAt: at(1),
      startedAt: at(1),
      completedAt: at(9),
      checkpointId: null,
      contextHandoffId: null,
    },
  }) as never;

it.effect("leaves out what a rewound run recorded, in references and in the tree", () =>
  Effect.gen(function* () {
    const store = yield* ProjectionStore.ProjectionStoreV2;
    const sql = yield* SqlClient.SqlClient;
    for (const threadId of [coordinator, worker, reviewer])
      yield* store.apply(threadCreated(threadId));
    const kept = RunId.make("run:coordinator:kept");
    const rewound = RunId.make("run:coordinator:rewound");
    yield* store.apply(
      turnItem(coordinator, 1, 1, {
        ...tool("mcp__t3-code__t3_thread_read", { threadId: worker }, {}),
        runId: kept,
      }),
    );
    yield* store.apply(
      turnItem(coordinator, 2, 2, {
        ...tool(
          "mcp__t3-code__t3_thread_launch",
          { environmentId: server },
          { threadId: remoteWorker },
        ),
        runId: rewound,
      }),
    );
    yield* store.apply(
      message(coordinator, "rewound-link", 3, {
        runId: rewound,
        text: `Asked <t3-thread://v2/${laptop}/${reviewer}>.`,
      }),
    );
    yield* ThreadReferenceIndex.rebuild(sql, laptop, 0);
    // Recorded live, after the history was read.
    yield* ThreadReferenceIndex.applyEvent(
      sql,
      laptop,
      turnItem(coordinator, 3, 4, {
        ...tool("mcp__t3-code__t3_thread_read", { threadId: reviewer }, {}),
        runId: rewound,
      }),
    );
    const fromCoordinator = () =>
      ThreadReferenceIndex.query(sql, { environmentId: laptop, threadId: coordinator }).pipe(
        Effect.map(summary),
      );
    const children = () =>
      ThreadTreeLinks.read(store, Effect.succeed(laptop), coordinator).pipe(
        Effect.map((links) => links.children.map((child) => child.threadId)),
      );
    assert.deepEqual(yield* fromCoordinator(), [
      `outgoing ${laptop}/${reviewer} link:1,read:1`,
      `outgoing ${laptop}/${worker} read:1`,
      `outgoing ${server}/${remoteWorker} launched:1`,
    ]);
    assert.deepEqual(yield* children(), [remoteWorker]);

    yield* store.apply(runRolledBack(coordinator, rewound, 2));
    assert.deepEqual(yield* fromCoordinator(), [`outgoing ${laptop}/${worker} read:1`]);
    assert.deepEqual(yield* children(), []);
  }).pipe(Effect.provide(layerTest)),
);

import { describe, expect, it } from "@effect/vitest";
import {
  ORCHESTRATION_V2_WS_METHODS,
  OrchestrationV2ThreadBoundedSnapshot,
  OrchestrationV2ThreadHistoryPage,
} from "@t3tools/contracts/orchestrationV2";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as HttpClient from "effect/http/HttpClient";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import { BearerConnectionTarget, type PreparedConnection } from "../connection/model.ts";
import { fetchEnvironmentBoundedThreadSnapshot } from "../state/boundedThreadSnapshotHttp.ts";
import { fetchEnvironmentThreadHistoryPage } from "../state/threadHistoryHttp.ts";
import { makeFakeHost } from "../../testkit/FakeHost.ts";
import { HttpAuth } from "../../testkit/story/HttpAuth.ts";
import { layerRemoteHttpClient } from "./http.ts";
import type * as Socket from "effect/socket/Socket";
import {
  createForkTrafficCounter,
  createForkTrafficReadership,
  createForkSocketAttribution,
  createForkTrafficHttpFetch,
  ForkTrafficHttpRequest,
  ForkTrafficHttpPrefetch,
  formatForkTrafficBytes,
  observeForkRemoteSocketTraffic,
  socketPayloadBytes,
  sortForkTrafficEnvironments,
} from "./forkSocketTraffic.ts";

class TestSocket implements Pick<Socket.WebSocketLike, "send" | "readyState" | "addEventListener"> {
  private readonly messageListeners = new Set<(event: Socket.WebSocketEvent) => void>();

  addEventListener(
    type: "open" | "message" | "error" | "close",
    listener: (event: Socket.WebSocketEvent) => void,
  ) {
    if (type === "message") this.messageListeners.add(listener);
  }

  emitMessage(data: unknown) {
    for (const listener of this.messageListeners) listener({ type: "message", data });
  }

  readyState = 1;
  sent = 0;
  attempts = 0;
  fail = false;
  readonly error = new Error("send failed");

  send(_data: Parameters<Socket.WebSocketLike["send"]>[0]): void {
    this.attempts++;
    if (this.fail) throw this.error;
    this.sent++;
  }
}

const received = (unclassified: bigint) => ({
  onDemand: 0n,
  backgroundOnly: 0n,
  prefetch: 0n,
  otherRpc: 0n,
  unclassified,
  http: 0n,
});

describe("desktop WebSocket traffic", () => {
  it("counts actual UTF-8 bytes and binary payload sizes without consuming bodies", () => {
    for (const value of ["", "abc", "\u0000", "é汉😀", "\ud83d", "\ude00", "x\ud83d😀\ude00y"]) {
      expect(socketPayloadBytes(value)).toBe(new TextEncoder().encode(value).length);
    }
    const array = new Uint8Array(20);
    expect(socketPayloadBytes(array.buffer)).toBe(20);
    expect(socketPayloadBytes(array.subarray(5, 9))).toBe(4);
    expect(socketPayloadBytes(new DataView(array.buffer, 3, 5))).toBe(5);
    expect(socketPayloadBytes(new Blob(["é😀"]))).toBe(6);
    expect(socketPayloadBytes(undefined)).toBe(0);
  });

  it("counts each remote receive and accepted open-socket send once across reconnects", () => {
    const traffic = createForkTrafficCounter(42);
    const target = { _tag: "BearerConnectionTarget", environmentId: "remote-a" };
    const first = new TestSocket();
    const reconnect = new TestSocket();
    const second = new TestSocket();
    const disabled = new TestSocket();
    const primary = new TestSocket();
    observeForkRemoteSocketTraffic(first, target, traffic.record);
    observeForkRemoteSocketTraffic(reconnect, target, traffic.record);
    observeForkRemoteSocketTraffic(
      second,
      { _tag: "RelayConnectionTarget", environmentId: "remote-b" },
      traffic.record,
    );
    observeForkRemoteSocketTraffic(disabled, target);
    observeForkRemoteSocketTraffic(
      primary,
      { _tag: "PrimaryConnectionTarget", environmentId: "local" },
      traffic.record,
    );

    first.emitMessage("é😀");
    first.send("abc");
    first.readyState = 3;
    first.send("ignored");
    first.readyState = 1;
    first.fail = true;
    expect(() => first.send("failed")).toThrow("send failed");

    reconnect.emitMessage(new Blob([new Uint8Array(5)]));
    reconnect.send(new Uint8Array(2));
    second.emitMessage(new ArrayBuffer(4));
    second.send("😀");
    disabled.send("ignored");
    disabled.emitMessage("ignored");
    primary.send("ignored");
    primary.emitMessage("ignored");

    expect(first.sent).toBe(2);
    expect(reconnect.sent).toBe(1);
    expect(disabled.sent).toBe(1);
    expect(primary.sent).toBe(1);
    expect(traffic.snapshot()).toEqual({
      since: 42,
      environments: [
        { environmentId: "remote-a", received: 11n, sent: 5n },
        { environmentId: "remote-b", received: 4n, sent: 4n },
      ],
      other: { received: 0n, sent: 0n },
      total: { received: 15n, sent: 9n },
      received: {
        environments: [
          { environmentId: "remote-a", ...received(11n) },
          { environmentId: "remote-b", ...received(4n) },
        ],
        other: received(0n),
        total: received(15n),
      },
    });
  });

  it("never fails a successful send or receive when its reporter throws", () => {
    const socket = new TestSocket();
    const calls: string[] = [];
    observeForkRemoteSocketTraffic(
      socket,
      { _tag: "BearerConnectionTarget", environmentId: "remote" },
      (_environmentId, direction) => {
        calls.push(direction);
        throw new Error("broken reporter");
      },
    );
    expect(() => socket.send("hello")).not.toThrow();
    expect(socket.sent).toBe(1);
    expect(() => socket.emitMessage("hello")).not.toThrow();
    expect(calls).toEqual(["sent", "received"]);
    socket.fail = true;
    let failure: unknown;
    try {
      socket.send("not sent");
    } catch (error) {
      failure = error;
    }
    expect(failure).toBe(socket.error);
    expect(socket.sent).toBe(1);
    expect(socket.attempts).toBe(2);
    expect(calls).toEqual(["sent", "received"]);
  });

  it("leaves a socket usable when it cannot install the observer", () => {
    const socket = new TestSocket();
    Object.defineProperty(socket, "send", { value: socket.send, writable: false });
    expect(() =>
      observeForkRemoteSocketTraffic(
        socket,
        { _tag: "BearerConnectionTarget", environmentId: "remote" },
        () => {
          throw new Error("broken reporter");
        },
      ),
    ).not.toThrow();
    expect(() => socket.send("hello")).not.toThrow();
    expect(socket.sent).toBe(1);
  });

  it("bounds environment records but keeps exact overflow and total counts", () => {
    const traffic = createForkTrafficCounter(42, 2);
    traffic.record("a", "received", 2);
    traffic.record("b", "sent", 3);
    const snapshot = traffic.snapshot();
    traffic.record("c", "received", 5);
    traffic.record("c", "sent", 7);
    traffic.record("a", "received", 11);
    traffic.record("b", "sent", -1);
    expect(snapshot.total).toEqual({ received: 2n, sent: 3n });
    expect(traffic.snapshot()).toEqual({
      since: 42,
      environments: [
        { environmentId: "a", received: 13n, sent: 0n },
        { environmentId: "b", received: 0n, sent: 3n },
      ],
      other: { received: 5n, sent: 7n },
      total: { received: 18n, sent: 10n },
      received: {
        environments: [
          { environmentId: "a", ...received(13n) },
          { environmentId: "b", ...received(0n) },
        ],
        other: received(5n),
        total: received(18n),
      },
    });
  });

  it("orders exact totals beyond safe integers and breaks ties without changing the snapshot", () => {
    const huge = BigInt(Number.MAX_SAFE_INTEGER);
    const rows = [
      { environmentId: "z", received: huge, sent: 1n },
      { environmentId: "small", received: 2n, sent: 1n },
      { environmentId: "a", received: 1n, sent: huge },
      { environmentId: "first", received: huge, sent: 2n },
    ];
    expect(sortForkTrafficEnvironments(rows).map((row) => row.environmentId)).toEqual([
      "first",
      "a",
      "z",
      "small",
    ]);
    expect(rows.map((row) => row.environmentId)).toEqual(["z", "small", "a", "first"]);
  });

  it("uses explicit binary units for payload bytes", () => {
    expect(formatForkTrafficBytes(0n, "en")).toBe("0 B");
    expect(formatForkTrafficBytes(1536n, "en")).toBe("1.5 KiB");
    expect(formatForkTrafficBytes(1024n ** 2n, "en")).toBe("1 MiB");
    expect(formatForkTrafficBytes(1024n ** 3n, "en")).toBe("1 GiB");
  });
});

function attributionFixture() {
  const counter = createForkTrafficCounter(0);
  const readers = createForkTrafficReadership();
  const attribution = { ...readers, classifyReceived: counter.classifyReceived };
  const makeSocket = () => createForkSocketAttribution("remote", attribution);
  const socket = makeSocket();
  const receive = (
    wire: string,
    messages: ReadonlyArray<unknown>,
    decodedWire = wire,
    target = socket,
  ) => {
    const bytes = socketPayloadBytes(wire);
    counter.record("remote", "received", bytes);
    target.received(wire, bytes);
    target.decoded(decodedWire, messages);
  };
  return { counter, readers, socket, makeSocket, receive };
}

it("classifies shared and background-only detail at receipt, preserving exact physical totals", () => {
  const { counter, readers, socket, receive } = attributionFixture();
  const hidden = readers.retain("remote", "thread", "keepAlive");
  socket.encoded({
    _tag: "Request",
    id: "1",
    tag: ORCHESTRATION_V2_WS_METHODS.subscribeThread,
    payload: { threadId: "thread" },
  });
  const chunk = { _tag: "Chunk", requestId: "1" };
  receive("x".repeat(100), [chunk]);
  const open = readers.retain("remote", "thread", "ordinary");
  const second = readers.retain("remote", "thread", "ordinary");
  receive("x".repeat(60), [chunk]);
  open();
  expect(readers.classifyThread("remote", "thread")).toBe("onDemand");
  second();
  receive("x".repeat(20), [chunk]);
  receive("x".repeat(5), [{ _tag: "Pong" }]);
  hidden();
  expect(counter.snapshot().total.received).toBe(185n);
  expect(counter.snapshot().received.total).toEqual({
    ...received(5n),
    onDemand: 60n,
    backgroundOnly: 120n,
  });
});

it("keeps split markers, mixed frames, changed readers, duplicates and reconnect IDs conservative", () => {
  const { counter, readers, socket, makeSocket, receive } = attributionFixture();
  const hidden = readers.retain("remote", "thread", "keepAlive");
  socket.encoded({
    _tag: "Request",
    id: "1",
    tag: ORCHESTRATION_V2_WS_METHODS.subscribeThread,
    payload: { threadId: "thread" },
  });
  const chunk = { _tag: "Chunk", requestId: "1" };
  const part = "\u001eé";
  receive(part, [{ _tag: "Pong" }], '{"_tag":"Pong"}');
  receive("😀", [chunk], "é😀");
  expect(counter.snapshot().received.total).toEqual({ ...received(1n), backgroundOnly: 6n });
  // An ownership change while queued makes this frame unknown rather than guessing a role.
  counter.record("remote", "received", 10);
  socket.received("x".repeat(10), 10);
  const ordinary = readers.retain("remote", "thread", "ordinary");
  socket.decoded("x".repeat(10), [chunk]);
  // One physical frame containing more than one RPC is deliberately not distributed.
  receive("x".repeat(7), [chunk, { _tag: "Exit", requestId: "1" }]);
  // Late reply after exit and same ID on a different physical socket cannot reuse the old owner.
  receive("x".repeat(3), [chunk]);
  const reconnect = makeSocket();
  reconnect.encoded({ _tag: "Request", id: "1", tag: "server.getConfig", payload: {} });
  receive("x".repeat(8), [{ _tag: "Exit", requestId: "1" }], "x".repeat(8), reconnect);
  expect(counter.snapshot().total.received).toBe(35n);
  expect(counter.snapshot().received.total).toEqual({
    ...received(21n),
    backgroundOnly: 6n,
    otherRpc: 8n,
  });
  ordinary();
  hidden();
});

it("does not reclassify bad arithmetic, malformed surrogate joins or overflowed ownership", () => {
  const { counter, readers, socket, receive } = attributionFixture();
  const hidden = readers.retain("remote", "thread", "keepAlive");
  socket.encoded({
    _tag: "Request",
    id: "1",
    tag: ORCHESTRATION_V2_WS_METHODS.subscribeThread,
    payload: { threadId: "thread" },
  });
  receive("\u001e\ud83d", [{ _tag: "Pong" }], '{"_tag":"Pong"}');
  receive("\ude00", [{ _tag: "Chunk", requestId: "1" }], "😀");
  counter.classifyReceived("remote", 8, "backgroundOnly");
  expect(counter.snapshot().received.total).toEqual(received(7n));
  hidden();
  const bounded = createForkTrafficReadership(1);
  const release = bounded.retain("remote", "one", "keepAlive");
  const extra = bounded.retain("remote", "two", "ordinary");
  expect(bounded.classifyThread("remote", "one")).toBe("unclassified");
  extra();
  expect(bounded.classifyThread("remote", "one")).toBe("backgroundOnly");
  release();
  release();
  expect(bounded.classifyThread("remote", "one")).toBe("unclassified");
  const longId = "x".repeat(513);
  const ordinary = bounded.retain("remote", "one", "ordinary");
  const generation = bounded.version();
  const second = bounded.retain("remote", "one", "ordinary");
  expect(bounded.version()).toBe(generation);
  second();
  expect(bounded.version()).toBe(generation);
  const oversized = bounded.retain("remote", longId, "keepAlive");
  expect(bounded.classifyThread("remote", longId)).toBe("unclassified");
  expect(bounded.classifyThread("remote", "one")).toBe("unclassified");
  oversized();
  expect(bounded.classifyThread("remote", "one")).toBe("onDemand");
  ordinary();
});

it.effect("counts the existing HTTP body read once, with ownership at fetch initiation", () =>
  Effect.gen(function* () {
    const counter = createForkTrafficCounter(0);
    const readers = createForkTrafficReadership();
    const hidden = readers.retain("remote", "thread", "keepAlive");
    const started = Promise.withResolvers<void>();
    const pending = Promise.withResolvers<Response>();
    const payload = JSON.stringify({ text: "é😀" });
    const response = new Response(payload);
    const read = response.arrayBuffer.bind(response);
    let reads = 0;
    response.arrayBuffer = () => {
      reads++;
      return read();
    };
    const observed = createForkTrafficHttpFetch(
      () => {
        started.resolve();
        return pending.promise;
      },
      readers.classifyThread,
      counter.recordHttp,
    );
    const url = "https://fixture.invalid/api/orchestration/threads/thread/bounded";
    const consume = HttpClient.get(url).pipe(
      Effect.flatMap((reply) =>
        Effect.gen(function* () {
          const first = yield* reply.json;
          expect(yield* reply.json).toEqual(first);
          return first;
        }),
      ),
      Effect.provide(layerRemoteHttpClient(observed)),
      Effect.provideService(ForkTrafficHttpRequest, {
        environmentId: "remote",
        threadId: "thread",
        url,
        kind: "snapshot",
      }),
    );
    const request = yield* Effect.forkScoped(consume);
    yield* Effect.promise(() => started.promise);
    const ordinary = readers.retain("remote", "thread", "ordinary");
    pending.resolve(response);
    expect(yield* Fiber.join(request)).toEqual({ text: "é😀" });
    const size = BigInt(socketPayloadBytes(payload));
    expect(reads).toBe(1);
    expect(counter.snapshot().total.received).toBe(size);
    expect(counter.snapshot().received.total).toEqual({
      ...received(0n),
      backgroundOnly: size,
      http: size,
    });
    ordinary();
    hidden();
  }),
);

it.effect(
  "does not consume HTTP bodies proactively or count failed reads; retry and prefetch are separate",
  () =>
    Effect.gen(function* () {
      const counter = createForkTrafficCounter(0);
      const failed = new Response("unused");
      const failure = new Error("cancelled");
      failed.arrayBuffer = () => Promise.reject(failure);
      let response = failed;
      const url = "https://fixture.invalid/api/orchestration/threads/thread/bounded";
      const observed = createForkTrafficHttpFetch(
        () => Promise.resolve(response),
        () => "unclassified",
        counter.recordHttp,
      );
      const request = Effect.promise(() => observed(url)).pipe(
        Effect.provideService(ForkTrafficHttpRequest, {
          environmentId: "remote",
          threadId: "thread",
          url,
          kind: "prefetch",
        }),
      );
      const cancelled = yield* request;
      expect(cancelled).toBe(failed);
      yield* Effect.promise(() => expect(cancelled.arrayBuffer()).rejects.toBe(failure));
      response = new Response("abc");
      const first = yield* request;
      expect(first).toBe(response);
      expect(counter.snapshot().total.received).toBe(0n);
      yield* Effect.promise(() => first.arrayBuffer());
      response = new Response("de");
      const retry = yield* request;
      expect(retry).toBe(response);
      yield* Effect.promise(() => retry.arrayBuffer());
      expect(counter.snapshot().received.total).toEqual({
        ...received(0n),
        prefetch: 5n,
        http: 5n,
      });
    }),
);

const encodeBounded = Schema.encodeSync(Schema.toCodecJson(OrchestrationV2ThreadBoundedSnapshot));
const encodeHistory = Schema.encodeSync(Schema.toCodecJson(OrchestrationV2ThreadHistoryPage));

it.effect(
  "measures actual scoped authenticated bounded snapshot and history responses, including idle prefetch",
  () =>
    Effect.gen(function* () {
      const environmentId = EnvironmentId.make("traffic-http-auth-fixture");
      const host = yield* makeFakeHost({
        environmentId,
        httpBaseUrl: "https://traffic-http-fixture.invalid",
      });
      const target = new BearerConnectionTarget({
        environmentId,
        label: "Fixture",
        connectionId: "fixture-connection",
      });
      const prepared: PreparedConnection = {
        environmentId,
        label: "Fixture",
        target,
        descriptor: host.descriptor,
        httpBaseUrl: host.httpBaseUrl,
        socketUrl: host.wsBaseUrl + "/ws",
        httpAuthorization: { _tag: "Bearer", token: "fixture-token" },
      };
      const threadId = HttpAuth.BOUNDED_THREAD.projection.thread.id;
      const boundedBody = JSON.stringify(encodeBounded(HttpAuth.BOUNDED_THREAD));
      const historyBody = JSON.stringify(encodeHistory(HttpAuth.THREAD_HISTORY));
      const boundedPath = "/api/orchestration/threads/" + encodeURIComponent(threadId) + "/bounded";
      const historyPath = "/api/orchestration/threads/" + encodeURIComponent(threadId) + "/history";
      let reads = 0;
      const responseFor = (body: string) => {
        const response = new Response(body, { headers: { "content-type": "application/json" } });
        const read = response.arrayBuffer.bind(response);
        response.arrayBuffer = () => {
          reads++;
          return read();
        };
        return response;
      };
      host.setHttpHandler(boundedPath, () => Effect.succeed(responseFor(boundedBody)));
      host.setHttpHandler(historyPath, () => Effect.succeed(responseFor(historyBody)));

      const counter = createForkTrafficCounter(0);
      const readers = createForkTrafficReadership();
      const hidden = readers.retain(environmentId, threadId, "keepAlive");
      const fetch = createForkTrafficHttpFetch(
        (input, init) =>
          host.handleFetch(
            new URL(input instanceof Request ? input.url : String(input)),
            init ?? {},
          ),
        readers.classifyThread,
        counter.recordHttp,
      );
      const layer = layerRemoteHttpClient(fetch);
      const input = { prepared, threadId, signer: Option.none() };
      const snapshot = yield* fetchEnvironmentBoundedThreadSnapshot(input).pipe(
        Effect.provide(layer),
      );
      expect(snapshot.snapshotSequence).toBe(HttpAuth.BOUNDED_THREAD.snapshotSequence);
      const history = yield* fetchEnvironmentThreadHistoryPage({
        ...input,
        cursor: "older-page",
      }).pipe(Effect.provide(layer));
      expect(history.snapshotSequence).toBe(HttpAuth.THREAD_HISTORY.snapshotSequence);
      hidden();
      yield* fetchEnvironmentBoundedThreadSnapshot(input).pipe(
        Effect.provideService(ForkTrafficHttpPrefetch, true),
        Effect.provide(layer),
      );
      const boundedBytes = BigInt(socketPayloadBytes(boundedBody));
      const historyBytes = BigInt(socketPayloadBytes(historyBody));
      expect(reads).toBe(3);
      expect(host.httpRequests.map((request) => request.pathname)).toEqual([
        boundedPath,
        historyPath,
        boundedPath,
      ]);
      expect(host.httpRequests.map((request) => request.headers.authorization)).toEqual([
        "Bearer fixture-token",
        "Bearer fixture-token",
        "Bearer fixture-token",
      ]);
      expect(counter.snapshot().total.received).toBe(boundedBytes * 2n + historyBytes);
      expect(counter.snapshot().received.total).toEqual({
        ...received(0n),
        backgroundOnly: boundedBytes,
        onDemand: historyBytes,
        prefetch: boundedBytes,
        http: boundedBytes * 2n + historyBytes,
      });
    }),
);

it("reports separate physical receipt corrections to history, preserving split marker and unknown frames", () => {
  const readers = createForkTrafficReadership();
  const counter = createForkTrafficCounter(0);
  const receipts: Array<{
    bytes: number;
    classified: number;
    category?: string;
    project?: string;
  }> = [];
  let metadataVersion = 0;
  const socket = createForkSocketAttribution("remote", {
    ...readers,
    classifyReceived: counter.classifyReceived,
    metadataVersion: () => metadataVersion,
    threadMetadata: () => ({ harness: "codex", project: "project-a" }),
    observePhysicalReceived: (_environment, bytes) => {
      const row = { bytes, classified: 0 } as (typeof receipts)[number];
      receipts.push(row);
      return (amount, category, meta) => {
        row.classified += amount;
        row.category = category;
        if (meta?.project) row.project = meta.project;
      };
    },
  });
  const release = readers.retain("remote", "thread", "keepAlive");
  socket.encoded({
    _tag: "Request",
    id: "1",
    tag: ORCHESTRATION_V2_WS_METHODS.subscribeThread,
    payload: { threadId: "thread" },
  });
  const chunk = { _tag: "Chunk", requestId: "1" };
  const receive = (wire: string, decoded: string, messages: readonly unknown[]) => {
    const bytes = socketPayloadBytes(wire);
    counter.record("remote", "received", bytes);
    socket.received(wire, bytes);
    socket.decoded(decoded, messages);
  };
  receive("\u001eé", '{"_tag":"Pong"}', [{ _tag: "Pong" }]);
  receive("😀", "é😀", [chunk]);
  expect(receipts.slice(0, 2)).toEqual([
    { bytes: 3, classified: 2, category: "backgroundOnly", project: "project-a" },
    { bytes: 4, classified: 4, category: "backgroundOnly", project: "project-a" },
  ]);
  counter.record("remote", "received", 3);
  socket.received("abc", 3);
  metadataVersion++;
  socket.decoded("abc", [chunk]);
  expect(receipts[2]).toEqual({ bytes: 3, classified: 3, category: "backgroundOnly" });
  socket.disable();
  receive("z", "z", [chunk]);
  expect(receipts[3]).toEqual({ bytes: 1, classified: 0 });
  expect(counter.snapshot().total.received).toBe(11n);
  expect(counter.snapshot().received.total.backgroundOnly).toBe(9n);
  release();
});

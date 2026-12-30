import { expect, it } from "@effect/vitest";
import {
  ORCHESTRATION_V2_WS_METHODS,
  OrchestrationV2ThreadStreamItem,
} from "@t3tools/contracts/orchestrationV2";
import { splitSocketFrame } from "@t3tools/shared/socketFrameParts";
import * as Schema from "effect/Schema";

import {
  createForkTrafficCounter,
  createForkTrafficReadership,
} from "../src/rpc/forkSocketTraffic.ts";
import * as Story from "../testkit/story/Story.ts";

const { Rpc } = Story;

it.effect("observes remote RPC payloads without changing session behavior", () => {
  const remote = Rpc.box("traffic-remote");
  const primary = Rpc.box("traffic-primary");
  const disabled = Rpc.box("traffic-disabled");
  const counter = createForkTrafficCounter(0);
  let beforePong = 0n;
  const sessionOptions = {
    onForkSocketTraffic: (...args: Parameters<typeof counter.record>) => {
      counter.record(...args);
      // The actual session and its probe must still work when diagnostics fail.
      throw new Error("broken reporter");
    },
  };
  return Story.make({ name: "fork-traffic", hosts: [remote, primary, disabled] })(
    Rpc.openDirect(remote, { sessionOptions }),
    Rpc.expectSocket(remote, "counts the actual frames sent by the session", (socket) => {
      const sent = socket.sent.reduce(
        (total, data) => total + BigInt(new TextEncoder().encode(data).length),
        0n,
      );
      const snapshot = counter.snapshot();
      expect(snapshot.environments).toHaveLength(1);
      expect(snapshot.environments[0]?.environmentId).toBe(remote.environmentId);
      expect(snapshot.total.sent).toBe(sent);
      expect(snapshot.total.received > 0n).toBe(true);
      beforePong = snapshot.total.received;
    }),
    Rpc.sendPong(remote),
    Story.settle(1),
    Rpc.expectSession(remote, "counts one delivered Pong exactly", () => {
      const pongBytes = new TextEncoder().encode(JSON.stringify({ _tag: "Pong" })).length;
      expect(counter.snapshot().total.received).toBe(beforePong + BigInt(pongBytes));
    }),
    Rpc.probe(remote),
    Rpc.expectDirectOpen(remote),
    Rpc.closeDirect(remote),

    Rpc.openDirect(primary, { sessionOptions, target: "primary" }),
    Rpc.probe(primary),
    Rpc.expectDirectOpen(primary),
    Rpc.closeDirect(primary),
    Rpc.openDirect(disabled),
    Rpc.probe(disabled),
    Rpc.expectSession(disabled, "primary and opt-out sessions have no traffic rows", () => {
      expect(counter.snapshot().environments.map((entry) => entry.environmentId)).toEqual([
        remote.environmentId,
      ]);
    }),
    Rpc.closeDirect(disabled),
  );
});

it.effect(
  "uses the actual session serializer and leaves protocol control bytes unclassified",
  () => {
    const remote = Rpc.box("attributed-remote");
    const counter = createForkTrafficCounter(0);
    const readers = createForkTrafficReadership();
    let before = 0n;
    let unknown = 0n;
    const sessionOptions = {
      onForkSocketTraffic: counter.record,
      forkTrafficAttribution: { ...readers, classifyReceived: counter.classifyReceived },
    };
    return Story.make({ name: "fork-traffic-attribution", hosts: [remote] })(
      Rpc.openDirect(remote, { sessionOptions }),
      Rpc.probe(remote),
      Rpc.expectSession(remote, "actual encoded request and decoded replies are attributed", () => {
        const snapshot = counter.snapshot();
        expect(snapshot.received.total.otherRpc).toBeGreaterThan(0n);
        before = snapshot.total.received;
        unknown = snapshot.received.total.unclassified;
        expect(snapshot.received.total.otherRpc + unknown).toBe(before);
      }),
      Rpc.sendPong(remote),
      Story.settle(1),
      Rpc.expectSession(remote, "physical Pong counted once as unclassified", () => {
        const bytes = BigInt(new TextEncoder().encode(JSON.stringify({ _tag: "Pong" })).length);
        expect(counter.snapshot().total.received).toBe(before + bytes);
        expect(counter.snapshot().received.total.unclassified).toBe(unknown + bytes);
      }),
      Rpc.closeDirect(remote),
    );
  },
);

const encodeThreadItem = Schema.encodeSync(Schema.toCodecJson(OrchestrationV2ThreadStreamItem));
const encodeWire = Schema.encodeUnknownSync(Schema.fromJsonString(Schema.Unknown));
const bytesOf = (wire: string) => BigInt(new TextEncoder().encode(wire).length);

it.effect(
  "attributes the same real thread stream across shared readership and split physical frames",
  () => {
    const remote = Rpc.box("thread-traffic-remote");
    const counter = createForkTrafficCounter(0);
    const readers = createForkTrafficReadership();
    const projection = Story.Thread.projection({ title: "Unicode é汉😀" });
    const threadId = projection.thread.id;
    const snapshot = encodeThreadItem(Story.Thread.snapshot(1, projection));
    const shared = encodeThreadItem(Story.Thread.titleEvent(projection, 2, "Shared é😀"));
    const hidden = encodeThreadItem(Story.Thread.titleEvent(projection, 3, "Hidden 汉😀"));
    const partBytes = 48;
    let requestId: string | number = "";
    let baseline = counter.snapshot();
    let stopKeepAlive = () => {};
    let stopOrdinary = () => {};
    const wireFor = (value: unknown) => encodeWire({ _tag: "Chunk", requestId, values: [value] });
    const partOverhead = () => BigInt(splitSocketFrame(wireFor(snapshot), partBytes).length - 1);
    const sessionOptions = {
      onForkSocketTraffic: counter.record,
      forkTrafficAttribution: { ...readers, classifyReceived: counter.classifyReceived },
    };
    return Story.make({ name: "fork-real-thread-traffic", hosts: [remote] })(
      Rpc.recordStream(remote, ORCHESTRATION_V2_WS_METHODS.subscribeThread),
      Rpc.openDirect(remote, { sessionOptions }),
      Story.do("hidden keep-alive reader", () => {
        stopKeepAlive = readers.retain(remote.environmentId, threadId, "keepAlive");
      }),
      Rpc.subscribeStream(remote, "thread", {
        method: ORCHESTRATION_V2_WS_METHODS.subscribeThread,
        input: { threadId },
      }),
      Rpc.expectRequests(
        remote,
        ORCHESTRATION_V2_WS_METHODS.subscribeThread,
        "one actual thread stream",
        (requests) => {
          expect(requests).toHaveLength(1);
          requestId = requests[0]!.id;
          expect(partOverhead()).toBeGreaterThan(0n);
          baseline = counter.snapshot();
        },
      ),
      Rpc.sendStreamChunks(remote, "thread", [snapshot], { partBytes }),
      Rpc.expectSession(
        remote,
        "completed Unicode snapshot and physical split marker bytes",
        () => {
          const current = counter.snapshot();
          expect(current.total.received - baseline.total.received).toBe(
            bytesOf(wireFor(snapshot)) + partOverhead(),
          );
          expect(
            current.received.total.backgroundOnly - baseline.received.total.backgroundOnly,
          ).toBe(bytesOf(wireFor(snapshot)));
          expect(current.received.total.unclassified - baseline.received.total.unclassified).toBe(
            partOverhead(),
          );
        },
      ),
      Story.do("open ordinary reader on same subscription", () => {
        stopOrdinary = readers.retain(remote.environmentId, threadId, "ordinary");
      }),
      Rpc.sendStreamChunks(remote, "thread", [shared]),
      Story.do("close ordinary reader while keep-alive stays mounted", () => stopOrdinary()),
      Rpc.sendStreamChunks(remote, "thread", [hidden]),
      Rpc.finishStream(remote, "thread"),
      Rpc.expectRequests(
        remote,
        ORCHESTRATION_V2_WS_METHODS.subscribeThread,
        "no additional detail stream",
        (requests) => expect(requests).toHaveLength(1),
      ),
      Rpc.expectSession(
        remote,
        "actual chunks, exit, and split overhead conserve received bytes",
        () => {
          const current = counter.snapshot();
          const exitBytes = bytesOf(
            encodeWire({ _tag: "Exit", requestId, exit: { _tag: "Success", value: null } }),
          );
          expect(current.received.total.onDemand - baseline.received.total.onDemand).toBe(
            bytesOf(wireFor(shared)),
          );
          expect(
            current.received.total.backgroundOnly - baseline.received.total.backgroundOnly,
          ).toBe(bytesOf(wireFor(snapshot)) + bytesOf(wireFor(hidden)) + exitBytes);
          expect(current.total.received - baseline.total.received).toBe(
            bytesOf(wireFor(snapshot)) +
              bytesOf(wireFor(shared)) +
              bytesOf(wireFor(hidden)) +
              exitBytes +
              partOverhead(),
          );
          const { onDemand, backgroundOnly, prefetch, otherRpc, unclassified } =
            current.received.total;
          expect(onDemand + backgroundOnly + prefetch + otherRpc + unclassified).toBe(
            current.total.received,
          );
        },
      ),
      Story.do("release final keeper", () => stopKeepAlive()),
      Rpc.closeDirect(remote),
    );
  },
);

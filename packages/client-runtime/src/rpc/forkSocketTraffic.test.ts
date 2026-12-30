import { describe, expect, it } from "vite-plus/test";
import type * as Socket from "effect/socket/Socket";
import {
  createForkTrafficCounter,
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

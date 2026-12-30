import { expect, it } from "@effect/vitest";

import { createForkTrafficCounter } from "../src/rpc/forkSocketTraffic.ts";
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

// oxlint-disable effecttsgo/node-builtin-import -- Test-only socket fixture; makes no network request.
import * as NodeNet from "node:net";
import * as Effect from "effect/Effect";
import { vi } from "vite-plus/test";

/** Model a host without a cloud metadata service, independent of the test runner's network. */
export const simulateNoCloudMetadata = () =>
  Effect.acquireRelease(
    Effect.sync(() =>
      vi.spyOn(NodeNet, "connect").mockImplementationOnce(() => {
        const socket = new NodeNet.Socket();
        queueMicrotask(() => socket.destroy());
        return socket;
      }),
    ),
    (probe) => Effect.sync(() => probe.mockRestore()),
  );

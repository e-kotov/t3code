import * as Effect from "effect/Effect";
import * as Schema from "effect/Schema";
import { UtilitySnapshot } from "@t3tools/contracts/fork/deviceUtilities";
import * as DesktopIpc from "../ipc/DesktopIpc.ts";
import * as DesktopEnvironment from "../app/DesktopEnvironment.ts";
import { DeviceUtilitiesRuntime } from "./DeviceUtilitiesRuntime.ts";

class DeviceUtilitiesError extends Schema.TaggedError<DeviceUtilitiesError>()(
  "DeviceUtilitiesError",
  { detail: Schema.String },
) {
  override get message() {
    return this.detail;
  }
}

export const installDeviceUtilities = Effect.fn("desktop.utilities.install")(function* () {
  const ipc = yield* DesktopIpc.DesktopIpc;
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  const runtime = new DeviceUtilitiesRuntime(environment.homeDirectory);
  const call = <A>(operation: () => Promise<A>) =>
    Effect.tryPromise({
      try: operation,
      catch: (cause) => new DeviceUtilitiesError({ detail: String(cause) }),
    });
  yield* Effect.addFinalizer(() => Effect.sync(() => runtime.dispose()));
  yield* ipc.handle(
    DesktopIpc.makeIpcMethod({
      channel: "desktop:utilities-snapshot",
      payload: Schema.Void,
      result: UtilitySnapshot,
      handler: () => call(() => runtime.snapshot()),
    }),
  );
  yield* ipc.handle(
    DesktopIpc.makeIpcMethod({
      channel: "desktop:utilities-reload",
      payload: Schema.Void,
      result: UtilitySnapshot,
      handler: () => call(() => runtime.reload()),
    }),
  );
  yield* ipc.handle(
    DesktopIpc.makeIpcMethod({
      channel: "desktop:utilities-check",
      payload: Schema.Void,
      result: Schema.Void,
      handler: () => call(() => runtime.check()),
    }),
  );
  yield* ipc.handle(
    DesktopIpc.makeIpcMethod({
      channel: "desktop:utilities-active",
      payload: Schema.Struct({ active: Schema.Boolean }),
      result: Schema.Void,
      handler: ({ active }, event) =>
        call(() => runtime.active(String(event?.sender.id ?? "unknown"), active)),
    }),
  );
  yield* ipc.handle(
    DesktopIpc.makeIpcMethod({
      channel: "desktop:utilities-action",
      payload: Schema.Struct({
        serviceId: Schema.String,
        actionId: Schema.String,
        revision: Schema.Int,
      }),
      result: Schema.Void,
      handler: ({ serviceId, actionId, revision }) =>
        call(() => runtime.action(serviceId, actionId, revision)),
    }),
  );
});

import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { expect, it } from "@effect/vitest";
import { vi } from "vite-plus/test";
import * as Deferred from "effect/Deferred";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Config from "../config.ts";
import * as Environment from "../environment/ServerEnvironment.ts";
import * as Sqlite from "../persistence/Sqlite.ts";
import * as ConnectDevices from "../persistence/AuthConnectDevices.ts";
import * as Policy from "../policy/ManagedPolicy.ts";
import * as Secrets from "./ServerSecretStore.ts";
import * as Auth from "./EnvironmentAuth.ts";
import * as Grants from "./PairingGrantStore.ts";
import * as Sessions from "./SessionStore.ts";

const makeLayer = (policy?: Parameters<typeof Policy.layerTest>[0]) =>
  Auth.layer.pipe(
    Layer.provide(Policy.layerTest(policy)),
    Layer.provideMerge(Sqlite.layerMemory),
    Layer.provide(Secrets.layer),
    Layer.provide(Environment.layerIdentity),
    Layer.provide(Config.layerTest(process.cwd(), { prefix: "t3-greptile-repro-" })),
    Layer.provide(NodeServices.layer),
    Layer.provide(NodeCrypto.layer),
  );

it.effect("serializes approval with device revocation so trust cannot be restored", () =>
  Effect.gen(function* () {
    const auth = yield* Auth.EnvironmentAuth;
    const devices = yield* ConnectDevices.AuthConnectDeviceRepository;
    const grants = yield* Grants.PairingGrantStore;
    const revokeEntered = yield* Deferred.make<void>();
    const originalRevoke = grants.revokeConnectDevice;
    using _revoke = vi
      .spyOn(grants, "revokeConnectDevice")
      .mockImplementation((key) =>
        Deferred.succeed(revokeEntered, undefined).pipe(Effect.andThen(originalRevoke(key))),
      );
    const key = "greptile-review-race-key";
    yield* auth.issueConnectCredential({ proofKeyThumbprint: key, requireApproval: true });
    const request = (yield* auth.listPairingLinks()).find(
      (x) => x.connectDeviceRequest !== undefined,
    )!;
    const approvalEntered = yield* Deferred.make<void>();
    const resume = yield* Deferred.make<void>();
    const original = devices.trustFromActiveConnectRequest;
    using _approve = vi
      .spyOn(devices, "trustFromActiveConnectRequest")
      .mockImplementation((input) =>
        input.pairingLinkId === request.id
          ? Deferred.succeed(approvalEntered, undefined).pipe(
              Effect.andThen(Deferred.await(resume)),
              Effect.andThen(original(input)),
            )
          : original(input),
      );
    const approval = yield* auth.approveConnectDevice(request.id).pipe(Effect.forkChild);
    yield* Deferred.await(approvalEntered);
    const revocation = yield* auth
      .revokeConnectDevice(key)
      .pipe(Effect.forkChild({ startImmediately: true }));
    const revocationEnteredDuringApproval = yield* Deferred.isDone(revokeEntered);
    yield* Deferred.succeed(resume, undefined);
    expect(yield* Fiber.join(approval)).toBe(true);
    yield* Fiber.join(revocation);
    expect(revocationEnteredDuringApproval).toBe(false);
    expect(yield* auth.listConnectDevices()).toEqual([]);
    const retry = yield* auth.issueConnectCredential({
      proofKeyThumbprint: key,
      requireApproval: true,
    });
    const error = yield* auth
      .exchangeBootstrapCredentialForAccessToken(
        retry.credential,
        undefined,
        { deviceType: "desktop" },
        {
          proofKeyThumbprint: key,
        },
      )
      .pipe(Effect.flip);
    expect(error._tag).toBe("ServerAuthConnectApprovalPendingError");
  }).pipe(Effect.scoped, Effect.provide(makeLayer())),
);

it.effect("does not renew a device-key session when managed policy forbids remote clients", () =>
  Effect.gen(function* () {
    const auth = yield* Auth.EnvironmentAuth;
    const sessions = yield* Sessions.SessionStore;
    const proofKeyThumbprint = "renewal-policy-test-key";
    const access = yield* sessions.issue({
      subject: "one-time-token",
      method: "dpop-access-token",
      proofKeyThumbprint,
      ttl: Duration.hours(1),
      renewalWindow: Duration.days(30),
    });
    const error = yield* auth
      .renewAccessToken(
        access.token,
        proofKeyThumbprint,
        Effect.die("Denied renewal must not consume the proof."),
      )
      .pipe(Effect.flip);
    expect(error._tag).toBe("ServerAuthInvalidCredentialError");
  }).pipe(
    Effect.scoped,
    Effect.provide(
      makeLayer({
        schemaVersion: 1,
        organization: "Example Corp",
        limits: { clients: ["desktop", "local-browser"] },
      }),
    ),
  ),
);

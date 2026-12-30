import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer";
import { expect, it } from "@effect/vitest";
import * as Context from "effect/Context";
import * as Deferred from "effect/Deferred";
import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Queue from "effect/Queue";
import * as Ref from "effect/Ref";
import * as References from "effect/References";
import * as SqlClient from "effect/sql/SqlClient";
import * as TestClock from "effect/testing/TestClock";
import type { ExecutionEnvironmentDescriptor } from "@t3tools/contracts/environment";
import * as ServerSecretStore from "../auth/ServerSecretStore.ts";
import * as PeerLinks from "./PeerLinks.ts";
import {
  descriptorOf,
  layerLinkingEnvironment,
  servePeer,
  type ServedPeer,
} from "./PeerLinks.testkit.ts";

const laptop = descriptorOf("environment-laptop", "Laptop");
const box = descriptorOf("environment-box", "Box");
const serveB = (descriptor: ExecutionEnvironmentDescriptor) => servePeer(descriptor, Layer.empty);
const linkedSessions = (b: ServedPeer) => b.linkedSessions;
const serveApart = (descriptor: ExecutionEnvironmentDescriptor) =>
  Layer.build(Layer.fresh(NodeHttpServer.layerTest)).pipe(
    Effect.flatMap((server) => serveB(descriptor).pipe(Effect.provideContext(server))),
  );
const makeA = (
  descriptor: ExecutionEnvironmentDescriptor,
  secrets?: typeof ServerSecretStore.layer,
) =>
  layerLinkingEnvironment(descriptor, secrets).pipe(
    Layer.build,
    Effect.map((context) => ({
      links: Context.get(context, PeerLinks.PeerLinks),
      sql: Context.get(context, SqlClient.SqlClient),
      secrets: Context.get(context, ServerSecretStore.ServerSecretStore),
    })),
  );

const removeFailureLayer = (attempts: Ref.Ref<ReadonlyArray<string>>, failures: number) =>
  Layer.effect(
    ServerSecretStore.ServerSecretStore,
    ServerSecretStore.make.pipe(
      Effect.map((store) =>
        ServerSecretStore.ServerSecretStore.of({
          ...store,
          remove: (name) =>
            Ref.updateAndGet(attempts, (existing) => [...existing, name]).pipe(
              Effect.flatMap((names) =>
                names.length <= failures
                  ? Effect.fail(
                      new ServerSecretStore.SecretStoreRemoveError({
                        resource: "test secret",
                        cause: "injected cleanup failure",
                      }),
                    )
                  : store.remove(name),
              ),
            ),
        }),
      ),
    ),
  );

it.effect(
  "forget attempts revocation and identifies the orphan even when local cleanup fails and logs are disabled",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        const attempts = yield* Ref.make<ReadonlyArray<string>>([]);
        const secrets = removeFailureLayer(attempts, 2);
        const b = yield* serveB(box);
        const a = yield* makeA(laptop, secrets);
        const pairing = yield* b.auth.issuePairingCredential({
          access: "auto",
          purpose: "peer-link",
        });
        yield* a.links.link({ url: b.url, pairingCode: pairing.credential, access: "auto" });
        const rows = yield* a.sql<{
          secret_name: string;
        }>`SELECT secret_name FROM peer_environment_links WHERE environment_id = ${box.environmentId}`;
        const secretName = rows[0]!.secret_name;
        const result = yield* a.links
          .unlink(box.environmentId)
          .pipe(Effect.provideService(References.MinimumLogLevel, "None"));
        expect(result).toEqual({
          removed: true,
          endedThere: true,
          localSecretRemoved: false,
          localSecretCleanupId: secretName,
        });
        expect(secretName).toMatch(/^peer-link-[0-9a-f]{32}$/);
        expect(yield* linkedSessions(b)).toEqual([]);
        expect(yield* Ref.get(attempts)).toEqual([secretName, secretName]);
        expect(Option.isNone(yield* a.links.get(box.environmentId))).toBe(true);
        expect((yield* a.links.resolve(box.environmentId).pipe(Effect.flip)).reason).toBe(
          "unknown_link",
        );
        expect(yield* a.links.unlink(box.environmentId)).toEqual({
          removed: false,
          endedThere: false,
        });
        expect(yield* Ref.get(attempts)).toEqual([secretName, secretName]);
      }),
    ).pipe(Effect.provide(NodeHttpServer.layerTest)),
);

it.effect(
  "forget reports remote revocation unconfirmed when both local cleanup and peer identity fail",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        const attempts = yield* Ref.make<ReadonlyArray<string>>([]);
        const secrets = removeFailureLayer(attempts, 2);
        const b = yield* serveB(box);
        const a = yield* makeA(laptop, secrets);
        const pairing = yield* b.auth.issuePairingCredential({
          access: "auto",
          purpose: "peer-link",
        });
        yield* a.links.link({ url: b.url, pairingCode: pairing.credential, access: "auto" });
        const other = yield* serveApart(descriptorOf("environment-other", "Other"));
        yield* a.sql`UPDATE peer_environment_links SET urls_json = ${JSON.stringify([other.url])}`;
        const result = yield* a.links.unlink(box.environmentId);
        expect(result).toEqual({
          removed: true,
          endedThere: false,
          localSecretRemoved: false,
          localSecretCleanupId: (yield* Ref.get(attempts))[0],
        });
        expect(yield* linkedSessions(b)).toHaveLength(1);
        expect(yield* linkedSessions(other)).toEqual([]);
        expect(yield* Ref.get(attempts)).toHaveLength(2);
        expect(Option.isNone(yield* a.links.get(box.environmentId))).toBe(true);
      }),
    ).pipe(Effect.provide(NodeHttpServer.layerTest)),
);

it.effect("a bounded local cleanup retry can recover without a second peer revocation", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const attempts = yield* Ref.make<ReadonlyArray<string>>([]);
      const b = yield* serveB(box);
      const a = yield* makeA(laptop, removeFailureLayer(attempts, 1));
      yield* a.links.link({
        url: b.url,
        pairingCode: (yield* b.auth.issuePairingCredential({
          access: "auto",
          purpose: "peer-link",
        })).credential,
        access: "auto",
      });
      expect(yield* a.links.unlink(box.environmentId)).toEqual({ removed: true, endedThere: true });
      const names = yield* Ref.get(attempts);
      expect(names).toHaveLength(2);
      expect(names[0]).toBe(names[1]);
      expect(yield* linkedSessions(b)).toEqual([]);
    }),
  ).pipe(Effect.provide(NodeHttpServer.layerTest)),
);

it.effect("a pre-delete storage error neither removes the secret nor revokes the peer", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const attempts = yield* Ref.make<ReadonlyArray<string>>([]);
      const b = yield* serveB(box);
      const a = yield* makeA(laptop, removeFailureLayer(attempts, 2));
      yield* a.links.link({
        url: b.url,
        pairingCode: (yield* b.auth.issuePairingCredential({
          access: "auto",
          purpose: "peer-link",
        })).credential,
        access: "auto",
      });
      yield* a.sql`DROP TABLE peer_environment_links`;
      expect((yield* a.links.unlink(box.environmentId).pipe(Effect.flip)).reason).toBe("storage");
      expect(yield* Ref.get(attempts)).toEqual([]);
      expect(yield* linkedSessions(b)).toHaveLength(1);
    }),
  ).pipe(Effect.provide(NodeHttpServer.layerTest)),
);

it.effect(
  "cancelling Forget after deletion finishes original credential cleanup and peer revocation",
  () =>
    Effect.scoped(
      Effect.gen(function* () {
        const entered = yield* Deferred.make<string>();
        const release = yield* Deferred.make<void>();
        const removed = yield* Ref.make<ReadonlyArray<string>>([]);
        const secrets = Layer.effect(
          ServerSecretStore.ServerSecretStore,
          ServerSecretStore.make.pipe(
            Effect.map((store) =>
              ServerSecretStore.ServerSecretStore.of({
                ...store,
                remove: (name) =>
                  Deferred.succeed(entered, name).pipe(
                    Effect.andThen(Deferred.await(release)),
                    Effect.andThen(store.remove(name)),
                    Effect.tap(() => Ref.update(removed, (names) => [...names, name])),
                  ),
              }),
            ),
          ),
        );
        const b = yield* serveB(box);
        const a = yield* makeA(laptop, secrets);
        yield* a.links.link({
          url: b.url,
          pairingCode: (yield* b.auth.issuePairingCredential({
            access: "auto",
            purpose: "peer-link",
          })).credential,
          access: "auto",
        });
        const unlinking = yield* a.links.unlink(box.environmentId).pipe(Effect.forkScoped());
        yield* Effect.addFinalizer(() => Deferred.succeed(release, undefined));
        const name = yield* Deferred.await(entered);
        expect(Option.isNone(yield* a.links.get(box.environmentId))).toBe(true);
        const interrupted = yield* Fiber.interrupt(unlinking).pipe(
          Effect.forkScoped({ startImmediately: true }),
        );
        yield* Deferred.succeed(release, undefined);
        yield* Fiber.join(interrupted);
        expect(yield* Ref.get(removed)).toEqual([name]);
        expect(Option.isNone(yield* a.secrets.get(name))).toBe(true);
        expect(yield* linkedSessions(b)).toEqual([]);
      }),
    ).pipe(Effect.provide(NodeHttpServer.layerTest)),
);

it.effect("Forget remains bounded when the peer stops answering after linking", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const b = yield* serveB(box);
      const a = yield* makeA(laptop);
      yield* a.links.link({
        url: b.url,
        pairingCode: (yield* b.auth.issuePairingCredential({
          access: "auto",
          purpose: "peer-link",
        })).credential,
        access: "auto",
      });
      const rows = yield* a.sql<{
        secret_name: string;
      }>`SELECT secret_name FROM peer_environment_links WHERE environment_id = ${box.environmentId}`;
      const name = rows[0]!.secret_name;
      yield* Ref.set(b.asleep, true);
      const unlinking = yield* a.links.unlink(box.environmentId).pipe(Effect.forkScoped());
      yield* Queue.take(b.unanswered);
      yield* TestClock.adjust(Duration.seconds(3));
      expect(yield* Fiber.join(unlinking)).toEqual({ removed: true, endedThere: false });
      expect(Option.isNone(yield* a.links.get(box.environmentId))).toBe(true);
      expect(Option.isNone(yield* a.secrets.get(name))).toBe(true);
      expect(yield* linkedSessions(b)).toHaveLength(1);
    }),
  ).pipe(Effect.provide(NodeHttpServer.layerTest)),
);

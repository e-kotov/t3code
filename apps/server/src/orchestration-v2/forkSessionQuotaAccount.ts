import type { ProviderDriverKind } from "@t3tools/contracts/providerInstance";
import type {
  ProviderAdapter,
  ProviderAdapterEvent,
} from "@t3tools/provider-core/server/ProviderAdapter";
import { forkQuotaAccountId } from "@t3tools/shared/forkAccountFingerprintEmail";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Predicate from "effect/Predicate";
import type * as Scope from "effect/Scope";
import * as Stream from "effect/Stream";
import { ClaudeAgentSdkQueryRunner } from "./Adapters/ClaudeAdapterSupport.ts";

type Adapter = ProviderAdapter["Service"];
type Account = Effect.Effect<string | undefined>;

/** Names the account on each usage limit that ended a turn, when the session can still prove it. */
const stampLimits = (event: ProviderAdapterEvent, account: Account) =>
  event.type === "turn.terminal" &&
  event.status === "failed" &&
  event.failure.class === "usage_limit"
    ? Effect.map(account, (planQuotaAccount) =>
        planQuotaAccount === undefined ? event : { ...event, planQuotaAccount },
      )
    : Effect.succeed(event);

const withLimitAccounts = (
  adapter: Adapter,
  accountOf: (
    input: Parameters<Adapter["openSession"]>[0],
  ) => Effect.Effect<Account, never, Scope.Scope>,
): Adapter => ({
  ...adapter,
  openSession: Effect.fnUntraced(function* (input) {
    const account = yield* accountOf(input);
    const session = yield* adapter.openSession(input);
    return {
      ...session,
      events: Stream.mapEffect(session.events, (event) => stampLimits(event, account)),
    };
  }),
});

/** The account, if the sign-in is the same now as when the session opened. */
export const withSignedInQuotaAccount =
  (driver: ProviderDriverKind, allowed: Effect.Effect<boolean>, email: Account) =>
  <E, R>(create: Effect.Effect<Adapter, E, R>) => {
    const signedIn = Effect.map(
      Effect.flatMap(allowed, (reads) => (reads ? email : Effect.undefined)),
      (address) => (address ? forkQuotaAccountId({ driver, email: address }) : undefined),
    );
    return Effect.map(create, (adapter) =>
      withLimitAccounts(adapter, () =>
        Effect.map(signedIn, (opened) =>
          Effect.map(signedIn, (now) => (now === opened ? now : undefined)),
        ),
      ),
    );
  };

/** The address a Claude process signed in with. A key or another API spends no plan quota. */
const claudeProcessEmail = (initialization: unknown) => {
  const account = Predicate.hasProperty(initialization, "account")
    ? initialization.account
    : undefined;
  if (!Predicate.hasProperty(account, "email") || typeof account.email !== "string") return;
  const key = Predicate.hasProperty(account, "apiKeySource") ? account.apiKeySource : undefined;
  const api = Predicate.hasProperty(account, "apiProvider") ? account.apiProvider : undefined;
  if (key !== undefined && key !== "none") return;
  return api === undefined || api === "firstParty" ? account.email : undefined;
};

/**
 * Claude names its account when its process starts, and one address can belong to several
 * organizations. A running process follows a new sign-in, so the organization must not have
 * changed either; the published account must then still match both.
 */
export const withClaudeQuotaAccount =
  (readOrganization: Effect.Effect<string | undefined, never, FileSystem.FileSystem>) =>
  <E, R>(create: Effect.Effect<Adapter, E, R>) =>
    Effect.gen(function* () {
      const runner = yield* ClaudeAgentSdkQueryRunner;
      const organization = Effect.provideService(
        readOrganization,
        FileSystem.FileSystem,
        yield* FileSystem.FileSystem,
      );
      const processes = new Map<string, Account>();
      const adapter = yield* create.pipe(
        Effect.provideService(ClaudeAgentSdkQueryRunner, {
          ...runner,
          open: (input) =>
            Effect.flatMap(organization, (opened) =>
              Effect.tap(runner.open(input), ({ initialization }) =>
                Effect.sync(() => {
                  processes.set(
                    input.providerSessionId,
                    Effect.gen(function* () {
                      const email = claudeProcessEmail(yield* initialization ?? Effect.undefined);
                      const workspaceId = yield* organization;
                      return email && workspaceId === opened
                        ? forkQuotaAccountId({ driver: adapter.driver, email, workspaceId })
                        : undefined;
                    }).pipe(
                      Effect.timeout("5 seconds"),
                      // Without an account the thread waits for its schedule.
                      Effect.catchCause(() => Effect.undefined),
                    ),
                  );
                }),
              ),
            ),
        }),
      );
      return withLimitAccounts(adapter, ({ providerSessionId }) =>
        Effect.as(
          Effect.addFinalizer(() => Effect.sync(() => processes.delete(providerSessionId))),
          Effect.suspend(() => processes.get(providerSessionId) ?? Effect.undefined),
        ),
      );
    });

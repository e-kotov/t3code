import * as NodeCrypto from "@effect/platform-node/NodeCrypto";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { describe, expect, it } from "@effect/vitest";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import { ProviderDriverKind, ProviderInstanceId } from "@t3tools/contracts/providerInstance";
import type { ServerProviderUsageLimits } from "@t3tools/contracts/providerUsageLimits";
import type { ServerProvider } from "@t3tools/contracts/server";
import * as HostProcess from "@t3tools/shared/HostProcess";
import { collectLimitAccounts } from "@t3tools/shared/usageLimits";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Layer from "effect/Layer";
import * as Path from "effect/Path";

import { makeAntigravityUsageProbe } from "./antigravityUsageLimits.ts";

const probeQuota = Effect.fnUntraced(function* (
  profile: string,
  storedEmail: string | undefined,
  remaining: number,
) {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "t3-agy-quota-identity-" });
  const profileDirectory = path.join(root, profile);
  const credentialDirectory = path.join(profileDirectory, "antigravity-acp");
  yield* fs.makeDirectory(credentialDirectory, { recursive: true });
  yield* fs.writeFileString(
    path.join(credentialDirectory, "antigravity-oauth-token"),
    JSON.stringify({ id_token_email: storedEmail, refresh_token: `test-token-${profile}` }),
  );
  const output = {
    status: "SUCCESS",
    command: {
      name: "usage",
      data: {
        groups: [
          {
            name: "Gemini Models",
            buckets: [{ id: "gemini-weekly", window: "weekly", remaining_fraction: remaining }],
          },
        ],
      },
    },
  };
  const executablePath = path.join(root, "agy");
  yield* fs.writeFileString(executablePath, `#!/bin/sh\nprintf '%s' '${JSON.stringify(output)}'\n`);
  yield* fs.chmod(executablePath, 0o755);
  const usage = yield* makeAntigravityUsageProbe({
    profileDirectory,
    authMethod: "oauth-personal",
    environment: { PATH: "/usr/bin:/bin" },
    executable: Effect.succeed({ executablePath, version: "1.5.23" }),
  });
  const result = yield* usage.probe;
  if (!("cliEmail" in result)) return result;
  // AntigravityProvider carries this invocation email in auth, not in the quota payload.
  const { cliEmail: _cliEmail, ...limits } = result;
  return limits;
});

function provider(
  instance: string,
  limits: ServerProviderUsageLimits,
  checkedAt: string,
): ServerProvider {
  return {
    instanceId: ProviderInstanceId.make(instance),
    driver: ProviderDriverKind.make("antigravity"),
    enabled: true,
    installed: true,
    version: "1.5.23",
    status: "ready",
    auth: { status: "authenticated", type: "oauth-personal" },
    checkedAt,
    models: [],
    slashCommands: [],
    skills: [],
    usageLimits: { ...limits, checkedAt },
  };
}

describe("Antigravity quota account identity", () => {
  it.layer(Layer.mergeAll(NodeServices.layer, NodeCrypto.layer))((it) => {
    it.effect("pools five reports as two Google accounts using their freshest readings", () =>
      Effect.gen(function* () {
        if (yield* HostProcess.isWindows) return;
        const [first, second, firstRemote, secondRemote, firstOther] = yield* Effect.all([
          probeQuota("a1", " first@example.invalid ", 0.9),
          probeQuota("a2", "second@example.invalid", 0.2),
          probeQuota("remote-a1", "FIRST@EXAMPLE.INVALID", 0.8),
          probeQuota("remote-a2", "second@example.invalid", 0.3),
          probeQuota("other-a1", "first@example.invalid", 0.95),
        ]);
        const presentation = (label: string, providers: readonly ServerProvider[]) =>
          [
            EnvironmentId.make(label),
            { entry: { target: { label } }, serverConfig: { providers } },
          ] as const;
        const original = "2026-12-03T10:00:00.000Z";
        const latest = "2026-12-03T11:00:00.000Z";
        const accounts = collectLimitAccounts(
          new Map([
            presentation("local", [
              provider("a1", first, original),
              provider("a2", second, original),
            ]),
            presentation("remote", [
              provider("remote-a1", firstRemote, latest),
              provider("remote-a2", secondRemote, latest),
            ]),
            presentation("other", [provider("other-a1", firstOther, original)]),
          ]),
        );
        expect(accounts.map((account) => account.limits.windows[0]?.usedPercent)).toEqual([
          expect.closeTo(20),
          expect.closeTo(70),
        ]);
        expect(accounts.map((account) => account.environments.length)).toEqual([3, 2]);
        expect(JSON.stringify(accounts)).not.toContain("@example.invalid");
      }).pipe(Effect.scoped),
    );

    it.effect("keeps a quota reading available without a stored Google account identity", () =>
      Effect.gen(function* () {
        if (yield* HostProcess.isWindows) return;
        const limits = yield* probeQuota("unidentified", undefined, 0.6);
        expect(limits.credentialFingerprint).toBeUndefined();
        expect(limits.windows).toHaveLength(1);
      }).pipe(Effect.scoped),
    );
  });
});

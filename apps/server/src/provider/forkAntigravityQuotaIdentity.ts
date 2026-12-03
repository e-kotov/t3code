import { createHash } from "node:crypto";
import type { AntigravitySettings, ServerProviderUsageLimits } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";

const decodeStoredIdentity = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ id_token_email: Schema.String })),
);

// Temporary until upstream reports a Google account identity (pingdotgg/t3code#47957).
// The quota reader passes the private sign-in copy used for this reading.
export const withForkAntigravityQuotaIdentity = Effect.fnUntraced(function* <E>(
  limits: ServerProviderUsageLimits,
  authMethod: AntigravitySettings["authMethod"],
  readUsageCredential: Effect.Effect<string, E>,
) {
  if (authMethod !== "oauth-personal" || limits.unavailable || limits.credentialFingerprint) {
    return limits;
  }
  const identity = yield* readUsageCredential.pipe(
    Effect.map(decodeStoredIdentity),
    Effect.orElseSucceed(Option.none),
  );
  const email = Option.isSome(identity) ? identity.value.id_token_email.trim().toLowerCase() : "";
  if (!email) return limits;
  const digest = createHash("sha256").update(email, "utf8").digest("hex");
  return { ...limits, credentialFingerprint: `antigravity-google-email:${digest}` };
});

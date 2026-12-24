import type { ServerProviderUsageLimits } from "@t3tools/contracts/providerUsageLimits";
import type { AntigravitySettings } from "@t3tools/contracts/settings";
import * as Digest from "effect/crypto/Digest";
import * as Effect from "effect/Effect";

// The quota reader supplies the verified email from the credential used for this reading.
export const withForkAntigravityQuotaEmail = Effect.fnUntraced(function* (
  limits: ServerProviderUsageLimits,
  authMethod: AntigravitySettings["authMethod"],
  verifiedEmail: string | undefined,
) {
  const email = verifiedEmail?.trim().toLowerCase();
  if (
    authMethod !== "oauth-personal" ||
    limits.unavailable ||
    limits.credentialFingerprint ||
    !email
  ) {
    return limits;
  }
  const digest = yield* Digest.Digest;
  const hash = yield* digest.digestHex(Digest.sha256, new TextEncoder().encode(email));
  return { ...limits, credentialFingerprint: `antigravity-google-email:${hash}` };
}, Effect.provide(Digest.layerWebCrypto));

import {
  BearerConnectionCredential,
  BearerConnectionProfile,
  BearerConnectionTarget,
  DpopConnectionCredential,
} from "@t3tools/client-runtime/connection";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import {
  ORCHESTRATION_PROTOCOL_QUERY_PARAM,
  ORCHESTRATION_PROTOCOL_VERSION,
} from "@t3tools/contracts/environment";
import * as Option from "effect/Option";
import { describe, expect, it } from "vite-plus/test";

import {
  directNotificationRouteCandidates,
  directNotificationRoute,
  preparedDirectNotificationRoute,
} from "./directNotificationRoutes.ts";

const profile = {
  connectionId: "direct-route",
  environmentId: EnvironmentId.make("test-environment"),
  label: "Example server",
  httpBaseUrl: "https://example.test",
  wsBaseUrl: "wss://example.test/old-path?old=value#fragment",
};
const credential = new BearerConnectionCredential({ token: "fake-test-token" });

describe("Android direct notification routes", () => {
  it("uses the paired WebSocket origin and leaves the credential out of the URL", () => {
    expect(directNotificationRoute(new BearerConnectionProfile(profile), credential)).toEqual({
      environmentId: profile.environmentId,
      url: `wss://example.test/ws?${ORCHESTRATION_PROTOCOL_QUERY_PARAM}=${ORCHESTRATION_PROTOCOL_VERSION}`,
      token: credential.token,
    });
  });

  it("uses the embedded Tailscale loopback socket for the active bearer route", () => {
    const target = new BearerConnectionTarget({
      environmentId: profile.environmentId,
      connectionId: profile.connectionId,
      label: profile.label,
    });
    const connection = {
      environmentId: profile.environmentId,
      label: profile.label,
      target,
      httpBaseUrl: "http://127.0.0.1:4123",
      socketUrl: "ws://127.0.0.1:4123/ws?discard=old",
      httpAuthorization: { _tag: "Bearer" as const, token: credential.token },
    };
    expect(preparedDirectNotificationRoute(connection)).toEqual({
      environmentId: profile.environmentId,
      url: `ws://127.0.0.1:4123/ws?${ORCHESTRATION_PROTOCOL_QUERY_PARAM}=${ORCHESTRATION_PROTOCOL_VERSION}`,
      token: credential.token,
    });
    expect(preparedDirectNotificationRoute({ ...connection, httpAuthorization: null })).toBeNull();
  });

  it("keeps a saved bearer candidate when the prepared route uses DPoP", () => {
    const target = new BearerConnectionTarget({
      environmentId: profile.environmentId,
      connectionId: profile.connectionId,
      label: profile.label,
    });
    const direct = new BearerConnectionProfile({ ...profile, connectionId: "bearer-alternate" });
    const candidates = directNotificationRouteCandidates(
      {
        target,
        profile: Option.none(),
        alternateRoutes: [{ target, profile: Option.some(direct) }],
        enabled: true,
      },
      {
        environmentId: profile.environmentId,
        label: profile.label,
        target,
        httpBaseUrl: profile.httpBaseUrl,
        socketUrl: profile.wsBaseUrl,
        httpAuthorization: { _tag: "Dpop", accessToken: "fake", expiresAtEpochMs: 1 },
      },
    );
    expect(candidates.preferred).toBeNull();
    expect(candidates.saved).toEqual([direct]);
  });

  it("omits routes the bearer-only native service cannot use", () => {
    const saved = new BearerConnectionProfile(profile);
    expect(
      directNotificationRoute(
        saved,
        new DpopConnectionCredential({ accessToken: "fake-key-bound-token", expiresAtEpochMs: 1 }),
      ),
    ).toBeNull();
    expect(
      directNotificationRoute(
        new BearerConnectionProfile({ ...profile, wsBaseUrl: "wss://user:pass@example.test" }),
        credential,
      ),
    ).toBeNull();
    const entry = {
      target: new BearerConnectionTarget({
        environmentId: profile.environmentId,
        connectionId: profile.connectionId,
        label: profile.label,
      }),
      profile: Option.some(saved),
      enabled: true,
    };
    expect(directNotificationRouteCandidates({ ...entry, enabled: false }, null).saved).toEqual([]);
    expect(
      directNotificationRouteCandidates(
        {
          ...entry,
          profile: Option.some(
            new BearerConnectionProfile({ ...profile, pairedOver: "t3-connect" }),
          ),
        },
        null,
      ).saved,
    ).toEqual([]);
  });
});

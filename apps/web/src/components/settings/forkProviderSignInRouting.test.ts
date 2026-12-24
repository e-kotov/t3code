import {
  BearerConnectionTarget,
  type ConnectionTarget,
  type PreparedConnection,
  PrimaryConnectionTarget,
  RelayConnectionTarget,
  SshConnectionTarget,
} from "@t3tools/client-runtime/connection";
import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import * as Option from "effect/Option";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

import { appAtomRegistry } from "../../rpc/atomRegistry";
import { environmentPresentations } from "../../state/presentation";
import { hostEnvironmentIdAtom, primaryEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { environmentSession } from "../../state/session";
import { isForkLocalProviderSignInConnection } from "./forkProviderSignInRouting";
import {
  isLocalConnection,
  readChatGptSignInRouting,
  readProviderAuthCallbackMode,
} from "./providerSignInRouting";

const PRIMARY = EnvironmentId.make("primary-host");
const SERVICE = EnvironmentId.make("host-service");
const REMOTE = EnvironmentId.make("remote-tunnel");

function prepared(
  environmentId: EnvironmentId,
  target: ConnectionTarget,
  httpBaseUrl: string,
): PreparedConnection {
  return {
    environmentId,
    label: environmentId,
    httpBaseUrl,
    socketUrl: httpBaseUrl.replace(/^http/, "ws") + "/ws",
    httpAuthorization: null,
    target,
  };
}

function bearer(environmentId: EnvironmentId, httpBaseUrl: string): PreparedConnection {
  return prepared(
    environmentId,
    new BearerConnectionTarget({
      environmentId,
      label: environmentId,
      connectionId: `conn-${environmentId}`,
    }),
    httpBaseUrl,
  );
}

function primary(environmentId: EnvironmentId, httpBaseUrl: string): PreparedConnection {
  return prepared(
    environmentId,
    new PrimaryConnectionTarget({
      environmentId,
      label: environmentId,
      httpBaseUrl,
      wsBaseUrl: httpBaseUrl.replace(/^http/, "ws") + "/ws",
    }),
    httpBaseUrl,
  );
}

function spyEnvironmentRoutingState(input: {
  readonly primaryId: EnvironmentId | null;
  readonly primaryConnected?: boolean;
  readonly connections: ReadonlyMap<EnvironmentId, PreparedConnection>;
}) {
  const primaryPresentationAtom =
    input.primaryId !== null ? environmentPresentations.presentationAtom(input.primaryId) : null;
  const preparedAtoms = new Map(
    [...input.connections.entries()].map(([id, conn]) => [
      environmentSession.preparedConnectionValueAtom(id),
      Option.some(conn),
    ]),
  );
  const get = appAtomRegistry.get.bind(appAtomRegistry);
  const spy = vi.spyOn(appAtomRegistry, "get");
  return spy.mockImplementation(((atom: Parameters<typeof get>[0]) => {
    if (atom === primaryEnvironmentIdAtom) return input.primaryId;
    if (primaryPresentationAtom !== null && atom === primaryPresentationAtom) {
      return { connection: { phase: input.primaryConnected ? "connected" : "offline" } };
    }
    const preparedConnection = preparedAtoms.get(
      atom as ReturnType<typeof environmentSession.preparedConnectionValueAtom>,
    );
    if (preparedConnection !== undefined) return preparedConnection;
    return get(atom);
  }) as typeof get);
}

afterEach(() => {
  appAtomRegistry.set(hostEnvironmentIdAtom, null);
  vi.unstubAllGlobals();
});

describe("isForkLocalProviderSignInConnection", () => {
  it("treats paired loopback tunnels as remote on desktop and web", () => {
    const tunnelledRemote = bearer(REMOTE, "http://127.0.0.1:44777");
    const localhostRemote = bearer(REMOTE, "http://localhost:44778");
    const wildcardRemote = bearer(REMOTE, "http://0.0.0.0:44779");

    for (const connection of [tunnelledRemote, localhostRemote, wildcardRemote]) {
      expect(
        isForkLocalProviderSignInConnection(connection, {
          hostEnvironmentId: SERVICE,
          isDesktopRenderer: true,
        }),
      ).toBe(false);
      expect(
        isForkLocalProviderSignInConnection(connection, {
          hostEnvironmentId: null,
          isDesktopRenderer: false,
        }),
      ).toBe(false);
    }
  });

  it("treats desktop primary, host service, and browser 0.0.0.0/localhost as local", () => {
    expect(
      isForkLocalProviderSignInConnection(primary(PRIMARY, "http://127.0.0.1:3773"), {
        hostEnvironmentId: null,
        isDesktopRenderer: true,
      }),
    ).toBe(true);
    expect(
      isForkLocalProviderSignInConnection(bearer(SERVICE, "http://127.0.0.1:3773"), {
        hostEnvironmentId: SERVICE,
        isDesktopRenderer: true,
      }),
    ).toBe(true);
    expect(
      isForkLocalProviderSignInConnection(primary(PRIMARY, "http://localhost:3773"), {
        hostEnvironmentId: null,
        isDesktopRenderer: false,
      }),
    ).toBe(true);
    expect(
      isForkLocalProviderSignInConnection(primary(PRIMARY, "http://0.0.0.0:3773"), {
        hostEnvironmentId: null,
        isDesktopRenderer: false,
      }),
    ).toBe(true);
  });

  it("rejects non-loopback, SSH, relay, null, and malformed URLs", () => {
    expect(isForkLocalProviderSignInConnection(null)).toBe(false);
    expect(
      isForkLocalProviderSignInConnection(primary(PRIMARY, "https://remote.example"), {
        hostEnvironmentId: null,
        isDesktopRenderer: true,
      }),
    ).toBe(false);
    expect(
      isForkLocalProviderSignInConnection(primary(PRIMARY, "https://remote.example"), {
        hostEnvironmentId: null,
        isDesktopRenderer: false,
      }),
    ).toBe(false);
    expect(
      isForkLocalProviderSignInConnection(
        prepared(
          REMOTE,
          new SshConnectionTarget({
            environmentId: REMOTE,
            label: "SSH",
            connectionId: "ssh-1",
          }),
          "http://127.0.0.1:45000",
        ),
        { hostEnvironmentId: SERVICE, isDesktopRenderer: true },
      ),
    ).toBe(false);
    expect(
      isForkLocalProviderSignInConnection(
        prepared(
          REMOTE,
          new RelayConnectionTarget({
            environmentId: REMOTE,
            label: "Relay",
          }),
          "http://127.0.0.1:45000",
        ),
        { hostEnvironmentId: SERVICE, isDesktopRenderer: true },
      ),
    ).toBe(false);
    expect(
      isForkLocalProviderSignInConnection(bearer(SERVICE, "not-a-url"), {
        hostEnvironmentId: SERVICE,
        isDesktopRenderer: true,
      }),
    ).toBe(false);
  });
});

describe("providerSignInRouting mount", () => {
  it("routes desktop tunnelled remote sign-in to client callback and Codex primary handoff", () => {
    vi.stubGlobal("window", {
      desktopBridge: {},
      location: { hostname: "127.0.0.1" },
    });
    appAtomRegistry.set(hostEnvironmentIdAtom, SERVICE);
    const localPrimary = primary(PRIMARY, "http://127.0.0.1:3773");
    const hostService = bearer(SERVICE, "http://127.0.0.1:3773");
    const tunnelledRemote = bearer(REMOTE, "http://127.0.0.1:44777");
    using _atoms = spyEnvironmentRoutingState({
      primaryId: PRIMARY,
      primaryConnected: true,
      connections: new Map([
        [PRIMARY, localPrimary],
        [SERVICE, hostService],
        [REMOTE, tunnelledRemote],
      ]),
    });

    expect(isLocalConnection(localPrimary)).toBe(true);
    expect(isLocalConnection(hostService)).toBe(true);
    expect(isLocalConnection(tunnelledRemote)).toBe(false);
    expect(readProviderAuthCallbackMode(PRIMARY)).toBe("server");
    expect(readProviderAuthCallbackMode(SERVICE)).toBe("server");
    expect(readProviderAuthCallbackMode(REMOTE)).toBe("client");
    expect(readChatGptSignInRouting(REMOTE)).toEqual({
      clientCallback: true,
      remoteWeb: false,
      primaryAuthEnvironmentId: PRIMARY,
    });
  });

  it("keeps browser primary on 0.0.0.0 local while routing paired tunnels as remote", () => {
    vi.stubGlobal("window", {
      location: { hostname: "0.0.0.0" },
    });
    const browserPrimary = primary(PRIMARY, "http://0.0.0.0:3773");
    const tunnelledRemote = bearer(REMOTE, "http://127.0.0.1:44777");
    using _atoms = spyEnvironmentRoutingState({
      primaryId: PRIMARY,
      primaryConnected: true,
      connections: new Map([
        [PRIMARY, browserPrimary],
        [REMOTE, tunnelledRemote],
      ]),
    });

    expect(isLocalConnection(browserPrimary)).toBe(true);
    expect(isLocalConnection(tunnelledRemote)).toBe(false);
    expect(readProviderAuthCallbackMode(PRIMARY)).toBe("server");
    expect(readProviderAuthCallbackMode(REMOTE)).toBe("client");
    expect(readChatGptSignInRouting(REMOTE)).toEqual({
      clientCallback: true,
      remoteWeb: true,
      primaryAuthEnvironmentId: PRIMARY,
    });
  });
});

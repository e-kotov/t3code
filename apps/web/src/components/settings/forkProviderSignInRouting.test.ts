import {
  BearerConnectionTarget,
  type ConnectionTarget,
  type PreparedConnection,
  PrimaryConnectionTarget,
  RelayConnectionTarget,
  SshConnectionTarget,
} from "@t3tools/client-runtime/connection";
import { EnvironmentId } from "@t3tools/contracts";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";

const mocks = vi.hoisted(() => ({
  preparedConnections: new Map<string, PreparedConnection>(),
  presentations: new Map<string, { readonly connection: { readonly phase: string } }>(),
  hostEnvironmentId: null as string | null,
  setPrimary: (_id: EnvironmentId | null) => {},
}));

vi.mock("../../state/session", () => ({
  readPreparedConnection: (environmentId: EnvironmentId) =>
    mocks.preparedConnections.get(environmentId) ?? null,
}));

vi.mock("../../state/presentation", async () => {
  const { Atom } = await import("effect/reactivity");
  return {
    environmentPresentations: {
      presentationAtom: (environmentId: EnvironmentId) =>
        Atom.make(() => mocks.presentations.get(environmentId) ?? null),
    },
  };
});

vi.mock("../../state/primaryEnvironment", async () => {
  const { Atom } = await import("effect/reactivity");
  const { appAtomRegistry } = await import("../../rpc/atomRegistry");
  const primaryAtom = Atom.make<EnvironmentId | null>(null);
  const hostAtom = Atom.make<string | null>(null);
  mocks.setPrimary = (id) => {
    appAtomRegistry.set(primaryAtom, id);
  };
  return {
    primaryEnvironmentIdAtom: primaryAtom,
    hostEnvironmentIdAtom: hostAtom,
    readHostEnvironmentId: () => mocks.hostEnvironmentId,
  };
});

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

afterEach(() => {
  mocks.preparedConnections.clear();
  mocks.presentations.clear();
  mocks.hostEnvironmentId = null;
  mocks.setPrimary(null);
  vi.unstubAllGlobals();
});

describe("isForkLocalProviderSignInConnection", () => {
  it("treats paired remote servers reached over loopback tunnels as remote on desktop and web", () => {
    const tunnelledRemote = bearer(REMOTE, "http://127.0.0.1:44777");
    const localhostRemote = bearer(REMOTE, "http://localhost:44778");

    expect(
      isForkLocalProviderSignInConnection(tunnelledRemote, {
        hostEnvironmentId: SERVICE,
        isDesktopRenderer: true,
      }),
    ).toBe(false);
    expect(
      isForkLocalProviderSignInConnection(localhostRemote, {
        hostEnvironmentId: SERVICE,
        isDesktopRenderer: true,
      }),
    ).toBe(false);
    expect(
      isForkLocalProviderSignInConnection(tunnelledRemote, {
        hostEnvironmentId: null,
        isDesktopRenderer: false,
      }),
    ).toBe(false);
  });

  it("treats the desktop primary, desktop host service, and direct browser loopback as local", () => {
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
  it("routes Claude and ChatGPT sign-in for loopback-tunnelled remote servers as remote", () => {
    vi.stubGlobal("window", {
      desktopBridge: {},
      location: { hostname: "127.0.0.1" },
    });
    mocks.hostEnvironmentId = PRIMARY;
    mocks.setPrimary(PRIMARY);
    mocks.preparedConnections.set(PRIMARY, primary(PRIMARY, "http://127.0.0.1:3773"));
    mocks.preparedConnections.set(REMOTE, bearer(REMOTE, "http://127.0.0.1:44777"));
    mocks.presentations.set(PRIMARY, { connection: { phase: "connected" } });

    expect(isLocalConnection(mocks.preparedConnections.get(PRIMARY) ?? null)).toBe(true);
    expect(isLocalConnection(mocks.preparedConnections.get(REMOTE) ?? null)).toBe(false);
    expect(readProviderAuthCallbackMode(PRIMARY)).toBe("server");
    expect(readProviderAuthCallbackMode(REMOTE)).toBe("client");
    expect(readChatGptSignInRouting(REMOTE)).toEqual({
      clientCallback: true,
      remoteWeb: false,
      primaryAuthEnvironmentId: PRIMARY,
    });
  });
});

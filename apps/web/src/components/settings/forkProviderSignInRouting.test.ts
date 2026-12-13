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

import { appAtomRegistry } from "../../rpc/atomRegistry";
import { hostEnvironmentIdAtom } from "../../state/primaryEnvironment";
import { isForkLocalProviderSignInConnection } from "./forkProviderSignInRouting";
import { isLocalConnection } from "./providerSignInRouting";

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
  appAtomRegistry.set(hostEnvironmentIdAtom, null);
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
  it("routes loopback-tunnelled remote servers as remote through isLocalConnection", () => {
    vi.stubGlobal("window", { desktopBridge: {} });
    appAtomRegistry.set(hostEnvironmentIdAtom, SERVICE);

    expect(isLocalConnection(primary(PRIMARY, "http://127.0.0.1:3773"))).toBe(true);
    expect(isLocalConnection(bearer(SERVICE, "http://127.0.0.1:3773"))).toBe(true);
    expect(isLocalConnection(bearer(REMOTE, "http://127.0.0.1:44777"))).toBe(false);

    vi.stubGlobal("window", {});
    expect(isLocalConnection(primary(PRIMARY, "http://127.0.0.1:3773"))).toBe(true);
    expect(isLocalConnection(bearer(REMOTE, "http://127.0.0.1:44777"))).toBe(false);
  });
});

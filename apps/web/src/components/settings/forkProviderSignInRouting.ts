import type { PreparedConnection } from "@t3tools/client-runtime/connection";
import { isLoopbackHost } from "@t3tools/shared/preview";

import { isClientHostEnvironment } from "../../state/clientHostEnvironment";
import { readHostEnvironmentId } from "../../state/primaryEnvironment";

/**
 * Paired remote servers reached over external loopback tunnels (such as Tailscale `ncat` or manual
 * SSH forwards on `127.0.0.1`) use `BearerConnectionTarget` and must route sign-in as remote,
 * while preserving `isLoopbackHost` (including `0.0.0.0`) for direct primary connections.
 */
export function isForkLocalProviderSignInConnection(
  connection: PreparedConnection | null,
  options?: {
    readonly hostEnvironmentId?: string | null;
    readonly isDesktopRenderer?: boolean;
  },
): boolean {
  if (connection === null) return false;
  let hostname: string;
  try {
    hostname = new URL(connection.httpBaseUrl).hostname;
  } catch {
    return false;
  }
  if (!isLoopbackHost(hostname)) return false;
  if (connection.target._tag === "PrimaryConnectionTarget") return true;
  if (connection.target._tag === "SshConnectionTarget") return false;
  const isDesktopRenderer =
    options?.isDesktopRenderer ??
    (typeof window !== "undefined" && window.desktopBridge !== undefined);
  const hostEnvironmentId =
    options?.hostEnvironmentId !== undefined ? options.hostEnvironmentId : readHostEnvironmentId();
  return isClientHostEnvironment(
    connection.environmentId,
    hostEnvironmentId,
    connection.target,
    isDesktopRenderer,
  );
}

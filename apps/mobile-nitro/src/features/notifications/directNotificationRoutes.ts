import type {
  ConnectionCatalogEntry,
  ConnectionCredential,
  ConnectionProfile,
  PreparedConnection,
} from "@t3tools/client-runtime/connection";
import {
  ORCHESTRATION_PROTOCOL_QUERY_PARAM,
  ORCHESTRATION_PROTOCOL_VERSION,
} from "@t3tools/contracts/environment";
import * as Option from "effect/Option";

export function directNotificationRoute(
  profile: ConnectionProfile,
  credential: ConnectionCredential,
) {
  if (
    profile._tag !== "BearerConnectionProfile" ||
    profile.authorization ||
    profile.pairedOver ||
    credential._tag !== "BearerConnectionCredential" ||
    !credential.token
  ) {
    return null;
  }
  return notificationRoute(profile.environmentId, profile.wsBaseUrl, credential.token);
}

export function preparedDirectNotificationRoute(prepared: PreparedConnection) {
  const credential = prepared.httpAuthorization;
  return prepared.target._tag === "BearerConnectionTarget" && credential?._tag === "Bearer"
    ? notificationRoute(prepared.environmentId, prepared.socketUrl, credential.token)
    : null;
}

function notificationRoute(environmentId: string, socketUrl: string, token: string) {
  if (token.length === 0) return null;
  try {
    const url = new URL("/ws", socketUrl);
    if (!["ws:", "wss:"].includes(url.protocol) || url.username || url.password) return null;
    url.searchParams.set(
      ORCHESTRATION_PROTOCOL_QUERY_PARAM,
      String(ORCHESTRATION_PROTOCOL_VERSION),
    );
    return { environmentId, url: url.toString(), token };
  } catch {
    return null;
  }
}

function directNotificationProfiles(entry: ConnectionCatalogEntry) {
  if (!entry.enabled || entry.unsupportedReason || entry.target._tag !== "BearerConnectionTarget") {
    return [];
  }
  return [entry, ...(entry.alternateRoutes ?? [])].flatMap(({ profile }) => {
    const saved = Option.getOrNull(profile);
    return saved?._tag === "BearerConnectionProfile" &&
      !saved.learned &&
      !saved.authorization &&
      !saved.pairedOver
      ? [saved]
      : [];
  });
}

export function directNotificationRouteCandidates(
  entry: ConnectionCatalogEntry,
  prepared: PreparedConnection | null,
) {
  const saved = directNotificationProfiles(entry);
  if (
    !entry.enabled ||
    entry.unsupportedReason ||
    prepared?.target._tag !== "BearerConnectionTarget"
  ) {
    return { saved, preferred: null };
  }
  const route = preparedDirectNotificationRoute(prepared);
  return {
    saved,
    preferred: route === null ? null : { route, connectionId: prepared.target.connectionId },
  };
}

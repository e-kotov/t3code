import type {
  ConnectionCatalogEntry,
  ConnectionCredential,
  ConnectionProfile,
} from "@t3tools/client-runtime/connection";
import {
  ORCHESTRATION_PROTOCOL_QUERY_PARAM,
  ORCHESTRATION_PROTOCOL_VERSION,
} from "@t3tools/contracts";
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
  try {
    const url = new URL("/ws", profile.wsBaseUrl);
    if (!["ws:", "wss:"].includes(url.protocol) || url.username || url.password) return null;
    url.searchParams.set(
      ORCHESTRATION_PROTOCOL_QUERY_PARAM,
      String(ORCHESTRATION_PROTOCOL_VERSION),
    );
    return { environmentId: profile.environmentId, url: url.toString(), token: credential.token };
  } catch {
    return null;
  }
}

export function directNotificationProfiles(entry: ConnectionCatalogEntry) {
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

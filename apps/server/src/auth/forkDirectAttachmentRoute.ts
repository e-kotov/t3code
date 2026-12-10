import type * as HttpServerRequest from "effect/http/HttpServerRequest";
import {
  isLocalLoopbackHost,
  isSharedAddressSpaceHost,
  isTailnetHost,
} from "@t3tools/shared/hostClassification";
import { isDirectRouteRequest, isTailscalePeerRequest } from "./utils.ts";

/** Display metadata is not evidence that a connection may upload larger files. */
export function isForkDirectAttachmentRoute(request: HttpServerRequest.HttpServerRequest): boolean {
  if (
    Object.keys(request.headers).some(
      (name) =>
        name === "forwarded" ||
        name === "via" ||
        name === "cf-ray" ||
        name.startsWith("x-forwarded-"),
    ) ||
    !isDirectRouteRequest(request)
  )
    return false;
  if (isTailscalePeerRequest(request)) {
    const source = request.source as
      | { readonly socket?: { readonly localAddress?: string } }
      | undefined;
    const localAddress = source?.socket?.localAddress?.replace(/^::ffff:/, "");
    return (
      localAddress !== undefined &&
      (isTailnetHost(localAddress) || isSharedAddressSpaceHost(localAddress))
    );
  }
  try {
    const host = request.headers.host;
    return host !== undefined && isLocalLoopbackHost(new URL(`http://${host}`).hostname);
  } catch {
    return false;
  }
}

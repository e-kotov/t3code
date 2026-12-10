import { describe, expect, it } from "vite-plus/test";
import { isForkDirectAttachmentRoute } from "./forkDirectAttachmentRoute.ts";

describe("direct attachment allowance", () => {
  it.each([
    { peer: "127.0.0.1", headers: { host: "localhost:5775" }, allowed: true },
    { peer: "::1", headers: { host: "[::1]:5775" }, allowed: true },
    {
      peer: "100.101.102.103",
      local: "100.84.0.4",
      headers: { host: "workstation:5775" },
      allowed: true,
    },
    {
      peer: "fd7a:115c:a1e0::1",
      local: "fd7a:115c:a1e0::2",
      headers: { host: "workstation:5775" },
      allowed: true,
    },
    { peer: "127.0.0.1", headers: { host: "files.example.invalid" }, allowed: false },
    {
      peer: "100.101.102.103",
      local: "192.168.1.3",
      headers: { host: "workstation:5775" },
      allowed: false,
    },
    {
      peer: "127.0.0.1",
      headers: { host: "localhost:5775", forwarded: "for=192.0.2.1" },
      allowed: false,
    },
    {
      peer: "100.101.102.103",
      headers: { "x-forwarded-host": "files.example.invalid" },
      allowed: false,
    },
  ])(
    "returns $allowed for the recorded route $peer $headers",
    ({ peer, local, headers, allowed }) => {
      expect(
        isForkDirectAttachmentRoute({
          headers,
          source: { socket: { remoteAddress: peer, localAddress: local } },
        } as never),
      ).toBe(allowed);
    },
  );
});

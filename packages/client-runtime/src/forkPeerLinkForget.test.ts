import { PeerLinkRemoveResult } from "@t3tools/contracts/peerLink";
import { OrchestratorMcpEnvironmentUnlinkResult } from "@t3tools/contracts/orchestratorMcp";
import * as Schema from "effect/Schema";
import { mSource } from "gt-i18n";
import { describe, expect, it } from "vite-plus/test";
import { forgetPeerLinkNotice } from "./forkPeerLinkForget.ts";

const decodeMcpUnlink = Schema.decodeSync(OrchestratorMcpEnvironmentUnlinkResult);

describe("forget outcome", () => {
  it("keeps successful old server results compatible and flags uncertain remote revocation", () => {
    const decode = Schema.decodeUnknownSync(PeerLinkRemoveResult);
    expect(
      forgetPeerLinkNotice(decode({ removed: true, endedThere: true }), "Box", mSource),
    ).toBeNull();
    const old = forgetPeerLinkNotice(decode({ removed: true }), "Box", mSource);
    expect(old?.title).toContain("revocation could not be confirmed");
    expect(old?.description).toContain("Box");
  });
  it("warns about the orphaned local credential and separately about remote access when needed", () => {
    const local = forgetPeerLinkNotice(
      { removed: true, endedThere: true, localSecretRemoved: false },
      "Box",
      mSource,
    );
    expect(local?.title).toContain("local credential cleanup failed");
    expect(local?.description).toContain("server log");
    expect(local?.description).not.toContain("Sharing & access");
    const both = forgetPeerLinkNotice(
      { removed: true, endedThere: false, localSecretRemoved: false },
      "Box",
      mSource,
    );
    expect(both?.description).toContain("server log");
    expect(both?.description).toContain("Sharing & access");
  });
  it("shows the exact local cleanup file without relying on logs and rejects arbitrary paths", () => {
    const decode = Schema.decodeUnknownSync(PeerLinkRemoveResult);
    const localSecretCleanupId = "peer-link-0123456789abcdef0123456789abcdef";
    const result = decode({
      removed: true,
      endedThere: false,
      localSecretRemoved: false,
      localSecretCleanupId,
    });
    expect(
      decodeMcpUnlink({
        ...result,
        environmentId: "box",
        endedThere: false,
      }).localSecretCleanupId,
    ).toBe(localSecretCleanupId);
    const notice = forgetPeerLinkNotice(result, "Box", mSource);
    expect(notice?.description).toContain(`${localSecretCleanupId}.bin`);
    expect(notice?.description).not.toContain("server log");
    expect(notice?.description).toContain("Sharing & access");
    expect(() => decode({ ...result, localSecretCleanupId: "../other" })).toThrow();
    expect(() =>
      decode({ ...result, localSecretCleanupId: "not-a-credential-reference" }),
    ).toThrow();
  });
  it("does not assert deletion or remote revocation on old-server errors or a missing row", () => {
    for (const result of [null, { removed: false, endedThere: false }]) {
      const notice = forgetPeerLinkNotice(result, "Box", mSource);
      expect(notice?.title).toContain("Could not confirm");
      expect(notice?.description).toContain("Refresh linked environments");
      expect(notice?.description).toContain("Sharing & access");
    }
  });
});

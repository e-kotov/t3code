import type { PeerLinkRemoveResult } from "@t3tools/contracts/peerLink";
import { msg, type M } from "gt-i18n";

/** Never report a remote revocation or local deletion that the response did not confirm. */
export function forgetPeerLinkNotice(
  result: PeerLinkRemoveResult | null,
  label: string,
  resolve: M,
): { title: string; description: string } | null {
  const manual = () =>
    resolve(
      msg`Revoke "T3 Code · …" in ${{ label }}'s Sharing & access to end the session there too.`,
    );
  if (result === null || !result.removed)
    return {
      title: resolve(msg("Could not confirm the link was forgotten")),
      description: `${resolve(msg("The result is unknown. Refresh linked environments before trying again."))} ${manual()}`,
    };
  if (result.localSecretRemoved === false) {
    const cleanup = resolve(
      msg("The local credential could not be removed. See the server log for cleanup details."),
    );
    return {
      title: resolve(msg("Link forgotten, but local credential cleanup failed")),
      description: result.endedThere === true ? cleanup : `${cleanup} ${manual()}`,
    };
  }
  if (result.endedThere !== true)
    return {
      title: resolve(msg("Remote access revocation could not be confirmed")),
      description: manual(),
    };
  return null;
}

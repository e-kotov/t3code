import { msg, part, plural } from "gt-i18n";

import { m as defaultResolver, type MessageResolver } from "../../i18n/messages.ts";
import type { BuiltInTailnetPosition, BuiltInTailnetStatus } from "./builtInTailnetController.ts";

export const BUILT_IN_TAILNET_POSITION_CHOICES: ReadonlyArray<{
  readonly value: BuiltInTailnetPosition;
  readonly label: string;
  readonly description: string;
}> = [
  {
    value: "first",
    label: msg("First"),
    description: msg("Try built-in Tailscale before every saved route."),
  },
  {
    value: "before-tailscale",
    label: msg("Before the Tailscale app route"),
    description: msg("For example: SSH tunnel, then built-in Tailscale, then the Tailscale app."),
  },
  {
    value: "after-tailscale",
    label: msg("After the Tailscale app route"),
    description: msg("For example: Tailscale app, then built-in Tailscale, then SSH tunnel."),
  },
  {
    value: "last",
    label: msg("Last"),
    description: msg("Only when no saved route connects."),
  },
];

const POSITION_LABELS = {
  first: msg("First"),
  "before-tailscale": msg("Before Tailscale app"),
  "after-tailscale": msg("After Tailscale app"),
  last: msg("Last"),
} as const;

/** The Settings row's trailing value, as in apps/mobile's connection rows. */
export function builtInTailnetRowDetail(
  input: {
    readonly enabled: boolean;
    readonly signedIn: boolean;
    readonly position: BuiltInTailnetPosition;
  },
  resolve: MessageResolver = defaultResolver,
): string {
  if (!input.enabled) return resolve(msg("Off"));
  if (!input.signedIn) return resolve(msg("Not signed in"));
  return resolve(POSITION_LABELS[input.position]);
}

export function describeBuiltInTailnetStatus(
  status: BuiltInTailnetStatus | null,
  signedIn: boolean,
  resolve: MessageResolver = defaultResolver,
): string {
  switch (status?.state) {
    case undefined:
    case "stopped":
      return signedIn
        ? resolve(msg("Signed in, not running. It starts when a connection needs it."))
        : resolve(msg("Not signed in. Built-in Tailscale is used only after you sign in."));
    case "starting":
      return resolve(msg("Connecting to Tailscale…"));
    case "needs-login":
      return resolve(msg("Not signed in."));
    case "needs-approval":
      return resolve(msg("Waiting for approval in the Tailscale admin console."));
    case "running": {
      const address = status.addresses?.[0];
      const name = status.name ?? resolve(msg("this phone"));
      const addressLabel = address ? ` (${address})` : "";
      const count = status.forwards.reduce((sum, forward) => sum + forward.active, 0);
      return resolve(
        msg`Connected as ${{ name }}${{ address: addressLabel }}. ${plural(
          { count },
          { one: part`${{ count }} open connection`, other: part`${{ count }} open connections` },
        )}.`,
      );
    }
  }
}

import * as Context from "effect/Context";

/** True while T3 itself, not a person, asks for a usage reading. */
export const ForkBackgroundUsageRead = Context.Reference<boolean>(
  "t3/provider/ForkBackgroundUsageRead",
  { defaultValue: () => false },
);

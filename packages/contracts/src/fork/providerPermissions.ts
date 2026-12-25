import * as Schema from "effect/Schema";
import { RuntimeMode } from "../providerPolicy.ts";

/** A provider instance's default for new threads; unset follows the environment's default. */
export const providerPermissionFields = {
  defaultRuntimeMode: Schema.optionalKey(RuntimeMode),
};

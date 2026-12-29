import * as Schema from "effect/Schema";
import { TrimmedNonEmptyString } from "../baseSchemas.ts";

export const quotaStopFields = {
  /** A hash of the account whose plan limit stopped the run. Absent when nothing identified it. */
  quotaAccount: Schema.optionalKey(TrimmedNonEmptyString),
};

import * as Schema from "effect/Schema";
import { TrimmedNonEmptyString } from "../baseSchemas.ts";

export const ProviderQuotaWeight = Schema.Finite.check(
  Schema.isGreaterThan(0),
  Schema.isLessThanOrEqualTo(1000),
);
export type ProviderQuotaWeight = typeof ProviderQuotaWeight.Type;

export const ProviderQuotaPlanOverride = Schema.Struct({
  preset: TrimmedNonEmptyString,
  weight: Schema.optionalKey(ProviderQuotaWeight),
});
export type ProviderQuotaPlanOverride = typeof ProviderQuotaPlanOverride.Type;

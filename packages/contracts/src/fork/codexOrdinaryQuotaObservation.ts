import type { ProviderSessionId, RunAttemptId, RunId, ThreadId } from "../baseSchemas.ts";
import type { ModelSelection } from "../modelSelection.ts";
import type { ProviderInstanceId } from "../providerInstance.ts";

/** Server-only evidence. It is not a wire schema or permission to resume a run. */
export interface ForkCodexOrdinaryQuotaObservation {
  readonly threadId: ThreadId;
  readonly runId: RunId;
  readonly attemptId: RunAttemptId;
  readonly providerTurnOrdinal: number;
  readonly providerInstanceId: ProviderInstanceId;
  readonly providerSessionId: ProviderSessionId;
  readonly modelSelection: ModelSelection;
  readonly resetAt: string;
  readonly observedAtMs: number;
}

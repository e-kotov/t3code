import type {
  ThreadHistoryGapSeam,
  ThreadHistoryLoadEarlierResult,
} from "@t3tools/client-runtime/state/threads";

export interface ThreadFeedHistoryControls {
  readonly hasMoreHistory: boolean;
  readonly loading: boolean;
  readonly error: string | null;
  readonly cursor?: string | null;
  readonly onLoadEarlier: (throughEntryId?: string) => Promise<ThreadHistoryLoadEarlierResult>;
  /** Loads the entry: the history down to it, or the page around it when it is far back. */
  readonly onLoadThrough: (entryId: string) => void;
  readonly gaps: ReadonlyArray<ThreadHistoryGapSeam>;
  readonly onLoadGap: (seamItemId: string) => Promise<unknown>;
  /** A visible turn item holds a deferred turn fold, which can hide a jump target. */
  readonly hasDeferredTurnWork: boolean;
}

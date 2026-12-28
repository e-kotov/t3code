import * as Effect from "effect/Effect";
import type {
  OrchestrationV2SearchThreadInput,
  OrchestrationV2SearchThreadResult,
} from "@t3tools/contracts/orchestrationV2";
import { normalizeThreadSearchQuery } from "@t3tools/shared/String";
type Query = Pick<OrchestrationV2SearchThreadInput, "query" | "start" | "offset">;
type Result = OrchestrationV2SearchThreadResult;
type State = {
  readonly draft: string;
  readonly loading: boolean;
  readonly error: boolean;
  readonly result: Result | null;
};
const EMPTY: State = { draft: "", loading: false, error: false, result: null };
export function createForkThreadFindOpenStore() {
  let key: string | null = null;
  const listeners = new Set<() => void>();
  const change = (next: string | null) => {
    if (key === next) return;
    key = next;
    listeners.forEach((listen) => listen());
  };
  return {
    subscribe: (listen: () => void) => {
      listeners.add(listen);
      return () => {
        listeners.delete(listen);
      };
    },
    isOpen: (scope: string) => key === scope,
    open: (scope: string) => change(scope),
    close: (scope: string) => {
      if (key === scope) change(null);
    },
  };
}
export const forkThreadFindOpen = createForkThreadFindOpenStore();
// Only the newest request in a mounted conversation may publish a result or navigate.
export function createForkThreadFindSession(input: {
  search: (query: Query, signal: AbortSignal) => Promise<Result | null>;
  jump: (entryId: string) => void | (() => void);
  debounceMs?: number;
}) {
  let state = EMPTY;
  let request: AbortController | null = null;
  let timer: AbortController | null = null;
  let cancelOwnedJump: (() => void) | undefined;
  const listeners = new Set<() => void>();
  const publish = (next: State) => {
    state = next;
    listeners.forEach((listen) => listen());
  };
  const stop = () => {
    timer?.abort();
    timer = null;
    request?.abort();
    request = null;
    cancelOwnedJump?.();
    cancelOwnedJump = undefined;
  };
  const run = async (query: Query) => {
    const controller = new AbortController();
    request = controller;
    let result: Result | null;
    try {
      result = await input.search(query, controller.signal);
    } catch {
      result = null;
    }
    if (controller.signal.aborted || request !== controller) return;
    request = null;
    publish({ ...state, loading: false, error: result === null, result });
    if (result?.match && state.result === result) {
      const cancel = input.jump(result.match.entryId);
      if (typeof cancel === "function") {
        if (state.result === result) cancelOwnedJump = cancel;
        else cancel();
      }
    }
  };
  const setQuery = (draft: string) => {
    stop();
    const query = normalizeThreadSearchQuery(draft);
    publish({ draft, loading: query.length > 0, error: false, result: null });
    if (!query) return;
    if ((input.debounceMs ?? 250) === 0) void run({ query });
    else {
      const controller = new AbortController();
      timer = controller;
      void Effect.runPromiseExit(Effect.sleep(input.debounceMs ?? 250), {
        signal: controller.signal,
      }).then((exit) => {
        if (exit._tag !== "Success" || timer !== controller || controller.signal.aborted) return;
        timer = null;
        void run({ query });
      });
    }
  };
  const step = (offset: 1 | -1) => {
    const match = state.result?.match;
    if (!match || state.loading) return;
    const query = normalizeThreadSearchQuery(state.draft);
    if (!query) return;
    stop();
    publish({ ...state, loading: true, error: false });
    void run({ query, start: { entryId: match.entryId, occurrence: match.occurrence }, offset });
  };
  return {
    subscribe: (listen: () => void) => {
      listeners.add(listen);
      return () => {
        listeners.delete(listen);
      };
    },
    read: () => state,
    setQuery,
    step,
    clear: () => {
      stop();
      publish(EMPTY);
    },
  };
}

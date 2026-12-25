import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Fiber from "effect/Fiber";
import * as Option from "effect/Option";
import type * as Scope from "effect/Scope";
import type * as Semaphore from "effect/Semaphore";

export type ForkSettledTurnStatus = "completed" | "interrupted" | "failed" | "cancelled";

export interface ForkSettledCommandDetachContext {
  readonly nativeThreadId: string;
  readonly providerTurnId: string;
  readonly finalized: boolean;
  readonly interrupted: boolean;
  readonly promptSettled: boolean;
  readonly promptSettledStatus: ForkSettledTurnStatus | null;
  readonly replyOpen: boolean;
}

export interface ForkSettledCommandDetachDeps<TContext extends ForkSettledCommandDetachContext> {
  readonly driver: string;
  readonly providerSessionId: string;
  readonly graceMillis: number | undefined;
  readonly probeTimeout: Duration.Input;
  readonly sessionScope: Scope.Scope;
  readonly runtimeTransitionPermit: Semaphore.Semaphore;
  readonly getRuntimeCallbackGeneration: () => Effect.Effect<number>;
  readonly getActivitySeq: () => number;
  readonly runAtGeneration: <A, E, R>(
    generation: number,
    effect: Effect.Effect<A, E, R>,
  ) => Effect.Effect<Option.Option<A>, E, R>;
  readonly isActiveTurn: (context: TContext) => Effect.Effect<boolean>;
  readonly hasDetachableWork: (context: TContext) => boolean;
  readonly hasOtherDeferredWork: (context: TContext) => boolean;
  readonly isPaused: (context: TContext) => Effect.Effect<boolean>;
  readonly reconcileSubagents: (context: TContext) => Effect.Effect<void>;
  readonly hasPendingReply: ((sessionId: string) => Effect.Effect<boolean>) | undefined;
  readonly latestStepIsFinalReply: ((sessionId: string) => Effect.Effect<boolean>) | undefined;
  readonly keepAwaitingDetachable: (context: TContext) => Effect.Effect<void>;
  readonly finalizeSettled: (context: TContext, status: "completed") => Effect.Effect<void>;
}

interface DetachState {
  generation: number;
  fiber: Fiber.Fiber<void> | undefined;
}

/**
 * Detaches background commands and one-shot timers started during an already-settled completed
 * turn (such as a post-settle continuation wake) once the model's final reply is confirmed in
 * native history, without waiting for the 30-minute hold or recycling the agent runtime.
 */
export function makeForkSettledCommandDetach<TContext extends ForkSettledCommandDetachContext>(
  deps: ForkSettledCommandDetachDeps<TContext>,
) {
  const states = new WeakMap<TContext, DetachState>();
  const stateOf = (context: TContext): DetachState => {
    let state = states.get(context);
    if (state === undefined) {
      state = { generation: 0, fiber: undefined };
      states.set(context, state);
    }
    return state;
  };

  const cancel = Effect.fnUntraced(function* (context: TContext) {
    const state = states.get(context);
    if (state === undefined) return;
    state.generation += 1;
    const fiber = state.fiber;
    state.fiber = undefined;
    if (fiber !== undefined) {
      yield* Fiber.interrupt(fiber).pipe(Effect.forkDetach, Effect.asVoid);
    }
  });

  const detachIfStillFinished = Effect.fn("AcpAdapter.forkDetachSettledBackgroundWork")(function* (
    context: TContext,
    runtimeGeneration: number,
    verifyGeneration: number,
    activitySeq: number,
  ) {
    const latestStepIsFinalReply = deps.latestStepIsFinalReply;
    if (latestStepIsFinalReply === undefined) return;
    const detached = yield* deps.runAtGeneration(
      runtimeGeneration,
      Effect.gen(function* () {
        const state = stateOf(context);
        const stillCurrent = () =>
          !context.finalized &&
          !context.interrupted &&
          context.promptSettled &&
          context.promptSettledStatus === "completed" &&
          !context.replyOpen &&
          state.generation === verifyGeneration &&
          deps.getActivitySeq() === activitySeq;
        if (!stillCurrent()) return false;
        if (!(yield* deps.isActiveTurn(context))) return false;
        yield* deps.reconcileSubagents(context);
        if (!stillCurrent()) return false;
        if (!deps.hasDetachableWork(context)) return false;
        if (deps.hasOtherDeferredWork(context)) return false;
        if (yield* deps.isPaused(context)) return false;
        // Mandatory: `usage_update` precedes tool calls in the same step, so confirm no tool calls.
        const isFinalReply = yield* latestStepIsFinalReply(context.nativeThreadId).pipe(
          Effect.timeout(deps.probeTimeout),
          Effect.orElseSucceed(() => false),
        );
        if (!stillCurrent() || !isFinalReply) return false;
        const pendingReply =
          deps.hasPendingReply === undefined
            ? false
            : yield* deps.hasPendingReply(context.nativeThreadId).pipe(
                Effect.timeout(deps.probeTimeout),
                Effect.orElseSucceed(() => true),
              );
        if (pendingReply) return false;
        if (!stillCurrent()) return false;
        if (!deps.hasDetachableWork(context)) return false;
        if (deps.hasOtherDeferredWork(context)) return false;
        if (yield* deps.isPaused(context)) return false;
        state.fiber = undefined;
        yield* deps.keepAwaitingDetachable(context);
        yield* deps.finalizeSettled(context, "completed");
        return true;
      }),
    );
    if (Option.contains(detached, true)) {
      yield* Effect.logInfo("orchestration-v2.acp-settled-turn-detached-background-work", {
        driver: deps.driver,
        providerSessionId: deps.providerSessionId,
        providerTurnId: context.providerTurnId,
      });
    }
  });

  const schedule = Effect.fn("AcpAdapter.forkScheduleSettledBackgroundDetach")(function* (
    context: TContext,
  ) {
    const graceMillis = deps.graceMillis;
    if (graceMillis === undefined || deps.latestStepIsFinalReply === undefined) return;
    yield* cancel(context);
    const state = stateOf(context);
    const verifyGeneration = state.generation;
    if (
      !context.promptSettled ||
      context.promptSettledStatus !== "completed" ||
      context.finalized ||
      context.interrupted ||
      context.replyOpen ||
      !deps.hasDetachableWork(context) ||
      deps.hasOtherDeferredWork(context)
    ) {
      return;
    }
    if (yield* deps.isPaused(context)) return;
    const runtimeGeneration = yield* deps.getRuntimeCallbackGeneration();
    if (state.generation !== verifyGeneration) return;
    const activitySeq = deps.getActivitySeq();
    state.fiber = yield* Effect.gen(function* () {
      yield* Effect.sleep(Duration.millis(graceMillis));
      yield* deps.runtimeTransitionPermit.withPermit(
        detachIfStillFinished(context, runtimeGeneration, verifyGeneration, activitySeq),
      );
    }).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          if (state.generation === verifyGeneration) {
            state.fiber = undefined;
          }
        }),
      ),
      Effect.forkIn(deps.sessionScope),
    );
  });

  return { schedule, cancel } as const;
}

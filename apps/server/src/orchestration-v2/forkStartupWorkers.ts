import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as CacheWarmingService from "./CacheWarmingService.ts";
import * as EarlyQuotaResumeWorker from "./forkEarlyQuotaResumeWorker.ts";
import * as ProjectionStoreV2 from "./ProjectionStore.ts";
import * as ThreadReferenceIndex from "./ThreadReferenceIndex.ts";
import * as RuntimeLayer from "./runtimeLayer.ts";

export const layerCacheWarmingWorker = Layer.effectDiscard(
  CacheWarmingService.make.pipe(Effect.flatMap((service) => service.start())),
).pipe(Layer.provide(ProjectionStoreV2.layer));

export const layerThreadReferenceIndexWorker = Layer.effectDiscard(
  ThreadReferenceIndex.start(),
).pipe(Layer.provide(RuntimeLayer.layerEventSink));

export const layerEarlyQuotaResumeWorker = Layer.effectDiscard(EarlyQuotaResumeWorker.start()).pipe(
  Layer.provide(ProjectionStoreV2.layer),
);

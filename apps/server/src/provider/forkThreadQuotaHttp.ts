import { AuthOrchestrationReadScope } from "@t3tools/contracts/auth";
import { EnvironmentHttpApi } from "@t3tools/contracts/environmentHttp";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder";
import * as HttpEffect from "effect/http/HttpEffect";
import * as HttpServerResponse from "effect/http/HttpServerResponse";
import { requireEnvironmentScope } from "../auth/http.ts";
import * as ProjectionStore from "../orchestration-v2/ProjectionStore.ts";
import * as ForkThreadQuota from "./ForkThreadQuota.ts";

export const layer = HttpApiBuilder.group(
  EnvironmentHttpApi,
  "threadQuota",
  Effect.fnUntraced(function* (handlers) {
    const quota = yield* ForkThreadQuota.ForkThreadQuota;
    return handlers.handle(
      "read",
      Effect.fn("environment.threadQuota.read")(function* (args) {
        yield* requireEnvironmentScope(AuthOrchestrationReadScope);
        yield* HttpEffect.appendPreResponseHandler((_request, response) =>
          Effect.succeed(HttpServerResponse.setHeader(response, "cache-control", "no-store")),
        );
        return yield* quota.read(args.params.threadId);
      }),
    );
  }),
);

export const layerWithStore = layer.pipe(
  Layer.provide(ForkThreadQuota.layer),
  Layer.provide(ProjectionStore.layer),
);

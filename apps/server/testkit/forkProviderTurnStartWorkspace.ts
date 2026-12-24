import { EventId, type ProjectId } from "@t3tools/contracts/baseSchemas";
import * as ProjectStore from "../src/orchestration-v2/ProjectStore.ts";
import * as SqlitePersistence from "../src/persistence/Sqlite.ts";
import * as Effect from "effect/Effect";
import * as Layer from "effect/Layer";

export const layerProjectStoreWorkspace = (projectId: ProjectId, workspaceRoot: string) =>
  Layer.effect(
    ProjectStore.ProjectStoreV2,
    Effect.gen(function* () {
      const projects = yield* ProjectStore.ProjectStoreV2;
      const at = "2026-06-20T00:00:00.000Z";
      yield* projects.apply({
        sequence: 1,
        eventId: EventId.make("event-provider-turn-start-project"),
        aggregateKind: "project",
        aggregateId: projectId,
        occurredAt: at,
        commandId: null,
        causationEventId: null,
        correlationId: null,
        metadata: {},
        type: "project.created",
        payload: {
          projectId,
          title: "Test project",
          workspaceRoot,
          defaultModelSelection: null,
          scripts: [],
          createdAt: at,
          updatedAt: at,
        },
      });
      return projects;
    }),
  ).pipe(Layer.provide(ProjectStore.layer.pipe(Layer.provide(SqlitePersistence.layerMemory))));

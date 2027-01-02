import { it } from "@effect/vitest";
import { runForkTrafficRouteScenario } from "./ForkTrafficPage.app.scenario";

it.live("preserves Traffic chart and breakdown grouping across period changes and refresh", () =>
  runForkTrafficRouteScenario("grouping"),
);

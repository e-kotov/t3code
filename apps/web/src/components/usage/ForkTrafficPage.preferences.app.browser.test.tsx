import { it } from "@effect/vitest";
import { runForkTrafficRouteScenario } from "./ForkTrafficPage.app.scenario";

it.live("preserves Usage preferences and scrolls live Traffic updates across pane switches", () =>
  runForkTrafficRouteScenario("preferences"),
);

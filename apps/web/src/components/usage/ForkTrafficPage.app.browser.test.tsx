import { it } from "@effect/vitest";
import { runForkTrafficRouteScenario } from "./ForkTrafficPage.app.scenario";

it.live(
  "opens Traffic from the Usage route without starting usage or limits reads in that pane",
  () => runForkTrafficRouteScenario("traffic"),
);

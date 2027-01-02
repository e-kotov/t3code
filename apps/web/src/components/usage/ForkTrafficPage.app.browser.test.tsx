import { it } from "@effect/vitest";
import { runForkTrafficRouteScenario } from "./ForkTrafficPage.app.scenario";

it.live(
  "opens Traffic from the Usage route without starting usage or limits reads in that pane",
  () => runForkTrafficRouteScenario("traffic"),
  // Real route navigation, IndexedDB refreshes, and multiple periods need a bounded longer window.
  60_000,
);

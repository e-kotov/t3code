import { OrchestratorMcpFailure } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import { McpSchema, Tool, Toolkit } from "effect/ai";
import * as McpToolAccess from "../../McpToolAccess.ts";
import * as McpInvocationContext from "../../McpInvocationContext.ts";
import * as ThreadManagementService from "../../../orchestration-v2/ThreadManagementService.ts";
import {
  BetterWrightHandoff,
  BrowserHandoffInput,
  BrowserHandoffResult,
} from "../../../preview/BetterWrightHandoff.ts";
export { layer as serviceLayer } from "../../../preview/BetterWrightHandoff.ts";

export const toolkit = Toolkit.make(
  Tool.make("browser_handoff", {
    description:
      "Hand an existing BetterWright page to the user on desktop or mobile. Get session and pageId from tabs; pass the same profile. Wait for Take control then Release control. Do not drive the page while waiting. Recheck that page; release does not prove CAPTCHA success. Disconnect does not complete the handoff. No file uploads, downloads, or native dialogs.",
    parameters: BrowserHandoffInput,
    success: BrowserHandoffResult,
    failure: OrchestratorMcpFailure,
    dependencies: [
      McpInvocationContext.McpInvocationContext,
      ThreadManagementService.ThreadManagementService,
      BetterWrightHandoff,
    ],
  })
    .annotate(Tool.Title, "Hand browser control to you")
    .annotate(Tool.OpenWorld, true)
    .annotate(Tool.Destructive, false)
    .annotate(McpSchema.EnabledWhen, McpInvocationContext.hiddenFromOutsideClients),
);

export const handlers = McpToolAccess.toLayer(toolkit, {
  browser_handoff: McpToolAccess.actsAsCaller((input) =>
    Effect.gen(function* () {
      const scope = yield* McpInvocationContext.McpInvocationContext;
      if (!scope.thread || !scope.capabilities.has("preview")) {
        return yield* new OrchestratorMcpFailure({
          code: "capability_denied",
          message: "Browser handoff needs this thread's preview capability.",
        });
      }
      return yield* (yield* BetterWrightHandoff).request(scope.thread.threadId, input);
    }),
  ),
});

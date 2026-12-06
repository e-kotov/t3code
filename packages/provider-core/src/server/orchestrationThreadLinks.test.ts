import { assert, describe, it } from "@effect/vitest";

import { T3_CODE_ORCHESTRATION_INSTRUCTIONS } from "./orchestrationInstructions.ts";

describe("T3 thread link guidance", () => {
  // Chat Markdown renders a link inside a code span as text, so the thread chip never appears.
  it("keeps thread links out of code spans", () => {
    const line = T3_CODE_ORCHESTRATION_INSTRUCTIONS.split("\n").find((text) =>
      text.includes("mention a thread by its `link`"),
    );
    assert.isDefined(line);
    assert.include(line, "bare Markdown link");
    assert.include(line, "never in backticks or a code block");
  });
});

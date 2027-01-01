import { EnvironmentId, MessageId, ThreadId } from "@t3tools/contracts/baseSchemas";
import {
  collectAssistantCitations,
  serializeAssistantCitation,
  withAssistantCitationComment,
} from "@t3tools/shared/assistantCitations";
import { describe, expect, it } from "vite-plus/test";

import {
  createDuplicateCitationIdentity,
  matchesDuplicateCitationIdentity,
} from "./forkCitationCommentInput";

const citation = {
  version: 1 as const,
  environmentId: EnvironmentId.make("environment"),
  threadId: ThreadId.make("thread"),
  messageId: MessageId.make("message"),
  text: "retry loop",
  start: 0,
  end: 10,
  prefix: "",
  suffix: "",
};

const marker = (comment: string) =>
  serializeAssistantCitation(withAssistantCitationComment(citation, comment));

describe("duplicate citation identity", () => {
  it("uses a different voice key each time without changing the saved prompt identity", () => {
    const prompt = `${marker("first")} ${marker("second")}`;
    const match = collectAssistantCitations(prompt)[0]!;
    const first = createDuplicateCitationIdentity(prompt, match);
    const second = createDuplicateCitationIdentity(prompt, match);
    expect(second.prompt).toBe(first.prompt);
    expect(second.key).toBe(first.key + 1);
    const saved = `${marker("first edited")} ${marker("second")}`;
    expect(
      matchesDuplicateCitationIdentity(saved, collectAssistantCitations(saved)[0]!, first),
    ).toBe(true);
    const reordered = `${marker("second")} ${marker("first edited")}`;
    expect(
      matchesDuplicateCitationIdentity(reordered, collectAssistantCitations(reordered)[0]!, first),
    ).toBe(false);
  });
});

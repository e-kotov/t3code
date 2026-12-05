import { describe, expect, it } from "vite-plus/test";
import { EnvironmentId, ThreadId } from "@t3tools/contracts";

import { launchSenderFields } from "./launchSender.ts";

describe("launchSenderFields", () => {
  const linked = {
    environmentId: EnvironmentId.make("env-laptop"),
    threadId: ThreadId.make("thread-coordinator"),
    title: "Routing",
  };

  it("names a calling thread here by its id", () => {
    expect(launchSenderFields(ThreadId.make("thread-here"), linked)).toEqual({
      senderThreadId: "thread-here",
    });
  });

  it("names a linked environment's agent thread by the link's sender", () => {
    expect(launchSenderFields(undefined, linked)).toEqual({ linkedSender: linked });
  });

  it("names nobody for a client outside any thread", () => {
    expect(launchSenderFields(undefined, undefined)).toEqual({});
  });
});

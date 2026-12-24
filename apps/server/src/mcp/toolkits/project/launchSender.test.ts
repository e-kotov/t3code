import { describe, expect, it } from "vite-plus/test";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";

import { launchedByField, launchSenderFields } from "./launchSender.ts";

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

describe("launchedByField", () => {
  const here = EnvironmentId.make("env-here");
  const linked = {
    environmentId: EnvironmentId.make("env-laptop"),
    threadId: ThreadId.make("thread-coordinator"),
    title: "Routing",
  };

  it("names a calling thread here with this environment", () => {
    expect(launchedByField(here, { id: ThreadId.make("thread-a"), title: "A" }, linked)).toEqual({
      launchedBy: { environmentId: here, threadId: "thread-a", title: "A" },
    });
  });

  it("names a linked environment's agent thread, and nobody for an outside client", () => {
    expect(launchedByField(here, undefined, linked)).toEqual({ launchedBy: linked });
    expect(launchedByField(here, undefined, undefined)).toEqual({});
  });
});

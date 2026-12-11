import { describe, expect, it } from "@effect/vitest";

import {
  decodeForkPendingShare,
  filterForkShareThreads,
  type ForkPendingShare,
  type ForkShareDestination,
  makeForkShareController,
  mergeSharedTextOnce,
} from "./forkShareDestinations.ts";
import type { ParsedIncomingShare } from "./incomingShareModel.ts";

const share: ParsedIncomingShare = {
  fingerprint: "share-1",
  text: "Shared note",
  fileURLs: [],
  allFileURIs: [],
};
const first: ForkShareDestination = { environmentId: "env", threadId: "first" };
const second: ForkShareDestination = { environmentId: "env", threadId: "second" };
const draft: ForkShareDestination = {
  environmentId: "env",
  threadId: "draft",
  newChat: { projectId: "project" },
};

function harness(
  options: {
    pending?: ForkPendingShare | null;
    failApply?: number;
    pauseApply?: Promise<void>;
    nextShare?: () => ParsedIncomingShare | null;
    moveBlockReason?: string;
    beforeReadPending?: () => Promise<void>;
  } = {},
) {
  const log: string[] = [];
  let pending = options.pending ?? null;
  let failures = options.failApply ?? 0;
  const controller = makeForkShareController({
    readPending: async () => {
      await options.beforeReadPending?.();
      return pending;
    },
    writePending: async (next) => {
      pending = next;
      log.push(`pending:${next === null ? "none" : `${next.phase}:${next.destination.threadId}`}`);
    },
    currentThread: () => first,
    validate: (destination) => (destination.threadId === "archived" ? "unavailable" : null),
    moveBlockReason: async () => options.moveBlockReason ?? null,
    apply: async (_share, destination, resumed) => {
      log.push(`apply:${destination.threadId}${resumed ? ":resumed" : ""}`);
      await options.pauseApply;
      if (failures > 0) {
        failures -= 1;
        throw new Error("disk full");
      }
    },
    newChatDestination: () => draft,
    release: async () => {
      log.push("release");
    },
    nextShare: options.nextShare ?? (() => null),
    openDestination: (destination) => log.push(`open:${destination.threadId}`),
    showSheet: () => log.push("sheet"),
    hideSheet: () => log.push("hide"),
    showWaiting: () => log.push("waiting"),
    errorText: (error) => (error instanceof Error ? error.message : "failed"),
    noServerText: () => "no server",
  });
  return { controller, log, pending: () => pending };
}

describe("fork share destinations", () => {
  it("reserves the conversation, merges once and only then acknowledges the share", async () => {
    const { controller, log, pending } = harness();
    await controller.offer(share);
    expect(controller.getSnapshot()?.current).toEqual(first);
    await controller.choose(second);
    expect(log).toEqual([
      "sheet",
      "pending:chosen:second",
      "apply:second",
      "pending:merged:second",
      "release",
      "pending:none",
      "hide",
      "open:second",
    ]);
    expect(pending()).toBeNull();
    expect(controller.getSnapshot()).toBeNull();
  });

  it("retains a dismissed share ahead of the next native batch", async () => {
    const next = { ...share, fingerprint: "share-2" };
    const { controller, log } = harness({ nextShare: () => next });
    await controller.offer(share);
    controller.close();
    await controller.offer(next);
    expect(controller.getSnapshot()?.share).toEqual(share);
    await controller.choose(first);
    expect(controller.getSnapshot()?.share).toEqual(next);
    expect(log.filter((entry) => entry === "release")).toHaveLength(1);
  });

  it("reads a queued share once when startup and the native callback both offer it", async () => {
    const waiting = Promise.withResolvers<void>();
    let reads = 0;
    const { controller, log } = harness({
      beforeReadPending: () => (++reads === 1 ? waiting.promise : Promise.resolve()),
    });
    const firstOffer = controller.offer(share);
    await controller.offer(share);
    waiting.resolve();
    await firstOffer;
    expect(reads).toBe(1);
    expect(log).toEqual(["sheet"]);
  });

  it("acknowledges a share a relaunch finds already merged without adding it again", async () => {
    const merged = { version: 1 as const, fingerprint: "share-1", destination: first };
    const { controller, log } = harness({ pending: { ...merged, phase: "merged" } });
    await controller.offer(share);
    expect(log).toEqual(["release", "pending:none", "hide"]);
    expect(controller.getSnapshot()).toBeNull();
  });

  it("keeps an interrupted import on its conversation until it is retried or moved", async () => {
    const chosen = { version: 1 as const, fingerprint: "share-1", destination: first };
    const { controller, log } = harness({ pending: { ...chosen, phase: "chosen" }, failApply: 1 });
    await controller.offer(share);
    expect(controller.getSnapshot()?.reserved).toEqual(first);
    await controller.choose(second);
    expect(log).toEqual(["sheet"]);
    await controller.retry();
    expect(log.at(-1)).toBe("apply:first:resumed");
    expect(controller.getSnapshot()?.error).toBe("disk full");
    expect(controller.getSnapshot()?.reserved).toEqual(first);
    await controller.move();
    expect(controller.getSnapshot()?.reserved).toBeNull();
    await controller.newChat({ environmentId: "env", projectId: "project" });
    expect(log.slice(-4)).toEqual(["release", "pending:none", "hide", "open:draft"]);
  });

  it("keeps the old destination when it already holds part of an interrupted import", async () => {
    const { controller, pending } = harness({ failApply: 1, moveBlockReason: "Draft has content" });
    await controller.offer(share);
    await controller.choose(first);
    await controller.move();
    expect(pending()?.destination).toEqual(first);
    expect(controller.getSnapshot()?.error).toBe("Draft has content");
  });

  it("recovers a new conversation import using the same draft after a restart", async () => {
    const interrupted = harness({ failApply: 1 });
    await interrupted.controller.offer(share);
    await interrupted.controller.newChat({ environmentId: "env", projectId: "project" });
    expect(interrupted.pending()?.destination).toEqual(draft);
    const recovered = harness({
      pending: decodeForkPendingShare(JSON.stringify(interrupted.pending())),
    });
    await recovered.controller.offer(share);
    await recovered.controller.retry();
    expect(recovered.log).toContain("apply:draft:resumed");
    expect(recovered.log.at(-1)).toBe("open:draft");
  });

  it("refuses an unavailable conversation and keeps a closed chooser waiting", async () => {
    const { controller, log } = harness();
    await controller.offer(share);
    await controller.choose({ environmentId: "env", threadId: "archived" });
    expect(controller.getSnapshot()?.error).toBe("unavailable");
    controller.close();
    await controller.offer(share);
    controller.reopen();
    expect(log).toEqual(["sheet", "waiting", "waiting", "sheet"]);
    await controller.discard();
    expect(log.slice(-3)).toEqual(["release", "pending:none", "hide"]);
  });

  it("searches conversations by title and project, newest first", () => {
    const thread = (destination: ForkShareDestination, title: string, updatedAt: string) => ({
      ...destination,
      title,
      projectName: title === "Other" ? "web" : "t3",
      environmentName: "Mac",
      updatedAt,
    });
    const threads = [
      thread(first, "Parser fix", "1"),
      thread(second, "Parser docs", "2"),
      thread({ environmentId: "env", threadId: "x" }, "Other", "3"),
    ];
    const found = filterForkShareThreads(threads, " parser T3 ");
    expect(found.map((match) => match.threadId)).toEqual(["second", "first"]);
  });

  it("adds shared text once and ignores a malformed saved share", () => {
    expect(mergeSharedTextOnce("Draft", "Shared note")).toBe("Draft\n\nShared note");
    expect(mergeSharedTextOnce("Draft\n\nShared note", "Shared note")).toBe("Draft\n\nShared note");
    expect(decodeForkPendingShare('{"version":1,"fingerprint":"x"}')).toBeNull();
    expect(decodeForkPendingShare("not json")).toBeNull();
    const saved = JSON.stringify({
      version: 1,
      fingerprint: "x",
      phase: "chosen",
      destination: { environmentId: "e", threadId: "t" },
    });
    expect(decodeForkPendingShare(saved)?.destination).toEqual({
      environmentId: "e",
      threadId: "t",
    });
  });
});

import { describe, expect, it } from "vite-plus/test";
import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type {
  ThreadReference,
  ThreadTreeLinks,
  ThreadTreeLinkTarget,
} from "@t3tools/contracts/fork/threadTree";

import {
  mergeThreadReferences,
  threadTreeChildren,
  threadTreeParent,
  threadTreeParentFromReferences,
  visibleThreadReferences,
  type ThreadTreeShell,
} from "./threadTree.ts";

const laptop = EnvironmentId.make("env-laptop");
const server = EnvironmentId.make("env-server");
const coordinator = ThreadId.make("thread-coordinator");

const shell = (
  environmentId: EnvironmentId,
  id: string,
  overrides: Partial<ThreadTreeShell> = {},
): ThreadTreeShell => ({
  environmentId,
  id: ThreadId.make(id),
  createdAt: "2026-12-05T08:00:00.000Z",
  lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: ThreadId.make(id) },
  delegatedFrom: null,
  ...overrides,
});

const target = (
  environmentId: EnvironmentId,
  id: string,
  kind: ThreadTreeLinkTarget["kind"],
  title: string | null = null,
): ThreadTreeLinkTarget => ({ environmentId, threadId: ThreadId.make(id), kind, title });

const launchedBy: ThreadTreeLinks = {
  parent: target(laptop, coordinator, "launched", "Routing"),
  children: [],
};

describe("threadTreeParent", () => {
  it("follows a delegation to the linked environment that asked for it", () => {
    const child = shell(server, "child", {
      delegatedFrom: { environmentId: laptop, threadId: coordinator, title: "Routing" },
    });
    expect(threadTreeParent(child, null)).toEqual(
      target(laptop, coordinator, "delegated", "Routing"),
    );
  });

  it("prefers the lineage the shell records over the server's read", () => {
    const child = shell(laptop, "side", {
      lineage: {
        parentThreadId: coordinator,
        relationshipToParent: "fork",
        rootThreadId: coordinator,
        sideChat: true,
      },
    });
    expect(threadTreeParent(child, launchedBy)).toEqual(target(laptop, coordinator, "side-chat"));
  });

  it("uses the server's read for a thread an agent launched", () => {
    expect(threadTreeParent(shell(server, "worker"), launchedBy)).toEqual(launchedBy.parent);
    // A thread on an environment this client has no shell for still has its launcher.
    expect(threadTreeParent(null, launchedBy)).toEqual(launchedBy.parent);
    expect(threadTreeParent(shell(server, "worker"), null)).toBeNull();
  });
});

describe("threadTreeChildren", () => {
  const ref = { environmentId: laptop, threadId: coordinator };
  const forkOf = {
    parentThreadId: coordinator,
    relationshipToParent: "fork",
    rootThreadId: coordinator,
  } as const;

  it("merges shell lineage from every environment with what the thread launched", () => {
    const shells = [
      shell(laptop, "fork", { createdAt: "2026-12-05T09:00:00.000Z", lineage: forkOf }),
      shell(server, "remote-task", {
        createdAt: "2026-12-05T08:30:00.000Z",
        delegatedFrom: { environmentId: laptop, threadId: coordinator, title: "Routing" },
      }),
      // The same parent id on another environment names a different thread.
      shell(server, "fork-elsewhere", { lineage: forkOf }),
      shell(server, "launched-known", { createdAt: "2026-12-05T08:45:00.000Z" }),
      shell(laptop, "unrelated"),
    ];
    const links: ThreadTreeLinks = {
      parent: null,
      children: [
        target(server, "remote-task", "delegated", "Task"),
        target(server, "launched-known", "launched"),
        target(server, "launched-unseen", "launched", "Worker"),
        target(laptop, coordinator, "launched"),
      ],
    };
    expect(threadTreeChildren({ ref, shells, links })).toEqual([
      target(server, "remote-task", "delegated", "Task"),
      target(server, "launched-known", "launched"),
      target(laptop, "fork", "fork"),
      target(server, "launched-unseen", "launched", "Worker"),
    ]);
    // Without the server's read, the shells still give recorded lineage.
    expect(threadTreeChildren({ ref, shells, links: null })).toEqual([
      target(server, "remote-task", "delegated"),
      target(laptop, "fork", "fork"),
    ]);
  });

  it("keeps the recorded relationship when a launch also names the child", () => {
    const shells = [
      shell(laptop, "task", { lineage: { ...forkOf, relationshipToParent: "subagent" } }),
    ];
    const links: ThreadTreeLinks = {
      parent: null,
      children: [target(laptop, "task", "launched", "Task")],
    };
    expect(threadTreeChildren({ ref, shells, links })).toEqual([
      target(laptop, "task", "subagent", "Task"),
    ]);
  });
});

const reference = (
  id: string,
  direction: ThreadReference["direction"],
  kinds: ThreadReference["kinds"],
  lastAt: string,
): ThreadReference => ({
  environmentId: laptop,
  threadId: ThreadId.make(id),
  direction,
  kinds,
  lastAt,
});

describe("mergeThreadReferences", () => {
  it("keeps the larger count when two environments recorded the same send", () => {
    const merged = mergeThreadReferences([
      {
        environmentId: laptop,
        status: "answered",
        references: {
          indexing: false,
          items: [
            reference(
              "coordinator",
              "incoming",
              [{ kind: "message", count: 3 }],
              "2026-12-05T09:00:00Z",
            ),
          ],
        },
      },
      {
        environmentId: server,
        status: "answered",
        references: {
          indexing: true,
          items: [
            reference(
              "coordinator",
              "incoming",
              [
                { kind: "read", count: 4 },
                { kind: "message", count: 2 },
                { kind: "launched", count: 1 },
              ],
              "2026-12-05T10:00:00Z",
            ),
            reference("reviewer", "outgoing", [{ kind: "link", count: 1 }], "2026-12-05T08:00:00Z"),
          ],
        },
      },
      { environmentId: EnvironmentId.make("env-old"), status: "answered", references: undefined },
      { environmentId: EnvironmentId.make("env-down"), status: "failed" },
      { environmentId: EnvironmentId.make("env-slow"), status: "pending" },
    ]);
    expect(
      merged.items.map((item) => [item.threadId, item.direction, item.kinds, item.lastAt]),
    ).toEqual([
      [
        "coordinator",
        "incoming",
        [
          { kind: "launched", count: 1 },
          { kind: "message", count: 3 },
          { kind: "read", count: 4 },
        ],
        "2026-12-05T10:00:00Z",
      ],
      ["reviewer", "outgoing", [{ kind: "link", count: 1 }], "2026-12-05T08:00:00Z"],
    ]);
    expect(merged.indexing).toEqual([server]);
    expect(merged.outdated).toEqual(["env-old"]);
    expect(merged.failed).toEqual(["env-down"]);
    expect(merged.pending).toEqual(["env-slow"]);
  });

  it("hides reads unless asked, and drops a thread that was only read", () => {
    const items = [
      reference("poller", "incoming", [{ kind: "read", count: 9 }], "2026-12-05T09:00:00Z"),
      reference(
        "coordinator",
        "incoming",
        [
          { kind: "message", count: 1 },
          { kind: "read", count: 2 },
        ],
        "2026-12-05T08:00:00Z",
      ),
    ];
    expect(
      visibleThreadReferences(items, false).map((item) => [item.threadId, item.kinds]),
    ).toEqual([["coordinator", [{ kind: "message", count: 1 }]]]);
    expect(visibleThreadReferences(items, true)).toEqual(items);
  });
});

describe("threadTreeParentFromReferences", () => {
  it("names the one thread that launched this one, and no parent when several claim it", () => {
    const launcher = reference(
      "coordinator",
      "incoming",
      [{ kind: "launched", count: 1 }],
      "2026-12-05T08:00:00Z",
    );
    expect(threadTreeParentFromReferences([launcher])).toEqual(
      target(laptop, "coordinator", "launched"),
    );
    expect(
      threadTreeParentFromReferences([
        reference("child", "outgoing", [{ kind: "launched", count: 1 }], "2026-12-05T08:00:00Z"),
      ]),
    ).toBeNull();
    expect(
      threadTreeParentFromReferences([
        launcher,
        reference("other", "incoming", [{ kind: "launched", count: 1 }], "2026-12-05T09:00:00Z"),
      ]),
    ).toBeNull();
  });
});

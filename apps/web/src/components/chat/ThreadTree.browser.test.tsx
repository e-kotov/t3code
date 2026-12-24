import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import type { ThreadReference, ThreadTreeLinks } from "@t3tools/contracts/fork/threadTree";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import "../../index.css";

const laptop = EnvironmentId.make("env-laptop");
const cluster = EnvironmentId.make("env-cluster");
const offline = EnvironmentId.make("env-offline");

const { links, references } = vi.hoisted(() => ({
  links: new Map<string, { readonly data: unknown; readonly error: string | null }>(),
  references: new Map<string, unknown>(),
}));
const linkKey = (environmentId: string, threadId: string) => `${environmentId}/${threadId}`;

const shell = (
  environmentId: EnvironmentId,
  id: string,
  title: string,
  overrides: Partial<EnvironmentThreadShell> = {},
) =>
  ({
    environmentId,
    id: ThreadId.make(id),
    title,
    createdAt: "2026-12-05T08:00:00.000Z",
    lineage: { parentThreadId: null, relationshipToParent: null, rootThreadId: ThreadId.make(id) },
    delegatedFrom: null,
    latestRun: null,
    ...overrides,
  }) as EnvironmentThreadShell;

const shells = [
  shell(laptop, "coordinator", "Routing coordinator"),
  shell(laptop, "coordinator-fork", "Routing coordinator (fork)", {
    createdAt: "2026-12-05T09:30:00.000Z",
    lineage: {
      parentThreadId: ThreadId.make("coordinator"),
      relationshipToParent: "fork",
      rootThreadId: ThreadId.make("coordinator"),
    },
  }),
  shell(cluster, "supervisor", "Supervisor: linkage PR", {
    createdAt: "2026-12-05T08:51:00.000Z",
    latestRun: { status: "running" } as EnvironmentThreadShell["latestRun"],
  }),
  shell(cluster, "supervisor-task", "Check the parity run", {
    createdAt: "2026-12-05T09:10:00.000Z",
    lineage: {
      parentThreadId: ThreadId.make("supervisor"),
      relationshipToParent: "subagent",
      rootThreadId: ThreadId.make("supervisor"),
    },
  }),
  shell(laptop, "stack-test", "Upstream stack test", { createdAt: "2026-12-05T08:52:00.000Z" }),
  shell(cluster, "older-worker", "Worker launched before launches were recorded", {
    createdAt: "2026-12-05T08:55:00.000Z",
  }),
  shell(laptop, "poller", "Status poller", { createdAt: "2026-12-05T08:56:00.000Z" }),
];

const tree = (data: ThreadTreeLinks) => ({ data, error: null });
links.set(
  linkKey(cluster, "supervisor"),
  tree({
    parent: {
      environmentId: laptop,
      threadId: ThreadId.make("coordinator"),
      kind: "launched",
      title: "Routing coordinator",
    },
    children: [],
  }),
);
links.set(
  linkKey(laptop, "coordinator"),
  tree({
    parent: null,
    children: [
      {
        environmentId: cluster,
        threadId: ThreadId.make("supervisor"),
        kind: "launched",
        title: "Supervisor",
      },
      {
        environmentId: laptop,
        threadId: ThreadId.make("stack-test"),
        kind: "launched",
        title: null,
      },
      {
        environmentId: offline,
        threadId: ThreadId.make("far-away"),
        kind: "launched",
        title: "Archive check",
      },
    ],
  }),
);
links.set(linkKey(laptop, "stack-test"), tree({ parent: null, children: [] }));
links.set(linkKey(cluster, "older-worker"), tree({ parent: null, children: [] }));

const merged = (items: ReadonlyArray<ThreadReference>, failed: ReadonlyArray<string> = []) => ({
  items,
  pending: [],
  indexing: [],
  failed,
  outdated: [],
});
const reference = (
  environmentId: EnvironmentId,
  id: string,
  direction: ThreadReference["direction"],
  kinds: ThreadReference["kinds"],
): ThreadReference => ({
  environmentId,
  threadId: ThreadId.make(id),
  direction,
  kinds,
  lastAt: "2026-12-05T10:00:00.000Z",
});
// Only the launcher's environment recorded this launch; the worker itself names no parent.
references.set(
  linkKey(cluster, "older-worker"),
  merged([reference(cluster, "supervisor", "incoming", [{ kind: "launched", count: 1 }])]),
);
references.set(
  linkKey(laptop, "stack-test"),
  merged(
    [
      reference(laptop, "coordinator", "incoming", [
        { kind: "message", count: 2 },
        { kind: "read", count: 5 },
      ]),
      reference(laptop, "poller", "incoming", [{ kind: "read", count: 7 }]),
      reference(cluster, "supervisor", "outgoing", [{ kind: "link", count: 1 }]),
    ],
    [offline],
  ),
);
links.set(linkKey(offline, "far-away"), { data: null, error: "The environment has no session." });

vi.mock(import("../../state/threadTree"), () => ({
  threadTreeLinks: ((target: { environmentId: string; input: { threadId: string } }) =>
    linkKey(target.environmentId, target.input.threadId)) as never,
  useThreadReferences: ((ref: ScopedThreadRef | null) =>
    ref === null
      ? null
      : (references.get(linkKey(ref.environmentId, ref.threadId)) ?? merged([]))) as never,
}));
vi.mock(import("../../state/query"), async (original) => ({
  ...(await original()),
  useEnvironmentQuery: ((key: string | null) => {
    const entry = key === null ? undefined : links.get(key);
    return {
      data: entry?.data ?? null,
      error: entry?.error ?? null,
      isPending: false,
      isSuccess: entry !== undefined && entry.error === null,
    };
  }) as never,
}));
vi.mock(import("../../state/entities"), async (original) => ({
  ...(await original()),
  useQuietThreadShells: () => shells,
  useQuietThreadShell: ((ref: ScopedThreadRef | null) =>
    shells.find(
      (candidate) =>
        candidate.environmentId === ref?.environmentId && candidate.id === ref?.threadId,
    ) ?? null) as never,
}));
vi.mock(import("../../state/environments"), async (original) => ({
  ...(await original()),
  useEnvironment: ((environmentId: string | null) =>
    environmentId === laptop
      ? { label: "Laptop" }
      : environmentId === cluster
        ? { label: "Cluster" }
        : null) as never,
}));

import { ThreadTreeView } from "./ThreadTree";
import { ThreadsPanel } from "./ThreadsPanel";

const treeItems = (tree: { element: () => Element }) =>
  Array.from(tree.element().querySelectorAll<HTMLElement>("li[data-thread-tree-item]")).map(
    (item) => item.dataset.threadTreeItem,
  );

it("shows the open thread inside the tree its launcher started, across environments", async () => {
  const onOpen = vi.fn();
  await using _screen = await render(
    <ThreadTreeView
      current={{ environmentId: cluster, threadId: ThreadId.make("supervisor") }}
      onOpen={onOpen}
    />,
    { router: `/${cluster}/supervisor` },
  );
  const tree = page.getByRole("list", { name: "Thread tree" });
  await expect.element(tree).toBeVisible();
  // The launcher is the root; the open thread sits under it with its own subagent shown.
  expect(treeItems(tree)).toEqual([
    "Routing coordinator",
    "Supervisor: linkage PR",
    "Check the parity run",
    "Upstream stack test",
    "Routing coordinator (fork)",
    "Archive check",
  ]);
  const current = tree.element().querySelector("[aria-current=page] > div");
  expect(current?.textContent).toBe("Supervisor: linkage PRlaunched");
  // Threads on another environment than the open one name it.
  const root = tree.element().querySelector("li[data-thread-tree-item] > div");
  expect(root?.textContent).toBe("Routing coordinatorLaptop");
  await expect.element(page.getByText("Not connected", { exact: true })).toBeVisible();

  // Branches open and close from the keyboard; the button reports its state.
  const supervisorBranch = page.getByRole("button", {
    name: "Threads started from Supervisor: linkage PR",
  });
  await expect.element(supervisorBranch).toHaveAttribute("aria-expanded", "true");
  supervisorBranch.element().focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(supervisorBranch).toHaveAttribute("aria-expanded", "false");
  expect(treeItems(tree)).not.toContain("Check the parity run");
  await userEvent.keyboard(" ");
  await expect.element(supervisorBranch).toHaveAttribute("aria-expanded", "true");
  expect(treeItems(tree)).toContain("Check the parity run");

  // A thread elsewhere in the tree is handed to the opener with how it was clicked.
  await userEvent.click(page.getByRole("button", { name: "Upstream stack test", exact: true }));
  expect(onOpen).toHaveBeenCalledOnce();
  expect(onOpen.mock.calls[0]?.[0]).toEqual({ environmentId: laptop, threadId: "stack-test" });
  expect(onOpen.mock.calls[0]?.[2]).toBe("primary");
});

it("says when a branch cannot be read instead of showing it as empty", async () => {
  await using _screen = await render(
    <ThreadTreeView
      current={{ environmentId: offline, threadId: ThreadId.make("far-away") }}
      onOpen={() => {}}
    />,
    { router: `/${offline}/far-away` },
  );
  await expect
    .element(page.getByText("Threads this one launched cannot be read from its environment."))
    .toBeVisible();
  expect(page.getByText("No threads started from here.").elements()).toHaveLength(0);
});

it("finds the launcher of a thread that records none from another environment's references", async () => {
  await using _screen = await render(
    <ThreadTreeView
      current={{ environmentId: cluster, threadId: ThreadId.make("older-worker") }}
      onOpen={() => {}}
    />,
    { router: `/${cluster}/older-worker` },
  );
  const tree = page.getByRole("list", { name: "Thread tree" });
  await expect.element(tree).toBeVisible();
  await vi.waitFor(() =>
    expect(treeItems(tree).slice(0, 2)).toEqual(["Routing coordinator", "Supervisor: linkage PR"]),
  );
  const current = tree.element().querySelector("[aria-current=page] > div");
  expect(current?.textContent).toBe("Worker launched before launches were recordedlaunched");
});

it("lists references apart from the tree, with reads only on request", async () => {
  await using _screen = await render(
    <ThreadsPanel threadRef={{ environmentId: laptop, threadId: ThreadId.make("stack-test") }} />,
    { router: `/${laptop}/stack-test` },
  );
  const incoming = page.getByRole("list", { name: "Threads that refer to this one" });
  const outgoing = page.getByRole("list", { name: "Threads this one refers to" });
  await expect.element(incoming).toBeVisible();
  const rows = (list: { element: () => Element }) =>
    Array.from(list.element().querySelectorAll<HTMLElement>("li[data-thread-reference]")).map(
      (row) => row.dataset.threadReference,
    );
  expect(rows(incoming)).toEqual(["Routing coordinator"]);
  await expect.element(incoming.getByText("2 messages")).toBeVisible();
  expect(incoming.getByText("read 5 times").elements()).toHaveLength(0);
  expect(rows(outgoing)).toEqual(["Supervisor: linkage PR"]);
  await expect.element(outgoing.getByText("linked 1 time")).toBeVisible();
  // A machine that could not answer says so rather than looking like it has nothing.
  await expect
    .element(page.getByText(`References from ${offline} could not be read.`))
    .toBeVisible();

  await userEvent.click(page.getByText("Include reads"));
  await vi.waitFor(() => expect(rows(incoming)).toEqual(["Routing coordinator", "Status poller"]));
  await expect.element(incoming.getByText("read 7 times")).toBeVisible();
  // The tree above is the dependency tree; references never add rows to it.
  const tree = page.getByRole("list", { name: "Thread tree" });
  expect(treeItems(tree)).not.toContain("Status poller");
});

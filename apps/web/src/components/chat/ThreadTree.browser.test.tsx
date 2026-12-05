import {
  EnvironmentId,
  ThreadId,
  type ScopedThreadRef,
  type ThreadTreeLinks,
} from "@t3tools/contracts";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/models";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { render } from "../../../test/render";
import "../../index.css";

const laptop = EnvironmentId.make("env-laptop");
const cluster = EnvironmentId.make("env-cluster");
const offline = EnvironmentId.make("env-offline");

const { links } = vi.hoisted(() => ({
  links: new Map<string, { readonly data: unknown; readonly error: string | null }>(),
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
links.set(linkKey(offline, "far-away"), { data: null, error: "The environment has no session." });

vi.mock(import("../../state/threadTree"), () => ({
  threadTreeLinks: ((target: { environmentId: string; input: { threadId: string } }) =>
    linkKey(target.environmentId, target.input.threadId)) as never,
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

import { ThreadTreeDialog } from "./ThreadTree";

it("shows the open thread inside the tree its launcher started, across environments", async () => {
  const onClose = vi.fn();
  await using screen = await render(
    <ThreadTreeDialog
      current={{ environmentId: cluster, threadId: ThreadId.make("supervisor") }}
      onClose={onClose}
    />,
    { router: `/${cluster}/supervisor` },
  );
  const tree = page.getByRole("list", { name: "Thread tree" });
  await expect.element(tree).toBeVisible();
  const items = () =>
    Array.from(tree.element().querySelectorAll<HTMLElement>("li[data-thread-tree-item]")).map(
      (item) => item.dataset.threadTreeItem,
    );
  // The launcher is the root; the open thread sits under it with its own subagent shown.
  expect(items()).toEqual([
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

  if (import.meta.env.VITE_THREAD_TREE_CAPTURE) {
    await document.fonts.ready;
    await page.getByRole("dialog").screenshot({
      path: `../../../../../.t3/thread-tree-evidence/thread-tree-dialog.png`,
    });
  }

  // Branches open and close from the keyboard; the button reports its state.
  const supervisorBranch = page.getByRole("button", {
    name: "Threads started from Supervisor: linkage PR",
  });
  await expect.element(supervisorBranch).toHaveAttribute("aria-expanded", "true");
  supervisorBranch.element().focus();
  await userEvent.keyboard("{Enter}");
  await expect.element(supervisorBranch).toHaveAttribute("aria-expanded", "false");
  expect(items()).not.toContain("Check the parity run");
  await userEvent.keyboard(" ");
  await expect.element(supervisorBranch).toHaveAttribute("aria-expanded", "true");
  expect(items()).toContain("Check the parity run");

  // A thread elsewhere in the tree opens in place of the dialog.
  await userEvent.click(page.getByRole("button", { name: "Upstream stack test", exact: true }));
  expect(onClose).toHaveBeenCalledOnce();
  await vi.waitFor(() =>
    expect(screen.router?.state.location.pathname).toBe(`/${laptop}/stack-test`),
  );
});

it("says when a branch cannot be read instead of showing it as empty", async () => {
  await using _screen = await render(
    <ThreadTreeDialog
      current={{ environmentId: offline, threadId: ThreadId.make("far-away") }}
      onClose={() => {}}
    />,
    { router: `/${offline}/far-away` },
  );
  await expect
    .element(page.getByText("Threads this one launched cannot be read from its environment."))
    .toBeVisible();
  expect(page.getByText("No threads started from here.").elements()).toHaveLength(0);
});

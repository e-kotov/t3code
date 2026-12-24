import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { expect, it, vi } from "vite-plus/test";

import { render } from "../../../test/render";
import { useThreadRouteTarget } from "../../hooks/useThreadRouteTarget";
import { useProjects, useQuietThreadShells } from "../../state/entities";
import { useEnvironmentIdentities } from "../../state/environments";
import { makeThreadFixture } from "../../test-fixtures";
import type { Project } from "../../types";
import { useUiStateStore } from "../../uiStateStore";
import Sidebar from "../Sidebar";
import { SidebarProvider } from "../ui/sidebar";

vi.mock("../../state/entities", { spy: true });
vi.mock("../../state/environments", { spy: true });
vi.mock("../../hooks/useThreadRouteTarget", { spy: true });
vi.mock("./SidebarChrome", () => ({
  SidebarChromeHeader: () => null,
  SidebarChromeFooter: () => null,
}));

const row = (machine: string, name: string) => {
  const environmentId = EnvironmentId.make(machine);
  const project: Project = {
    id: ProjectId.make(name),
    environmentId,
    title: name,
    workspaceRoot: `/projects/${name}`,
    repositoryIdentity: null,
    defaultModelSelection: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    scripts: [],
  };
  const thread = makeThreadFixture({
    environmentId,
    id: ThreadId.make(`thread-${name}`),
    projectId: project.id,
    title: `Thread ${name}`,
  });
  return { project, thread };
};

it("adds the machine of an opened thread to the filter and keeps the others hidden", async () => {
  using stack = new DisposableStack();
  const ui = useUiStateStore.getState();
  stack.defer(() => useUiStateStore.setState(ui, true));
  stack.defer(() => vi.restoreAllMocks());
  const rows = [row("laptop", "web"), row("server", "api"), row("studio", "docs")];
  const opened = rows[1]!.thread;
  useUiStateStore.setState({
    sidebarProjectScopeKeys: [],
    sidebarExcludedEnvironmentIds: [],
    sidebarEnvironmentScopeId: "laptop",
  });
  vi.mocked(useEnvironmentIdentities).mockReturnValue(
    rows.map(({ project }) => ({
      environmentId: project.environmentId,
      label: project.environmentId,
    })),
  );
  vi.mocked(useProjects).mockReturnValue(rows.map(({ project }) => project));
  vi.mocked(useQuietThreadShells).mockReturnValue(rows.map(({ thread }) => thread));
  vi.mocked(useThreadRouteTarget).mockReturnValue(null);
  const routeReveal = { observedKey: null, pendingKey: null };
  const sidebar = () => (
    <SidebarProvider>
      <Sidebar routeReveal={routeReveal} />
    </SidebarProvider>
  );

  await using screen = await render(sidebar());
  await expect.element(screen.getByText("Thread web").first()).toBeInTheDocument();
  await expect.element(screen.getByText("Thread api")).not.toBeInTheDocument();

  vi.mocked(useThreadRouteTarget).mockReturnValue({
    kind: "server",
    threadRef: scopeThreadRef(opened.environmentId, opened.id),
  });
  await screen.rerender(sidebar());
  await expect.element(screen.getByText("Thread api").first()).toBeInTheDocument();
  await expect.element(screen.getByText("Thread web").first()).toBeInTheDocument();
  await expect.element(screen.getByText("Thread docs")).not.toBeInTheDocument();
  const { sidebarEnvironmentScopeId, sidebarProjectScopeKeys } = useUiStateStore.getState();
  expect(sidebarEnvironmentScopeId).toEqual(["laptop", "server"]);
  // Only the machine filter hid the thread, so no project filter appears.
  expect(sidebarProjectScopeKeys).toEqual([]);
});

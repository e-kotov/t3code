import { RegistryContext } from "@effect/atom-react";
import type { PreparedConnection } from "@t3tools/client-runtime/connection";
import {
  AuthFilesystemReadScope,
  type AuthSessionState,
  EnvironmentId,
  ProjectId,
} from "@t3tools/contracts";
import * as Option from "effect/Option";
import { GlobalWorkerOptions } from "pdfjs-dist";
import workerSource from "pdfjs-dist/build/pdf.worker.min.mjs?raw";
import "../files/pdfDocument";
import { AsyncResult, Atom, AtomRegistry } from "effect/reactivity";
import { expect, it } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import "~/index.css";
import { environmentCatalog } from "../../connection/catalog";
import { assetEnvironment } from "../../state/assets";
import { environmentPresentations } from "../../state/presentation";
import { environmentProjects, projectEnvironment } from "../../state/projects";
import { environmentSession } from "../../state/session";
import { ForkMachinePdfBrowseDialog } from "./ForkMachinePdfBrowseDialog";

const sourceId = EnvironmentId.make("source");
const destinationId = EnvironmentId.make("destination");
const projectId = ProjectId.make("project");
const cwd = "/workspace/destination";
const path = "outputs/draft.pdf";
const fixture = new URL("../../../test/fixtures/file-passwords/locked.pdf", import.meta.url);
const project = {
  id: projectId,
  title: "Destination project",
  environmentId: destinationId,
  workspaceRoot: cwd,
  defaultModelSelection: null,
  scripts: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

// Hydrate real client atoms with one destination project and a local PDF fixture. The
// only available grant is for a server-returned, relative selection on the destination.
function registryFor(options: {
  readonly connected: boolean;
  readonly allowed: boolean;
  readonly truncated?: boolean;
}) {
  const connection = {
    phase: options.connected ? "connected" : "offline",
    error: null,
    traceId: null,
  } as const;
  const session: AuthSessionState = {
    authenticated: true,
    scopes: options.allowed ? [AuthFilesystemReadScope] : [],
    auth: {
      policy: "remote-reachable",
      bootstrapMethods: ["one-time-token"],
      sessionMethods: ["bearer-access-token"],
      sessionCookieName: "t3_session",
    },
  };
  const phaseAtom = environmentPresentations.connectionPhaseAtom(destinationId);
  const connectionAtom = environmentPresentations.connectionAtom(destinationId);
  const sessionAtom = environmentSession.sessionStateAtom(destinationId);
  const preparedAtom = environmentSession.preparedConnectionValueAtom(destinationId);
  const preparedStreamAtom = environmentSession.preparedConnectionAtom(destinationId);
  const prepared = Option.some({
    environmentId: destinationId,
    httpBaseUrl: window.location.origin,
    label: "Destination",
  } as PreparedConnection);
  const searchAtom = projectEnvironment.searchEntries({
    environmentId: destinationId,
    input: { cwd, query: "draft", limit: 80, kind: "file" },
  });
  const assetAtom = assetEnvironment.createUrl({
    environmentId: destinationId,
    input: { resource: { _tag: "draft-workspace-file", cwd, path } },
  });
  const initialValues = [
    Atom.initialValue(
      environmentCatalog.catalogValueAtom,
      { isReady: true, entries: new Map() },
      { skipInitialRun: true },
    ),
    Atom.initialValue(
      environmentProjects.projectsAtom,
      [
        project,
        {
          ...project,
          title: "Source project",
          environmentId: sourceId,
          workspaceRoot: "/workspace/source",
        },
      ],
      { skipInitialRun: true },
    ),
    Atom.initialValue(phaseAtom, connection.phase, { skipInitialRun: true }),
    Atom.initialValue(connectionAtom, connection, { skipInitialRun: true }),
    Atom.initialValue(sessionAtom, AsyncResult.success(session), { skipInitialRun: true }),
    Atom.initialValue(preparedAtom, prepared, { skipInitialRun: true }),
    Atom.initialValue(preparedStreamAtom, AsyncResult.success(prepared), { skipInitialRun: true }),
    Atom.initialValue(
      searchAtom,
      AsyncResult.success({
        entries: [{ path: options.truncated ? "draft.txt" : path, kind: "file" }],
        truncated: options.truncated ?? false,
      }),
      { skipInitialRun: true },
    ),
    Atom.initialValue(
      assetAtom,
      AsyncResult.success({ relativeUrl: fixture.href, expiresAt: 4_102_444_800_000 }),
      { skipInitialRun: true },
    ),
  ];
  const registry = AtomRegistry.make({ initialValues });
  registry.mount(environmentCatalog.catalogValueAtom);
  registry.mount(environmentProjects.projectsAtom);
  registry.mount(phaseAtom);
  registry.mount(connectionAtom);
  registry.mount(sessionAtom);
  registry.mount(preparedStreamAtom);
  registry.mount(preparedAtom);
  registry.mount(searchAtom);
  registry.mount(assetAtom);
  return registry;
}

it("selects a destination project and opens the returned PDF in a dialog", async () => {
  using stack = new DisposableStack();
  // Use PDF.js itself with the untransformed worker, as in the repository PDF viewer tests.
  const oldWorker = GlobalWorkerOptions.workerSrc;
  const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
  GlobalWorkerOptions.workerSrc = workerUrl;
  stack.defer(() => {
    GlobalWorkerOptions.workerSrc = oldWorker;
    URL.revokeObjectURL(workerUrl);
  });
  const registry = stack.adopt(registryFor({ connected: true, allowed: true }), (value) =>
    value.dispose(),
  );
  await using screen = await render(
    <RegistryContext value={registry}>
      <ForkMachinePdfBrowseDialog
        environmentId={destinationId}
        machineLabel="Destination"
        onClose={() => undefined}
      />
    </RegistryContext>,
  );
  const sourceLocation = screen.router?.state.location.pathname;
  await expect.element(page.getByRole("dialog")).toBeVisible();
  await expect.element(page.getByText("Source project")).not.toBeInTheDocument();
  await expect
    .element(page.getByRole("textbox", { name: "Search files…" }))
    .not.toBeInTheDocument();
  await page.getByRole("button", { name: /Destination project/ }).click();
  await page.getByRole("textbox", { name: "Search files…" }).fill("draft");
  await page.getByRole("button", { name: path }).click();
  await expect.element(page.getByRole("dialog").getByText(/outputs\/draft.pdf/)).toBeVisible();
  expect(registry.get(environmentSession.preparedConnectionValueAtom(destinationId))._tag).toBe(
    "Some",
  );
  expect(
    registry.get(
      assetEnvironment.createUrl({
        environmentId: destinationId,
        input: { resource: { _tag: "draft-workspace-file", cwd, path } },
      }),
    )._tag,
  ).toBe("Success");
  await expect
    .element(page.getByText("This file requires a password."), { timeout: 15_000 })
    .toBeVisible();
  expect(screen.router?.state.location.pathname).toBe(sourceLocation);
});

it.each([
  { connected: false, allowed: true, message: "Not connected" },
  { connected: true, allowed: false, message: "This connection cannot read host files." },
])("does not offer project selection while unavailable ($message)", async (options) => {
  using stack = new DisposableStack();
  const registry = stack.adopt(registryFor(options), (value) => value.dispose());
  await using _screen = await render(
    <RegistryContext value={registry}>
      <ForkMachinePdfBrowseDialog
        environmentId={destinationId}
        machineLabel="Destination"
        onClose={() => undefined}
      />
    </RegistryContext>,
  );
  await expect.element(page.getByText(options.message)).toBeVisible();
  await expect
    .element(page.getByRole("button", { name: /Destination project/ }))
    .not.toBeInTheDocument();
});

it("asks to refine a truncated search rather than reporting no PDFs", async () => {
  using stack = new DisposableStack();
  const registry = stack.adopt(
    registryFor({ connected: true, allowed: true, truncated: true }),
    (value) => value.dispose(),
  );
  await using _screen = await render(
    <RegistryContext value={registry}>
      <ForkMachinePdfBrowseDialog
        environmentId={destinationId}
        machineLabel="Destination"
        onClose={() => undefined}
      />
    </RegistryContext>,
  );
  await page.getByRole("button", { name: /Destination project/ }).click();
  await page.getByRole("textbox", { name: "Search files…" }).fill("draft");
  await expect.element(page.getByText("More matches available. Refine your search.")).toBeVisible();
  await expect.element(page.getByText("No matching files.")).not.toBeInTheDocument();
});

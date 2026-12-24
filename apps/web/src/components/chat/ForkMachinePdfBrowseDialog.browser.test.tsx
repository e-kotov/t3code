import { RegistryContext } from "@effect/atom-react";
import {
  BearerConnectionTarget,
  type PreparedConnection,
} from "@t3tools/client-runtime/connection";
import {
  AuthFilesystemReadScope,
  type AuthSessionState,
  EnvironmentId,
  ProjectId,
  ThreadId,
} from "@t3tools/contracts";
import { formatMachineFileReference } from "@t3tools/shared/forkMachineFileReference";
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
import ChatMarkdown from "../ChatMarkdown";
import { ForkMachinePdfBrowseDialog } from "./ForkMachinePdfBrowseDialog";

const sourceId = EnvironmentId.make("source");
const destinationId = EnvironmentId.make("destination");
const projectId = ProjectId.make("project");
const cwd = "/workspace/destination";
const path = "outputs/draft.pdf";
const sourceCwd = "/workspace/source";
const referencePath = "/different/quoted/location/draft.pdf";
const referenceHref = formatMachineFileReference({
  environmentId: destinationId,
  path: referencePath,
})!;
const fixture = new URL("../../../test/fixtures/file-passwords/locked.pdf", import.meta.url);
const sourceFixture = new URL(
  "../../../test/fixtures/file-passwords/standard.docx",
  import.meta.url,
);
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

// Hydrate real client atoms for two projects with competing grants for the same relative name.
// Only the selected destination grant serves the PDF fixture.
function registryFor(options: {
  readonly connected: boolean;
  readonly allowed: boolean;
  readonly truncated?: boolean;
  readonly query?: string;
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
    input: { cwd, query: options.query ?? "draft", limit: 80, kind: "file" },
  });
  const assetAtom = assetEnvironment.createUrl({
    environmentId: destinationId,
    input: { resource: { _tag: "draft-workspace-file", cwd, path } },
  });
  const sourceAssetAtom = assetEnvironment.createUrl({
    environmentId: sourceId,
    input: { resource: { _tag: "draft-workspace-file", cwd: sourceCwd, path } },
  });
  const sourcePreparedAtom = environmentSession.preparedConnectionValueAtom(sourceId);
  const sourcePreparedStreamAtom = environmentSession.preparedConnectionAtom(sourceId);
  const sourceSessionAtom = environmentSession.sessionStateAtom(sourceId);
  const sourcePhaseAtom = environmentPresentations.connectionPhaseAtom(sourceId);
  const sourceConnectionAtom = environmentPresentations.connectionAtom(sourceId);
  const sourcePrepared = Option.some({
    environmentId: sourceId,
    httpBaseUrl: window.location.origin,
    label: "Source",
  } as PreparedConnection);
  const initialValues = [
    Atom.initialValue(
      environmentCatalog.catalogValueAtom,
      {
        isReady: true,
        entries: new Map([
          [
            sourceId,
            {
              target: new BearerConnectionTarget({
                environmentId: sourceId,
                label: "Source",
                connectionId: sourceId,
              }),
              profile: Option.none(),
              enabled: true,
            },
          ],
          [
            destinationId,
            {
              target: new BearerConnectionTarget({
                environmentId: destinationId,
                label: "Destination",
                connectionId: destinationId,
              }),
              profile: Option.none(),
              enabled: true,
            },
          ],
        ]),
      },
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
          workspaceRoot: sourceCwd,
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
    Atom.initialValue(
      sourceAssetAtom,
      AsyncResult.success({ relativeUrl: sourceFixture.href, expiresAt: 4_102_444_800_000 }),
      { skipInitialRun: true },
    ),
    Atom.initialValue(sourcePhaseAtom, "connected", { skipInitialRun: true }),
    Atom.initialValue(
      sourceConnectionAtom,
      { ...connection, phase: "connected" },
      { skipInitialRun: true },
    ),
    Atom.initialValue(
      sourceSessionAtom,
      AsyncResult.success({ ...session, scopes: [AuthFilesystemReadScope] }),
      { skipInitialRun: true },
    ),
    Atom.initialValue(sourcePreparedAtom, sourcePrepared, { skipInitialRun: true }),
    Atom.initialValue(sourcePreparedStreamAtom, AsyncResult.success(sourcePrepared), {
      skipInitialRun: true,
    }),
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
  registry.mount(sourceAssetAtom);
  registry.mount(sourcePhaseAtom);
  registry.mount(sourceConnectionAtom);
  registry.mount(sourceSessionAtom);
  registry.mount(sourcePreparedAtom);
  registry.mount(sourcePreparedStreamAtom);
  return registry;
}

function sourceChat() {
  return (
    <ChatMarkdown
      text={`[Report](${referenceHref})`}
      cwd={sourceCwd}
      threadRef={{ environmentId: sourceId, threadId: ThreadId.make("source-thread") }}
      streamingId="reply"
      previewMarkdownFences
    />
  );
}

it("opens the selected destination PDF from a source-chat reference without changing threads", async () => {
  using stack = new DisposableStack();
  // Use PDF.js itself with the untransformed worker, as in the repository PDF viewer tests.
  const oldWorker = GlobalWorkerOptions.workerSrc;
  const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
  GlobalWorkerOptions.workerSrc = workerUrl;
  stack.defer(() => {
    GlobalWorkerOptions.workerSrc = oldWorker;
    URL.revokeObjectURL(workerUrl);
  });
  const registry = stack.adopt(
    registryFor({ connected: true, allowed: true, query: "draft.pdf" }),
    (value) => value.dispose(),
  );
  await using screen = await render(
    <RegistryContext value={registry}>{sourceChat()}</RegistryContext>,
  );
  const sourceLocation = screen.router?.state.location.pathname;
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  await page.getByRole("button", { name: "File picker" }).click();
  await expect.element(page.getByRole("dialog")).toBeVisible();
  await expect
    .element(page.getByRole("dialog").getByText(referencePath, { exact: true }))
    .toBeVisible();
  await expect.element(page.getByText("Source project")).not.toBeInTheDocument();
  await expect
    .element(page.getByRole("textbox", { name: "Search files…" }))
    .not.toBeInTheDocument();
  await expect
    .element(page.getByRole("button", { name: /Search files… · draft.pdf/ }))
    .not.toBeInTheDocument();
  await page.getByRole("button", { name: /Destination project/ }).click();
  await expect.element(page.getByRole("textbox", { name: "Search files…" })).toHaveValue("");
  await expect.element(page.getByRole("button", { name: path })).not.toBeInTheDocument();
  await page.getByRole("button", { name: /Search files… · draft.pdf/ }).click();
  await expect
    .element(page.getByRole("textbox", { name: "Search files…" }))
    .toHaveValue("draft.pdf");
  await expect.element(page.getByText("This file requires a password.")).not.toBeInTheDocument();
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
  // The competing source grant returns a different local fixture for the same relative name.
  expect(
    registry.get(
      assetEnvironment.createUrl({
        environmentId: sourceId,
        input: { resource: { _tag: "draft-workspace-file", cwd: sourceCwd, path } },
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
        referencePath={referencePath}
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
        referencePath={referencePath}
        onClose={() => undefined}
      />
    </RegistryContext>,
  );
  await page.getByRole("button", { name: /Destination project/ }).click();
  await page.getByRole("textbox", { name: "Search files…" }).fill("draft");
  await expect.element(page.getByText("More matches available. Refine your search.")).toBeVisible();
  await expect.element(page.getByText("No matching files.")).not.toBeInTheDocument();
});

it("a destination without file-read scope still cannot start a search from the chat", async () => {
  using stack = new DisposableStack();
  const registry = stack.adopt(registryFor({ connected: true, allowed: false }), (value) =>
    value.dispose(),
  );
  await using _screen = await render(
    <RegistryContext value={registry}>{sourceChat()}</RegistryContext>,
  );
  await page.getByRole("button", { name: "File picker" }).click();
  await expect.element(page.getByText("This connection cannot read host files.")).toBeVisible();
  await expect
    .element(page.getByRole("button", { name: /Destination project/ }))
    .not.toBeInTheDocument();
  await expect
    .element(page.getByRole("button", { name: /Search files… · draft.pdf/ }))
    .not.toBeInTheDocument();
});

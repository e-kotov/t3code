import { RegistryContext } from "@effect/atom-react";
import {
  AVAILABLE_CONNECTION_STATE,
  BearerConnectionTarget,
  type SupervisorConnectionState,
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
import { expect, it, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import "~/index.css";
import { environmentCatalog } from "../../connection/catalog";
import { assetEnvironment } from "../../state/assets";
import { environmentProjects, projectEnvironment } from "../../state/projects";
import { environmentSession } from "../../state/session";
import ChatMarkdown from "../ChatMarkdown";
import { ForkMachinePdfBrowseDialog } from "./ForkMachinePdfBrowseDialog";

// Substitute stable transport records at the atom-factory boundary. The real catalog readers,
// permission resolver, debounced search, asset URL resolver and Markdown/picker UI still run.
vi.mock(import("@t3tools/client-runtime/state/connections"), async (original) => {
  const actual = await original();
  const { Atom: EffectAtom, AsyncResult: Result } = await import("effect/reactivity");
  const catalogValueAtom = EffectAtom.make<
    Atom.Type<ReturnType<typeof actual.createEnvironmentCatalogAtoms>["catalogValueAtom"]>
  >({
    isReady: true,
    entries: new Map(),
  });
  const stateAtom = EffectAtom.family((_id: EnvironmentId) =>
    EffectAtom.make<AsyncResult.AsyncResult<SupervisorConnectionState, unknown>>(Result.initial()),
  );
  return {
    ...actual,
    createEnvironmentCatalogAtoms: ((
      ...args: Parameters<typeof actual.createEnvironmentCatalogAtoms>
    ) => ({
      ...actual.createEnvironmentCatalogAtoms(...args),
      catalogValueAtom,
      stateAtom,
    })) as typeof actual.createEnvironmentCatalogAtoms,
  };
});

vi.mock(import("@t3tools/client-runtime/state/session"), async (original) => {
  const actual = await original();
  const { Atom: EffectAtom, AsyncResult: Result } = await import("effect/reactivity");
  const option = await import("effect/Option");
  const sessionStateAtom = EffectAtom.family((_id: EnvironmentId) =>
    EffectAtom.make<AsyncResult.AsyncResult<AuthSessionState, unknown>>(Result.initial()),
  );
  const preparedConnectionAtom = EffectAtom.family((_id: EnvironmentId) =>
    EffectAtom.make<AsyncResult.AsyncResult<Option.Option<PreparedConnection>, unknown>>(
      Result.initial(),
    ),
  );
  const preparedConnectionValueAtom = EffectAtom.family((id: EnvironmentId) =>
    EffectAtom.make((get) =>
      Result.getOrElse(get(preparedConnectionAtom(id)), () => option.none<PreparedConnection>()),
    ),
  );
  return {
    ...actual,
    createEnvironmentSessionAtoms: ((
      ...args: Parameters<typeof actual.createEnvironmentSessionAtoms>
    ) => ({
      ...actual.createEnvironmentSessionAtoms(...args),
      sessionStateAtom,
      preparedConnectionAtom,
      preparedConnectionValueAtom,
    })) as typeof actual.createEnvironmentSessionAtoms,
  };
});

vi.mock(import("@t3tools/client-runtime/state/projects"), async (original) => {
  const actual = await original();
  const { Atom: EffectAtom, AsyncResult: Result } = await import("effect/reactivity");
  type ProjectsAtom = ReturnType<typeof actual.createEnvironmentProjectAtoms>["projectsAtom"];
  type Search = ReturnType<typeof actual.createProjectEnvironmentAtoms>["searchEntries"];
  const projectsAtom = EffectAtom.make<Atom.Type<ProjectsAtom>>([]);
  const searchFamily = EffectAtom.family((_key: string) =>
    EffectAtom.make<Atom.Type<ReturnType<Search>>>(Result.initial()),
  );
  const searchEntries = (target: Parameters<Search>[0]) => searchFamily(JSON.stringify(target));
  return {
    ...actual,
    createEnvironmentProjectAtoms: (
      input: Parameters<typeof actual.createEnvironmentProjectAtoms>[0],
    ) => ({
      ...actual.createEnvironmentProjectAtoms(input),
      projectsAtom,
    }),
    createProjectEnvironmentAtoms: ((
      ...args: Parameters<typeof actual.createProjectEnvironmentAtoms>
    ) => ({
      ...actual.createProjectEnvironmentAtoms(...args),
      searchEntries,
    })) as typeof actual.createProjectEnvironmentAtoms,
  };
});

vi.mock(import("@t3tools/client-runtime/state/assets"), async (original) => {
  const actual = await original();
  const { Atom: EffectAtom, AsyncResult: Result } = await import("effect/reactivity");
  type CreateUrl = ReturnType<typeof actual.createAssetEnvironmentAtoms>["createUrl"];
  const assetFamily = EffectAtom.family((_key: string) =>
    EffectAtom.make<Atom.Type<ReturnType<CreateUrl>>>(Result.initial()),
  );
  const createUrl = (target: Parameters<CreateUrl>[0]) => assetFamily(JSON.stringify(target));
  return {
    ...actual,
    createAssetEnvironmentAtoms: ((
      ...args: Parameters<typeof actual.createAssetEnvironmentAtoms>
    ) => ({
      ...actual.createAssetEnvironmentAtoms(...args),
      createUrl,
    })) as typeof actual.createAssetEnvironmentAtoms,
  };
});

const sourceId = EnvironmentId.make("source");
const destinationId = EnvironmentId.make("destination");
const projectId = ProjectId.make("project");
const cwd = "/workspace/destination";
const path = "outputs/draft.pdf";
const alternatePath = "archive/draft.pdf";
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
  const connection: SupervisorConnectionState = {
    ...AVAILABLE_CONNECTION_STATE,
    desired: true,
    network: "online",
    phase: options.connected ? "connected" : "offline",
  };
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
  const connectionAtom = environmentCatalog.stateAtom(destinationId);
  const sessionAtom = environmentSession.sessionStateAtom(destinationId);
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
  const alternateAssetAtom = assetEnvironment.createUrl({
    environmentId: destinationId,
    input: { resource: { _tag: "draft-workspace-file", cwd, path: alternatePath } },
  });
  const sourceAssetAtom = assetEnvironment.createUrl({
    environmentId: sourceId,
    input: { resource: { _tag: "draft-workspace-file", cwd: sourceCwd, path } },
  });
  const sourcePreparedStreamAtom = environmentSession.preparedConnectionAtom(sourceId);
  const sourceSessionAtom = environmentSession.sessionStateAtom(sourceId);
  const sourceConnectionAtom = environmentCatalog.stateAtom(sourceId);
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
    Atom.initialValue(connectionAtom, AsyncResult.success(connection), { skipInitialRun: true }),
    Atom.initialValue(sessionAtom, AsyncResult.success(session), { skipInitialRun: true }),
    Atom.initialValue(preparedStreamAtom, AsyncResult.success(prepared), { skipInitialRun: true }),
    Atom.initialValue(
      searchAtom,
      AsyncResult.success({
        entries: options.truncated
          ? [{ path: "draft.txt", kind: "file" }]
          : [
              { path: alternatePath, kind: "file" },
              { path, kind: "file" },
            ],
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
      alternateAssetAtom,
      AsyncResult.success({ relativeUrl: sourceFixture.href, expiresAt: 4_102_444_800_000 }),
      { skipInitialRun: true },
    ),
    Atom.initialValue(
      sourceAssetAtom,
      AsyncResult.success({ relativeUrl: sourceFixture.href, expiresAt: 4_102_444_800_000 }),
      { skipInitialRun: true },
    ),
    Atom.initialValue(
      sourceConnectionAtom,
      AsyncResult.success({ ...connection, phase: "connected" }),
      { skipInitialRun: true },
    ),
    Atom.initialValue(
      sourceSessionAtom,
      AsyncResult.success({ ...session, scopes: [AuthFilesystemReadScope] }),
      { skipInitialRun: true },
    ),
    Atom.initialValue(sourcePreparedStreamAtom, AsyncResult.success(sourcePrepared), {
      skipInitialRun: true,
    }),
  ];
  const registry = AtomRegistry.make({ initialValues });
  registry.mount(environmentCatalog.catalogValueAtom);
  registry.mount(environmentProjects.projectsAtom);
  registry.mount(connectionAtom);
  registry.mount(sessionAtom);
  registry.mount(preparedStreamAtom);
  registry.mount(searchAtom);
  registry.mount(assetAtom);
  registry.mount(alternateAssetAtom);
  registry.mount(sourceAssetAtom);
  registry.mount(sourceConnectionAtom);
  registry.mount(sourceSessionAtom);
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
  using searches = vi.spyOn(projectEnvironment, "searchEntries");
  using grants = vi.spyOn(assetEnvironment, "createUrl");
  await using screen = await render(
    <RegistryContext value={registry}>{sourceChat()}</RegistryContext>,
    { router: "/source/source-thread" },
  );
  const sourceLocation = screen.router?.state.location.pathname;
  expect(sourceLocation).toBe("/source/source-thread");
  await expect.element(page.getByText("Destination · draft.pdf", { exact: true })).toBeVisible();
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
  expect(searches).not.toHaveBeenCalled();
  expect(grants).not.toHaveBeenCalled();
  await page.getByRole("button", { name: /Search files… · draft.pdf/ }).click();
  await expect
    .element(page.getByRole("textbox", { name: "Search files…" }))
    .toHaveValue("draft.pdf");
  await expect.element(page.getByRole("button", { name: alternatePath })).toBeVisible();
  await expect.element(page.getByRole("button", { name: path })).toBeVisible();
  expect(searches).toHaveBeenCalledWith({
    environmentId: destinationId,
    input: { cwd, query: "draft.pdf", limit: 80, kind: "file" },
  });
  expect(
    searches.mock.calls.every(
      ([target]) =>
        target.environmentId === destinationId &&
        target.input.cwd === cwd &&
        target.input.query === "draft.pdf",
    ),
  ).toBe(true);
  expect(grants).not.toHaveBeenCalled();
  await expect.element(page.getByText("This file requires a password.")).not.toBeInTheDocument();
  await page.getByRole("button", { name: path }).click();
  await expect.element(page.getByRole("dialog").getByText(/outputs\/draft.pdf/)).toBeVisible();
  await expect
    .element(page.getByText("This file requires a password."), { timeout: 15_000 })
    .toBeVisible();
  expect(grants).toHaveBeenCalledWith({
    environmentId: destinationId,
    input: { resource: { _tag: "draft-workspace-file", cwd, path } },
  });
  expect(
    grants.mock.calls.every(
      ([target]) =>
        target.environmentId === destinationId &&
        target.input.resource._tag === "draft-workspace-file" &&
        target.input.resource.cwd === cwd &&
        target.input.resource.path === path,
    ),
  ).toBe(true);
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
  using searches = vi.spyOn(projectEnvironment, "searchEntries");
  using grants = vi.spyOn(assetEnvironment, "createUrl");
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
  expect(searches).not.toHaveBeenCalled();
  expect(grants).not.toHaveBeenCalled();
});

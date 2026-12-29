import { RegistryContext } from "@effect/atom-react";
import {
  AVAILABLE_CONNECTION_STATE,
  BearerConnectionTarget,
  EnvironmentRegistry,
  EnvironmentSupervisor,
  type ConnectionCatalogEntry,
  type PreparedConnection,
  type SupervisorConnectionState,
} from "@t3tools/client-runtime/connection";
import type { RpcSession } from "@t3tools/client-runtime/rpc";
import { AssetUrlMinter } from "@t3tools/client-runtime/state/assets";
import { EMPTY_SHELL_STATE, EnvironmentShells } from "@t3tools/client-runtime/state/shell";
import type { AssetCreateUrlInput } from "@t3tools/contracts/assets";
import { AuthFilesystemReadScope, type AuthSessionState } from "@t3tools/contracts/auth";
import { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts/baseSchemas";
import type { OrchestrationProjectShell } from "@t3tools/contracts/orchestrationProject";
import type { ProjectReadFileInput, ProjectSearchEntriesInput } from "@t3tools/contracts/project";
import { WS_METHODS } from "@t3tools/contracts/rpc";
import { formatMachineFileReference } from "@t3tools/shared/forkMachineFileReference";
import * as Effect from "effect/Effect";
import * as HttpClient from "effect/http/HttpClient";
import * as HttpClientResponse from "effect/http/HttpClientResponse";
import * as Layer from "effect/Layer";
import * as Option from "effect/Option";
import * as Stream from "effect/Stream";
import * as SubscriptionRef from "effect/SubscriptionRef";
import { GlobalWorkerOptions } from "pdfjs-dist";
import workerSource from "pdfjs-dist/build/pdf.worker.min.mjs?raw";
import "../files/pdfDocument";
import * as Atom from "effect/reactivity/Atom";
import * as AtomRegistry from "effect/reactivity/AtomRegistry";
import { expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import "~/index.css";
import { connectionAtomRuntime } from "../../connection/runtime";
import { environmentSession } from "../../state/session";
import ChatMarkdown from "../ChatMarkdown";
import { ForkMachineFileBrowseDialog } from "./ForkMachinePdfBrowseDialog";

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
const searchableFixture = new URL(
  "../../../test/fixtures/file-passwords/unlocked-machine-search.pdf",
  import.meta.url,
);
const imageFixture = new URL("../mcp/logos/chatgpt.png", import.meta.url);
const sourceFixture = new URL(
  "../../../test/fixtures/file-passwords/standard.docx",
  import.meta.url,
);
const project: OrchestrationProjectShell = {
  id: projectId,
  title: "Destination project",
  workspaceRoot: cwd,
  repositoryIdentity: null,
  defaultModelSelection: null,
  scripts: [],
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function registryFor(options: {
  readonly connected: boolean;
  readonly allowed: boolean;
  readonly truncated?: boolean;
  readonly query?: string;
  readonly searchable?: boolean;
  readonly selectedFile?: string;
  readonly fileMissing?: boolean;
  readonly assetUrl?: string;
  readonly contents?: string;
  readonly searchGate?: Promise<void>;
  readonly readGate?: Promise<void>;
}) {
  const searches: Array<{ environmentId: EnvironmentId; input: ProjectSearchEntriesInput }> = [];
  const reads: Array<{ environmentId: EnvironmentId; input: ProjectReadFileInput }> = [];
  const grants: Array<{ environmentId: EnvironmentId; input: AssetCreateUrlInput }> = [];
  const registryLayer = Layer.effect(
    EnvironmentRegistry.EnvironmentRegistry,
    Effect.gen(function* () {
      const supervisors = new Map<
        EnvironmentId,
        EnvironmentSupervisor.EnvironmentSupervisor["Service"]
      >();
      const entries = new Map<EnvironmentId, ConnectionCatalogEntry>();
      for (const [environmentId, label] of [
        [sourceId, "Source"],
        [destinationId, "Destination"],
      ] as const) {
        const target = new BearerConnectionTarget({
          environmentId,
          label,
          connectionId: environmentId,
        });
        entries.set(environmentId, { target, profile: Option.none(), enabled: true });
        const connected = environmentId === sourceId || options.connected;
        const connection: SupervisorConnectionState = {
          ...AVAILABLE_CONNECTION_STATE,
          desired: true,
          network: "online",
          phase: connected ? "connected" : "offline",
          generation: 1,
        };
        const prepared: PreparedConnection = {
          environmentId,
          label,
          httpBaseUrl: window.location.origin,
          socketUrl: window.location.origin.replace(/^http/, "ws") + "/ws",
          httpAuthorization: { _tag: "Bearer", token: environmentId },
          target,
        };
        const session = {
          client: {
            [WS_METHODS.projectsSearchEntries]: (input: ProjectSearchEntriesInput) =>
              Effect.gen(function* () {
                searches.push({ environmentId, input });
                if (options.searchGate) yield* Effect.promise(() => options.searchGate!);
                if (environmentId === destinationId && !options.allowed)
                  throw new Error("Destination fixture denies file reads");
                if (
                  environmentId !== destinationId ||
                  input.cwd !== cwd ||
                  input.query !== (options.query ?? "draft") ||
                  input.limit !== 80 ||
                  input.kind !== "file"
                ) {
                  return { entries: [], truncated: false };
                }
                return {
                  entries: options.truncated
                    ? [{ path: "draft.txt", kind: "file" as const }]
                    : [
                        { path: alternatePath, kind: "file" as const },
                        { path: options.selectedFile ?? path, kind: "file" as const },
                        { path: "/etc/private.txt", kind: "file" as const },
                        { path: "folder.csv", kind: "directory" as const },
                      ],
                  truncated: options.truncated ?? false,
                };
              }),
            [WS_METHODS.projectsReadFile]: (input: ProjectReadFileInput) =>
              Effect.gen(function* () {
                reads.push({ environmentId, input });
                const allowedAtRequest = options.allowed;
                if (options.readGate) yield* Effect.promise(() => options.readGate!);
                if (
                  environmentId !== destinationId ||
                  !allowedAtRequest ||
                  input.cwd !== cwd ||
                  input.relativePath !== options.selectedFile ||
                  options.fileMissing
                )
                  throw new Error("Selected fixture file is unavailable");
                const contents = options.contents ?? "Destination-only text\n";
                return {
                  relativePath: input.relativePath,
                  contents,
                  byteLength: new TextEncoder().encode(contents).length,
                  truncated: false,
                };
              }),
            [WS_METHODS.assetsCreateUrl]: (input: AssetCreateUrlInput) =>
              Effect.sync(() => {
                grants.push({ environmentId, input });
                if (environmentId === destinationId && !options.allowed)
                  throw new Error("Destination fixture denies file reads");
                const resource = input.resource;
                if (resource._tag !== "draft-workspace-file")
                  throw new Error("Unexpected fixture resource");
                const selected =
                  environmentId === destinationId &&
                  resource.cwd === cwd &&
                  resource.path === (options.selectedFile ?? path);
                const other =
                  (environmentId === sourceId &&
                    resource.cwd === sourceCwd &&
                    resource.path === path) ||
                  (environmentId === destinationId &&
                    resource.cwd === cwd &&
                    resource.path === alternatePath);
                if (!selected && !other) throw new Error("Unexpected fixture file");
                return {
                  relativeUrl: selected
                    ? (options.assetUrl ??
                      (options.selectedFile?.endsWith(".png")
                        ? imageFixture
                        : options.searchable
                          ? searchableFixture
                          : fixture
                      ).href)
                    : sourceFixture.href,
                  expiresAt: 4_102_444_800_000,
                };
              }),
          },
          initialConfig: Effect.never,
          subscribeServerConfig: () => Stream.never,
          ready: Effect.void,
          probe: Effect.void,
          inboundFrames: Effect.succeed(0),
          awaitingReply: Effect.succeed(false),
          closed: Effect.never,
        } as unknown as RpcSession;
        supervisors.set(
          environmentId,
          EnvironmentSupervisor.EnvironmentSupervisor.of({
            target,
            state: yield* SubscriptionRef.make(connection),
            session: yield* SubscriptionRef.make(
              connected ? Option.some(session) : Option.none<RpcSession>(),
            ),
            prepared: yield* SubscriptionRef.make(
              connected ? Option.some(prepared) : Option.none<PreparedConnection>(),
            ),
            connect: Effect.void,
            disconnect: Effect.void,
            retryNow: Effect.void,
          }),
        );
      }
      const run: EnvironmentRegistry.EnvironmentRegistry["Service"]["run"] = (id, effect) => {
        const supervisor = supervisors.get(id);
        return supervisor
          ? Effect.provideService(effect, EnvironmentSupervisor.EnvironmentSupervisor, supervisor)
          : Effect.fail(
              new EnvironmentRegistry.EnvironmentNotRegisteredError({ environmentId: id }),
            );
      };
      const followStream: EnvironmentRegistry.EnvironmentRegistry["Service"]["followStream"] = (
        id,
        stream,
      ) => {
        const supervisor = supervisors.get(id);
        return supervisor
          ? Stream.provideService(stream, EnvironmentSupervisor.EnvironmentSupervisor, supervisor)
          : Stream.empty;
      };
      return EnvironmentRegistry.EnvironmentRegistry.of({
        entries:
          yield* SubscriptionRef.make<ReadonlyMap<EnvironmentId, ConnectionCatalogEntry>>(entries),
        networkStatus: yield* SubscriptionRef.make("online" as const),
        run,
        followStream,
        stateChanges: (id: EnvironmentId) => {
          const supervisor = supervisors.get(id);
          return supervisor ? SubscriptionRef.changes(supervisor.state) : Stream.empty;
        },
      } as unknown as EnvironmentRegistry.EnvironmentRegistry["Service"]);
    }),
  );
  const shellService = EnvironmentShells.EnvironmentShells.of({
    changes: (id) =>
      Stream.concat(
        Stream.succeed({
          ...EMPTY_SHELL_STATE,
          status: "live" as const,
          generation: 1,
          snapshot: Option.some({
            schemaVersion: 1,
            snapshotSequence: 1,
            projects:
              id === destinationId
                ? [project]
                : id === sourceId
                  ? [{ ...project, title: "Source project", workspaceRoot: sourceCwd }]
                  : [],
            threads: [],
            archivedThreads: [],
          }),
        }),
        Stream.never,
      ),
  });
  const authClient = HttpClient.make((request, url) => {
    const token = request.headers["authorization"];
    if (
      url.pathname !== "/api/auth/session" ||
      (token !== `Bearer ${sourceId}` && token !== `Bearer ${destinationId}`)
    ) {
      return Effect.succeed(
        HttpClientResponse.fromWeb(request, new Response(null, { status: 404 })),
      );
    }
    const session: AuthSessionState = {
      authenticated: true,
      scopes: token === `Bearer ${sourceId}` || options.allowed ? [AuthFilesystemReadScope] : [],
      auth: {
        policy: "remote-reachable",
        bootstrapMethods: ["one-time-token"],
        sessionMethods: ["bearer-access-token"],
        sessionCookieName: "t3_session",
      },
    };
    return Effect.succeed(HttpClientResponse.fromWeb(request, Response.json(session)));
  });
  const layer = Layer.mergeAll(
    registryLayer,
    Layer.succeed(EnvironmentShells.EnvironmentShells, shellService),
    Layer.succeed(HttpClient.HttpClient, authClient),
    AssetUrlMinter.layer,
  );
  // This registry builds only synthetic local transports, not the app's discovery layer.
  // The fake layer implements the services exercised by this UI, not the entire desktop app.
  const registry = AtomRegistry.make({
    initialValues: [
      Atom.initialValue(
        connectionAtomRuntime.layer,
        layer as unknown as Atom.Type<typeof connectionAtomRuntime.layer>,
        { skipInitialRun: true },
      ),
    ],
  });
  registry.mount(connectionAtomRuntime);
  expect(registry.get(connectionAtomRuntime.layer)).toBe(layer);
  return { registry, searches, grants, reads };
}

function sourceChat(href = referenceHref) {
  return (
    <ChatMarkdown
      text={`[Report](${href})`}
      cwd={sourceCwd}
      threadRef={{ environmentId: sourceId, threadId: ThreadId.make("source-thread") }}
      streamingId="reply"
      previewMarkdownFences
    />
  );
}

it.each([false, true])(
  "opens the selected destination PDF from a source-chat reference without changing threads (searchable: %s)",
  async (searchable) => {
    using stack = new DisposableStack();
    // Use PDF.js itself with the untransformed worker, as in the repository PDF viewer tests.
    const oldWorker = GlobalWorkerOptions.workerSrc;
    const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: "text/javascript" }));
    GlobalWorkerOptions.workerSrc = workerUrl;
    stack.defer(() => {
      GlobalWorkerOptions.workerSrc = oldWorker;
      URL.revokeObjectURL(workerUrl);
    });
    const { registry, searches, grants } = registryFor({
      connected: true,
      allowed: true,
      query: "draft.pdf",
      searchable,
    });
    stack.defer(() => registry.dispose());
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
    expect(searches).toEqual([]);
    expect(grants).toEqual([]);
    await page.getByRole("button", { name: /Search files… · draft.pdf/ }).click();
    await expect
      .element(page.getByRole("textbox", { name: "Search files…" }))
      .toHaveValue("draft.pdf");
    await expect.element(page.getByRole("button", { name: alternatePath })).toBeVisible();
    await expect.element(page.getByRole("button", { name: path })).toBeVisible();
    expect(searches).toContainEqual({
      environmentId: destinationId,
      input: { cwd, query: "draft.pdf", limit: 80, kind: "file" },
    });
    expect(
      searches.every(
        (target) =>
          target.environmentId === destinationId &&
          target.input.cwd === cwd &&
          target.input.query === "draft.pdf" &&
          target.input.limit === 80 &&
          target.input.kind === "file",
      ),
    ).toBe(true);
    expect(grants).toEqual([]);
    await expect.element(page.getByText("This file requires a password.")).not.toBeInTheDocument();
    await page.getByRole("button", { name: path }).click();
    await expect.element(page.getByRole("dialog").getByText(/outputs\/draft.pdf/)).toBeVisible();
    if (searchable) {
      await expect.element(page.getByText("1 / 2 pages"), { timeout: 15_000 }).toBeVisible();
      (page.getByRole("button", { name: "Back", exact: true }).element() as HTMLElement).focus();
      await userEvent.keyboard("{ControlOrMeta>}f{/ControlOrMeta}");
      const find = page.getByRole("searchbox", { name: "Find in PDF" });
      await expect.element(find).toHaveFocus();
      await find.fill("Destination-only budget");
      await expect.element(page.getByText("2 / 2 pages")).toBeVisible();
      await userEvent.keyboard("{Escape}");
      await expect.element(find).not.toBeInTheDocument();
      await expect.element(page.getByRole("dialog")).toBeVisible();
    } else {
      await expect
        .element(page.getByText("This file requires a password."), { timeout: 15_000 })
        .toBeVisible();
    }
    expect(grants).toContainEqual({
      environmentId: destinationId,
      input: { resource: { _tag: "draft-workspace-file", cwd, path } },
    });
    expect(
      grants.every(
        (target) =>
          target.environmentId === destinationId &&
          target.input.resource._tag === "draft-workspace-file" &&
          target.input.resource.cwd === cwd &&
          target.input.resource.path === path,
      ),
    ).toBe(true);
    expect(screen.router?.state.location.pathname).toBe(sourceLocation);
  },
);

it.each([
  { connected: false, allowed: true, message: "Not connected" },
  { connected: true, allowed: false, message: "This connection cannot read host files." },
])("does not offer project selection while unavailable ($message)", async (options) => {
  using stack = new DisposableStack();
  const { registry } = registryFor(options);
  stack.defer(() => registry.dispose());
  await using _screen = await render(
    <RegistryContext value={registry}>
      <ForkMachineFileBrowseDialog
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

it("asks to refine a truncated search rather than reporting no files", async () => {
  using stack = new DisposableStack();
  const { registry } = registryFor({ connected: true, allowed: true, truncated: true });
  stack.defer(() => registry.dispose());
  await using _screen = await render(
    <RegistryContext value={registry}>
      <ForkMachineFileBrowseDialog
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
  const { registry, searches, grants } = registryFor({ connected: true, allowed: false });
  stack.defer(() => registry.dispose());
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
  expect(searches).toEqual([]);
  expect(grants).toEqual([]);
});

it.each([false, true])(
  "opens only the explicitly selected destination source file (missing: %s)",
  async (fileMissing) => {
    const relativePath = "outputs/analysis.txt";
    const href = formatMachineFileReference({
      environmentId: destinationId,
      path: "/not/the/project/analysis.txt",
    })!;
    using stack = new DisposableStack();
    const { registry, searches, grants, reads } = registryFor({
      connected: true,
      allowed: true,
      query: "analysis.txt",
      selectedFile: relativePath,
      fileMissing,
    });
    stack.defer(() => registry.dispose());
    await using screen = await render(
      <RegistryContext value={registry}>{sourceChat(href)}</RegistryContext>,
      { router: "/source/source-thread" },
    );
    await expect
      .element(page.getByText("Destination · analysis.txt", { exact: true }))
      .toBeVisible();
    await page.getByRole("button", { name: "File picker" }).hover();
    expect(searches).toEqual([]);
    expect(reads).toEqual([]);
    expect(grants).toEqual([]);
    await page.getByRole("button", { name: "File picker" }).click();
    await page.getByRole("button", { name: /Destination project/ }).click();
    expect(searches).toEqual([]);
    await page.getByRole("button", { name: /Search files… · analysis.txt/ }).click();
    await expect.element(page.getByRole("button", { name: relativePath })).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "/etc/private.txt" }))
      .not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "folder.csv" })).not.toBeInTheDocument();
    expect(reads).toEqual([]);
    expect(grants).toEqual([]);
    await page.getByRole("button", { name: relativePath }).click();
    if (fileMissing) {
      await expect.element(page.getByRole("alert")).toBeVisible();
    } else {
      await vi.waitFor(
        () =>
          expect(
            document.querySelector("[role=dialog] diffs-container")?.shadowRoot?.textContent,
          ).toContain("Destination-only text"),
        { timeout: 15_000 },
      );
    }
    expect(reads).toContainEqual({ environmentId: destinationId, input: { cwd, relativePath } });
    expect(
      reads.every(
        (read) =>
          read.environmentId === destinationId &&
          read.input.cwd === cwd &&
          read.input.relativePath === relativePath,
      ),
    ).toBe(true);
    expect(
      searches.every(
        (search) =>
          search.environmentId === destinationId &&
          search.input.cwd === cwd &&
          search.input.limit === 80 &&
          search.input.query === "analysis.txt",
      ),
    ).toBe(true);
    expect(grants).toEqual([]);
    expect(screen.router?.state.location.pathname).toBe("/source/source-thread");
  },
);

it("opens a selected destination image without granting any other file and closes it on revocation", async () => {
  const relativePath = "outputs/plot.png";
  const href = formatMachineFileReference({
    environmentId: destinationId,
    path: "/quoted/elsewhere/plot.png",
  })!;
  const options = { connected: true, allowed: true, query: "plot.png", selectedFile: relativePath };
  using stack = new DisposableStack();
  const { registry, searches, grants, reads } = registryFor(options);
  stack.defer(() => registry.dispose());
  await using screen = await render(
    <RegistryContext value={registry}>{sourceChat(href)}</RegistryContext>,
    { router: "/source/source-thread" },
  );
  await page.getByRole("button", { name: "File picker" }).click();
  await page.getByRole("button", { name: /Destination project/ }).click();
  expect(searches).toEqual([]);
  await page.getByRole("button", { name: /Search files… · plot.png/ }).click();
  await expect.element(page.getByRole("button", { name: relativePath })).toBeVisible();
  expect(grants).toEqual([]);
  expect(reads).toEqual([]);
  await page.getByRole("button", { name: relativePath }).click();
  const image = page.getByRole("img", { name: "plot.png" });
  await expect.element(image).toBeVisible();
  await vi.waitFor(() =>
    expect((image.element() as HTMLImageElement).naturalWidth).toBeGreaterThan(0),
  );
  await expect.element(image).toHaveAttribute("draggable", "false");
  expect(grants).toContainEqual({
    environmentId: destinationId,
    input: { resource: { _tag: "draft-workspace-file", cwd, path: relativePath } },
  });
  expect(
    grants.every(
      (grant) =>
        grant.environmentId === destinationId &&
        grant.input.resource._tag === "draft-workspace-file" &&
        grant.input.resource.cwd === cwd &&
        grant.input.resource.path === relativePath,
    ),
  ).toBe(true);
  expect(reads).toEqual([]);
  await expect.element(page.getByRole("button", { name: "Add to chat" })).not.toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Save file" })).not.toBeInTheDocument();
  options.allowed = false;
  registry.refresh(environmentSession.sessionStateAtom(destinationId));
  await expect.element(page.getByText("This connection cannot read host files.")).toBeVisible();
  await expect.element(image).not.toBeInTheDocument();
  expect(screen.router?.state.location.pathname).toBe("/source/source-thread");
});

it("removes previously returned results when destination file access is revoked before selection", async () => {
  const options = { connected: true, allowed: true, query: "draft.pdf" };
  using stack = new DisposableStack();
  const { registry, grants, reads } = registryFor(options);
  stack.defer(() => registry.dispose());
  await using _screen = await render(
    <RegistryContext value={registry}>{sourceChat()}</RegistryContext>,
  );
  await page.getByRole("button", { name: "File picker" }).click();
  await page.getByRole("button", { name: /Destination project/ }).click();
  await page.getByRole("button", { name: /Search files… · draft.pdf/ }).click();
  const file = page.getByRole("button", { name: path });
  await expect.element(file).toBeVisible();
  options.allowed = false;
  registry.refresh(environmentSession.sessionStateAtom(destinationId));
  await expect.element(page.getByText("This connection cannot read host files.")).toBeVisible();
  await expect.element(file).not.toBeInTheDocument();
  expect(grants).toEqual([]);
  expect(reads).toEqual([]);
});

it("does not carry a browse gesture across streaming changes to the machine reference", async () => {
  const nextHref = formatMachineFileReference({
    environmentId: sourceId,
    path: "/source/next.pdf",
  })!;
  using stack = new DisposableStack();
  const { registry, searches, grants, reads } = registryFor({ connected: true, allowed: true });
  stack.defer(() => registry.dispose());
  await using screen = await render(
    <RegistryContext value={registry}>{sourceChat()}</RegistryContext>,
  );
  await page.getByRole("button", { name: "File picker" }).click();
  await expect.element(page.getByRole("button", { name: /Destination project/ })).toBeVisible();
  await screen.rerender(<RegistryContext value={registry}>{sourceChat(nextHref)}</RegistryContext>);
  await expect.element(page.getByText("Source · next.pdf", { exact: true })).toBeVisible();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  await screen.rerender(<RegistryContext value={registry}>{sourceChat()}</RegistryContext>);
  await expect.element(page.getByText("Destination · draft.pdf", { exact: true })).toBeVisible();
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  expect(searches).toEqual([]);
  expect(grants).toEqual([]);
  expect(reads).toEqual([]);
});

function silentAudioBlob() {
  const bytes = new Uint8Array(44 + 8000 * 8);
  const view = new DataView(bytes.buffer);
  bytes.set(new TextEncoder().encode("RIFF"), 0);
  view.setUint32(4, bytes.length - 8, true);
  bytes.set(new TextEncoder().encode("WAVEfmt "), 8);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true);
  view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true);
  view.setUint16(34, 8, true);
  bytes.set(new TextEncoder().encode("data"), 36);
  view.setUint32(40, bytes.length - 44, true);
  bytes.fill(128, 44);
  return new Blob([bytes], { type: "audio/wav" });
}

// Eight silent black frames, generated solely for this regression.
const BLACK_VIDEO_BASE64 =
  "GkXfo59ChoEBQveBAULygQRC84EIQoKEd2VibUKHgQJChYECGFOAZwH/////////EU2bdKtNu4tTq4QVSalmU6yBoU27i1OrhBZUrmtTrIHLTbuMU6uEElTDZ1OsggEY7AEAAAAAAABoAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAVSalmpSrXsYMPQkBNgIxMYXZmNjEuNy4xMDNXQYxMYXZmNjEuNy4xMDMWVK5ryK4BAAAAAAAAP9eBAXPFiKs0I/6VDhXRnIEAIrWcg3VuZIiBAIaFVl9WUDmDgQEj44OEO5rKAOCQsIEQuoEQmoECVbCEVbmBARJUw2fbc3OfY8CAZ8iZRaOHRU5DT0RFUkSHjExhdmY2MS43LjEwM3NztmPAi2PFiKs0I/6VDhXRZ8ilRaOHRU5DT0RFUkSHmExhdmM2MS4xOS4xMDEgbGlidnB4LXZwOR9DtnW754EAo6GBAACAgkmDQgAA8AD2ADgkHBhCAAAwYAAAEL///YsqAACjk4ED6ACGAECSnABJQAADYAAAQkAfQ7Z1rueCB9Cjk4EAAACGAECSnABKwAADYAAAQkCjk4ED6ACGAECSnABJwAADYAAAQkAfQ7Z1rueCD6Cjk4EAAACGAECSnABIoAADYAAAQkCjk4ED6ACGAECSnABHgAADYAAAQkAfQ7Z1rueCF3Cjk4EAAACGAECSnABG4AADYAAAQkCjk4ED6ACGAECSnABGQAADYAAAQkA=";

it.each(["audio", "video"] as const)(
  "allows only local preview playback and stops it on permission revocation (%s)",
  async (kind) => {
    const filename = kind === "audio" ? "sample.wav" : "sample.webm";
    const relativePath = `outputs/${filename}`;
    const href = formatMachineFileReference({
      environmentId: destinationId,
      path: `/quoted/${filename}`,
    })!;
    using stack = new DisposableStack();
    const blob =
      kind === "audio"
        ? silentAudioBlob()
        : new Blob([Uint8Array.from(atob(BLACK_VIDEO_BASE64), (char) => char.charCodeAt(0))], {
            type: "video/webm",
          });
    const assetUrl = URL.createObjectURL(blob);
    stack.defer(() => URL.revokeObjectURL(assetUrl));
    const options = {
      connected: true,
      allowed: true,
      query: filename,
      selectedFile: relativePath,
      assetUrl,
    };
    const { registry, grants, reads } = registryFor(options);
    stack.defer(() => registry.dispose());
    await using _screen = await render(
      <RegistryContext value={registry}>{sourceChat(href)}</RegistryContext>,
    );
    await page.getByRole("button", { name: "File picker" }).click();
    await page.getByRole("button", { name: /Destination project/ }).click();
    await page.getByRole("button", { name: `Search files… · ${filename}` }).click();
    await page.getByRole("button", { name: relativePath }).click();
    const play = page.getByRole("button", { name: "Play", exact: true });
    await expect.element(play).toBeVisible();
    const media = document.querySelector<HTMLMediaElement>(`[role=dialog] ${kind}`)!;
    expect(media.controls).toBe(false);
    expect(media.getAttribute("controlslist")).toContain("nodownload");
    expect(media.getAttribute("controlslist")).toContain("noremoteplayback");
    expect(media.disableRemotePlayback).toBe(true);
    if (media instanceof HTMLVideoElement) expect(media.disablePictureInPicture).toBe(true);
    expect(media.draggable).toBe(false);
    await expect.element(page.getByRole("button", { name: "Add to chat" })).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Save file" })).not.toBeInTheDocument();
    await play.click();
    await expect.element(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    expect(media.paused).toBe(false);
    expect(grants).toContainEqual({
      environmentId: destinationId,
      input: { resource: { _tag: "draft-workspace-file", cwd, path: relativePath } },
    });
    expect(reads).toEqual([]);
    options.allowed = false;
    registry.refresh(environmentSession.sessionStateAtom(destinationId));
    await expect.element(page.getByText("This connection cannot read host files.")).toBeVisible();
    await vi.waitFor(() => {
      expect(media.isConnected).toBe(false);
      expect(media.paused).toBe(true);
      expect(media.hasAttribute("src")).toBe(false);
    });
  },
);

it("displays selected HTML literally without creating active content or granting an asset", async () => {
  const relativePath = "outputs/report.html";
  const href = formatMachineFileReference({
    environmentId: destinationId,
    path: "/quoted/report.html",
  })!;
  const probe = new URL("/machine-picker-must-not-fetch.png", window.location.origin).href;
  const contents = `<script>document.body.dataset.machinePickerScript='run'</script><iframe src="${probe}"></iframe><img src="${probe}">`;
  using stack = new DisposableStack();
  const { registry, grants, reads } = registryFor({
    connected: true,
    allowed: true,
    query: "report.html",
    selectedFile: relativePath,
    contents,
  });
  stack.defer(() => registry.dispose());
  await using _screen = await render(
    <RegistryContext value={registry}>{sourceChat(href)}</RegistryContext>,
  );
  await page.getByRole("button", { name: "File picker" }).click();
  await page.getByRole("button", { name: /Destination project/ }).click();
  await page.getByRole("button", { name: /Search files… · report.html/ }).click();
  await page.getByRole("button", { name: relativePath }).click();
  await vi.waitFor(
    () =>
      expect(
        document.querySelector("[role=dialog] diffs-container")?.shadowRoot?.textContent,
      ).toContain("machinePickerScript"),
    { timeout: 15_000 },
  );
  const dialog = page.getByRole("dialog").element();
  expect(dialog.querySelector("iframe, img, script")).toBeNull();
  expect(
    dialog.querySelector("diffs-container")?.shadowRoot?.querySelector("iframe, img, script"),
  ).toBeNull();
  expect(document.body.dataset.machinePickerScript).toBeUndefined();
  expect(performance.getEntriesByName(probe)).toEqual([]);
  expect(grants).toEqual([]);
  expect(reads).toContainEqual({ environmentId: destinationId, input: { cwd, relativePath } });
});

it("ignores a delayed search result after closing the picker", async () => {
  using stack = new DisposableStack();
  const gate = Promise.withResolvers<void>();
  stack.defer(() => gate.resolve());
  const { registry, searches, grants, reads } = registryFor({
    connected: true,
    allowed: true,
    query: "draft.pdf",
    searchGate: gate.promise,
  });
  stack.defer(() => registry.dispose());
  await using _screen = await render(
    <RegistryContext value={registry}>{sourceChat()}</RegistryContext>,
  );
  await page.getByRole("button", { name: "File picker" }).click();
  await page.getByRole("button", { name: /Destination project/ }).click();
  await page.getByRole("button", { name: /Search files… · draft.pdf/ }).click();
  await vi.waitFor(() => expect(searches.length).toBeGreaterThan(0));
  await userEvent.keyboard("{Escape}");
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  gate.resolve();
  await gate.promise;
  await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  expect(grants).toEqual([]);
  expect(reads).toEqual([]);
});

it("does not render a pending read when its scope is revoked", async () => {
  const relativePath = "outputs/analysis.txt";
  const href = formatMachineFileReference({
    environmentId: destinationId,
    path: "/quoted/analysis.txt",
  })!;
  using stack = new DisposableStack();
  const gate = Promise.withResolvers<void>();
  stack.defer(() => gate.resolve());
  const options = {
    connected: true,
    allowed: true,
    query: "analysis.txt",
    selectedFile: relativePath,
    readGate: gate.promise,
  };
  const { registry, reads, grants } = registryFor(options);
  stack.defer(() => registry.dispose());
  await using _screen = await render(
    <RegistryContext value={registry}>{sourceChat(href)}</RegistryContext>,
  );
  await page.getByRole("button", { name: "File picker" }).click();
  await page.getByRole("button", { name: /Destination project/ }).click();
  await page.getByRole("button", { name: /Search files… · analysis.txt/ }).click();
  await page.getByRole("button", { name: relativePath }).click();
  await vi.waitFor(() => expect(reads.length).toBeGreaterThan(0));
  options.allowed = false;
  registry.refresh(environmentSession.sessionStateAtom(destinationId));
  await expect.element(page.getByText("This connection cannot read host files.")).toBeVisible();
  gate.resolve();
  await gate.promise;
  await expect.element(page.getByText("This connection cannot read host files.")).toBeVisible();
  expect(document.querySelector("[role=dialog] diffs-container")).toBeNull();
  expect(grants).toEqual([]);
});

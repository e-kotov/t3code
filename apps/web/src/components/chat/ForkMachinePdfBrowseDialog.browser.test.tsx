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
import type { ProjectSearchEntriesInput } from "@t3tools/contracts/project";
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
import { expect, it } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "../../../test/render";
import "~/index.css";
import { connectionAtomRuntime } from "../../connection/runtime";
import ChatMarkdown from "../ChatMarkdown";
import { ForkMachinePdfBrowseDialog } from "./ForkMachinePdfBrowseDialog";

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
}) {
  const searches: Array<{ environmentId: EnvironmentId; input: ProjectSearchEntriesInput }> = [];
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
              Effect.sync(() => {
                searches.push({ environmentId, input });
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
                        { path, kind: "file" as const },
                      ],
                  truncated: options.truncated ?? false,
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
                  environmentId === destinationId && resource.cwd === cwd && resource.path === path;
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
                    ? (options.searchable ? searchableFixture : fixture).href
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
  return { registry, searches, grants };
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
  const { registry } = registryFor({ connected: true, allowed: true, truncated: true });
  stack.defer(() => registry.dispose());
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

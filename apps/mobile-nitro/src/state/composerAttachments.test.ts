import { AuthOrchestrationOperateScope, EnvironmentId } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import { Atom, AtomRegistry } from "effect/reactivity";
import { expect, it, vi } from "vite-plus/test";

const { registry, phaseAtom, configAtom, runAttachmentUploadCycle, importAttachmentFiles, cache } =
  vi.hoisted(() => ({
    registry: { current: undefined as unknown },
    phaseAtom: { current: undefined as unknown },
    configAtom: { current: undefined as unknown },
    runAttachmentUploadCycle: vi.fn(),
    importAttachmentFiles: vi.fn(),
    cache: new Map<string, string>(),
  }));

vi.mock("app-t3uikit", () => ({
  T3UIKit: class {
    importAttachmentFiles = importAttachmentFiles;
  },
}));
vi.mock("./preferences.ts", () => ({
  readPreferences: () => ({ resizeImageAttachments: true }),
}));
vi.mock("../platform/native.ts", () => ({
  randomUUID: () => "id",
  t3Platform: () => ({
    readCacheFile: async (path: string) => cache.get(path),
    writeCacheFile: async (path: string, value: string) => {
      cache.set(path, value);
    },
    cacheFilesSize: async () => 10,
  }),
}));
vi.mock("../ui/uikit.ts", () => ({ showAlert: async () => {} }));
vi.mock("../i18n/messages.ts", () => ({ m: String }));
vi.mock("../connection/runtime.ts", () => ({ connectionAtomRuntime: {} }));
vi.mock("./assets.ts", () => ({ assetEnvironment: {} }));
vi.mock("./registry.ts", () => ({
  get appAtomRegistry() {
    return registry.current;
  },
}));
vi.mock("./environments.ts", () => ({
  environmentPresentations: { connectionPhaseAtom: () => phaseAtom.current },
}));
vi.mock("./server.ts", () => ({
  environmentSession: {
    sessionStateAtom: () => Atom.make({ scopes: [AuthOrchestrationOperateScope] }),
    preparedConnectionValueAtom: () => Atom.make(Option.some({ httpBaseUrl: "http://host" })),
  },
  readEnvironmentScope: () => true,
  serverEnvironment: { configValueAtom: () => configAtom.current },
  sessionHasScope: () => true,
}));
vi.mock("@t3tools/client-runtime/state/attachments", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@t3tools/client-runtime/state/attachments")>()),
  createAttachmentEnvironmentAtoms: () => ({}),
  runAttachmentUploadCycle,
}));

it("uploads a picked attachment once, after its environment has reconnected", async () => {
  const phase = Atom.make<"reconnecting" | "connected">("reconnecting").pipe(Atom.keepAlive);
  const serverConfig = { environment: { capabilities: {} } };
  const config = Atom.make<typeof serverConfig | null>(serverConfig).pipe(Atom.keepAlive);
  const atoms = AtomRegistry.make();
  registry.current = atoms;
  phaseAtom.current = phase;
  configAtom.current = config;
  runAttachmentUploadCycle.mockReturnValue(
    Effect.succeed({ status: "uploaded", attachmentId: "uploaded" }),
  );
  const { restoreDraftAttachments } = await import("./composerAttachments.ts");

  // Android drops the socket while a system picker covers the app; the pick lands before it is back.
  restoreDraftAttachments("draft", EnvironmentId.make("env"), [
    {
      id: "attachment",
      kind: "image",
      path: "composer-attachments/photo.png",
      name: "photo.png",
      mimeType: "image/png",
      sizeBytes: 1,
      width: 1,
      height: 1,
      thumbnailPath: "",
    },
  ]);
  expect(runAttachmentUploadCycle).not.toHaveBeenCalled();

  atoms.set(phase, "connected");
  expect(runAttachmentUploadCycle).toHaveBeenCalledTimes(1);

  atoms.set(phase, "reconnecting");
  atoms.set(config, null);
  atoms.set(config, serverConfig);
  atoms.set(phase, "connected");
  expect(runAttachmentUploadCycle).toHaveBeenCalledTimes(1);
});

it("sends a folded paste as pasted text, and a picked file without a source", async () => {
  vi.resetModules();
  const serverConfig = {
    environment: { capabilities: { fileAttachments: { maxUploadBytes: 1_000_000 } } },
  };
  registry.current = AtomRegistry.make();
  phaseAtom.current = Atom.make("reconnecting").pipe(Atom.keepAlive);
  configAtom.current = Atom.make(serverConfig).pipe(Atom.keepAlive);
  runAttachmentUploadCycle.mockReturnValue(
    Effect.succeed({ status: "uploaded", attachmentId: "uploaded" }),
  );
  const { addPastedTextAttachment, readDraftAttachments, uploadAttachmentsForSend } =
    await import("./composerAttachments.ts");
  const environmentId = EnvironmentId.make("env");

  await addPastedTextAttachment({ key: "draft", environmentId, text: "a long paste" });
  const result = await uploadAttachmentsForSend(environmentId, [
    ...readDraftAttachments("draft"),
    {
      id: "picked",
      kind: "file",
      path: "composer-attachments/notes.txt",
      name: "notes.txt",
      mimeType: "text/plain",
      sizeBytes: 1,
      width: 0,
      height: 0,
      thumbnailPath: "",
    },
  ]);

  expect(result._tag === "Ready" && result.references).toEqual([
    expect.objectContaining({ type: "file", source: { _tag: "pasted-text" } }),
    expect.not.objectContaining({ source: expect.anything() }),
  ]);

  // A queued message being edited keeps its attachments outside the draft.
  await addPastedTextAttachment({
    key: "queued-edit",
    environmentId,
    text: "a long paste",
    existingAttachmentNames: ["pasted-text.txt"],
  });
  expect(readDraftAttachments("queued-edit").map(({ name }) => name)).toEqual([
    "pasted-text-2.txt",
  ]);
});

it("restores shared files after relaunch and copies only the remaining files on retry", async () => {
  vi.resetModules();
  cache.clear();
  registry.current = AtomRegistry.make();
  phaseAtom.current = Atom.make("reconnecting").pipe(Atom.keepAlive);
  configAtom.current = Atom.make({
    environment: { capabilities: { fileAttachments: { maxUploadBytes: 1_000_000 } } },
  }).pipe(Atom.keepAlive);
  const initial = await import("./composerAttachments.ts");
  const environmentId = EnvironmentId.make("env");
  const firstId = `share_${"0".repeat(64)}_0`;
  const secondId = `share_${"0".repeat(64)}_1`;
  const picked = {
    kind: "file" as const,
    path: "composer-attachments/first.txt",
    name: "first.txt",
    mimeType: "text/plain",
    sizeBytes: 10,
    width: 0,
    height: 0,
    thumbnailPath: "",
  };
  initial.restoreDraftAttachments("draft", environmentId, [{ ...picked, id: firstId }]);
  await initial.flushSharedDraftFiles();

  vi.resetModules();
  registry.current = AtomRegistry.make();
  const afterRestart = await import("./composerAttachments.ts");
  await afterRestart.loadSharedDraftFiles();
  importAttachmentFiles.mockReset().mockResolvedValue({
    attachments: [{ ...picked, path: "composer-attachments/second.txt", name: "second.txt" }],
    failedNames: [],
  });
  const first = await afterRestart.addSharedAttachmentFiles({
    environmentId,
    key: "draft",
    fileURLs: ["file:///share/first.txt"],
    attachmentId: firstId,
  });
  const second = await afterRestart.addSharedAttachmentFiles({
    environmentId,
    key: "draft",
    fileURLs: ["file:///share/second.txt"],
    attachmentId: secondId,
  });
  expect(first.addedCount).toBe(0);
  expect(second.addedCount).toBe(1);
  expect(importAttachmentFiles).toHaveBeenCalledTimes(1);
  expect(afterRestart.readDraftAttachments("draft").map(({ id }) => id)).toEqual([
    firstId,
    secondId,
  ]);
  await afterRestart.flushSharedDraftFiles();
});

it("moves shared draft files without uploading them to either connected environment", async () => {
  vi.resetModules();
  cache.clear();
  registry.current = AtomRegistry.make();
  phaseAtom.current = Atom.make("connected").pipe(Atom.keepAlive);
  configAtom.current = Atom.make({
    environment: { capabilities: { fileAttachments: { maxUploadBytes: 1_000_000 } } },
  }).pipe(Atom.keepAlive);
  runAttachmentUploadCycle.mockClear();
  const attachments = await import("./composerAttachments.ts");
  const source = EnvironmentId.make("source");
  const destination = EnvironmentId.make("destination");
  const shared = {
    id: `share_${"1".repeat(64)}_0`,
    kind: "file" as const,
    path: "composer-attachments/shared.txt",
    name: "shared.txt",
    mimeType: "text/plain",
    sizeBytes: 10,
    width: 0,
    height: 0,
    thumbnailPath: "",
  };
  attachments.restoreDraftAttachments("source", source, [shared]);
  attachments.restoreDraftAttachments("destination", destination, [shared]);
  attachments.detachDraftAttachments("source", source, [shared]);
  await attachments.flushSharedDraftFiles();
  expect(attachments.readDraftAttachments("source")).toEqual([]);
  expect(attachments.readDraftAttachments("destination")).toEqual([shared]);
  expect(runAttachmentUploadCycle).not.toHaveBeenCalled();
});

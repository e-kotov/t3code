import type { ScopedThreadRef } from "@t3tools/contracts/environment";
import { BrowserProxyError } from "@t3tools/contracts/fork/browserProxy";
import * as Cause from "effect/Cause";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { expect, it, vi } from "vite-plus/test";

import { useOpenLink } from "./useOpenLink";

const mocks = vi.hoisted(() => ({ open: vi.fn(), external: vi.fn(), toast: vi.fn() }));

vi.mock("gt-react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("gt-react")>();
  return { ...actual, useMessages: () => actual.mSource };
});
vi.mock("./openFileInPreview", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./openFileInPreview")>();
  return { ...actual, openUrlInPreview: mocks.open };
});
vi.mock("./browserLinkTarget", () => ({
  canOpenLinksInApp: () => true,
  resolveBrowserLinkTargetPreference: async () => "app",
  resolveLinkTarget: () => "app",
}));
vi.mock("@effect/atom-react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@effect/atom-react")>()),
  useAtomValue: (_atom: unknown, select: (value: Map<unknown, unknown>) => unknown) =>
    select(new Map()),
}));
vi.mock("~/state/portForwards", () => ({ useForwardLocality: () => "unknown" }));
vi.mock("./browserTargetResolver", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./browserTargetResolver")>()),
  resolveReachableExternalServerUrl: (environmentId: string, url: string) =>
    url.replace("localhost", environmentId + ".tailnet.test"),
}));
vi.mock("~/browserHistoryStore", () => ({ recordVisitForThread: vi.fn() }));
vi.mock("~/state/preview", () => ({ previewEnvironment: { open: {} } }));
vi.mock("~/state/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("~/state/session")>();
  return { ...actual, readEnvironmentScope: () => true, useEnvironmentScope: () => false };
});
vi.mock("~/state/use-atom-command", () => ({ useAtomCommand: () => vi.fn() }));
vi.mock("~/components/ui/toast", () => ({ toastManager: { add: mocks.toast } }));
vi.mock("~/localApi", () => ({
  readLocalApi: () => ({ shell: { openExternal: mocks.external } }),
}));

it("does not open the system browser after a proxy failure", async () => {
  using _console = vi.spyOn(console, "error").mockImplementation(() => {});
  const threadRef = { environmentId: "host", threadId: "thread" } as ScopedThreadRef;
  for (const proxy of [true, false]) {
    mocks.open.mockReset();
    mocks.external.mockReset().mockResolvedValue(undefined);
    mocks.toast.mockReset();
    mocks.open.mockResolvedValue(
      AsyncResult.failure(
        Cause.fail(
          proxy
            ? new BrowserProxyError({ message: "Proxy unavailable." })
            : new Error("Direct preview failed."),
        ),
      ),
    );
    await useOpenLink(threadRef)("https://example.com");
    expect(mocks.external).toHaveBeenCalledTimes(proxy ? 0 : 1);
    if (proxy) await vi.waitFor(() => expect(mocks.toast).toHaveBeenCalledOnce());
    else expect(mocks.toast).not.toHaveBeenCalled();
  }
});

it("uses the selected thread's machine for a loopback fallback", async () => {
  using _console = vi.spyOn(console, "error").mockImplementation(() => {});
  const origin = { environmentId: "origin", threadId: "thread" } as ScopedThreadRef;
  const selected = { ...origin, environmentId: "selected" } as ScopedThreadRef;
  mocks.open
    .mockReset()
    .mockResolvedValue(AsyncResult.failure(Cause.fail(new Error("Preview failed."))));
  mocks.external.mockReset().mockResolvedValue(undefined);
  await useOpenLink(origin)("http://localhost:8080/view", { threadRef: selected });
  expect(mocks.external).toHaveBeenCalledExactlyOnceWith("http://selected.tailnet.test:8080/view");
});

import { EnvironmentId } from "@t3tools/contracts/baseSchemas";
import type { ForkPdfOpenWithBridge } from "@t3tools/contracts/fork/forkPdfOpenWith";
import * as AsyncResult from "effect/reactivity/AsyncResult";
import { describe, expect, it, vi } from "vite-plus/test";

import "~/index.css";
import { render, stubGlobal } from "../../../test/render";

const { host, remote, guest, createUrl } = vi.hoisted(() => ({
  host: "pdf-host",
  remote: "pdf-remote",
  guest: "pdf-guest",
  createUrl: vi.fn(),
}));

// Simulate the preload installing its bridge before the environment module loads.
vi.mock(import("~/env"), async (original) => {
  using _bridge = stubGlobal("desktopBridge", { getAppBranding: () => undefined });
  return await original();
});

vi.mock(import("~/state/clientHostEnvironment"), async () => {
  const { Atom } = await import("effect/reactivity");
  return { clientHostEnvironmentAtom: Atom.family((id) => Atom.make(id !== remote)) };
});

vi.mock(import("~/state/session"), async (original) => ({
  ...(await original()),
  useEnvironmentScope: (id) => id !== guest,
  readPreparedConnection: () => ({ httpBaseUrl: "http://remote.test/" }) as never,
}));

vi.mock(import("~/state/use-atom-query-runner"), async (original) => ({
  ...(await original()),
  useAtomQueryRunner: (() => createUrl) as never,
}));

// Neither link routing nor PDF.js page rendering is under test here.
vi.mock(import("~/browser/useOpenLink"), () => ({ useOpenLink: () => async () => {} }));
vi.mock(import("./PdfViewer"), () => ({
  default: (props: { src: string }) => (
    <div data-testid="pdf-js" data-src={props.src}>
      PDF.js
    </div>
  ),
}));

import { BrowserDocumentFrame } from "./BrowserDocumentFrame";
import { ForkPdfHeaderActions } from "./ForkPdfHeaderActions";
import { ForkPdfViewerSetting } from "../settings/ForkPdfViewerSetting";

const ABSOLUTE_PATH = "/Users/me/Documents/draft with spaces:88.pdf";
const TITLE = "Fixture PDF";

function actions(environmentId: string) {
  return (
    <ForkPdfHeaderActions
      environmentId={EnvironmentId.make(environmentId)}
      cwd="/Users/me/Documents"
      absolutePath={ABSOLUTE_PATH}
    />
  );
}

describe("desktop PDF front-end", () => {
  it.each([true, false])(
    "switches viewers only when supported (browser support: %s)",
    async (supportsNative) => {
      using _native = vi
        .spyOn(navigator, "pdfViewerEnabled", "get")
        .mockReturnValue(supportsNative);
      const frame = (src: string) => (
        <>
          {actions(host)}
          <BrowserDocumentFrame src={src} documentKey="fixture" title={TITLE} pdf />
        </>
      );
      await using screen = await render(frame("about:blank#initial"));
      const toggle = screen.getByRole("button", { name: "Fast PDF viewer" });
      const pdfJs = screen.getByTestId("pdf-js");
      await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
      await expect.element(pdfJs).toHaveAttribute("data-src", "about:blank#initial");
      const mountedViewer = pdfJs.element();

      // The real PDF.js viewer keeps the loaded document, but needs the fresh URL for Retry.
      // This mock observes the prop and checks that renewal does not remount the viewer.
      await screen.rerender(frame("about:blank?renewed#initial"));
      await expect.element(pdfJs).toHaveAttribute("data-src", "about:blank?renewed#initial");
      expect(pdfJs.element()).toBe(mountedViewer);

      // The toolbar and the renderer subscribe separately to the same stored setting.
      try {
        await toggle.click();
        await expect.element(toggle).toHaveAttribute("aria-pressed", "true");
        if (supportsNative) {
          expect(screen.container.querySelector("iframe")?.getAttribute("src")).toBe(
            "about:blank?renewed#navpanes=0&view=FitH",
          );
          await expect.element(screen.getByTestId("pdf-js")).not.toBeInTheDocument();
        } else {
          expect(pdfJs.element()).toBe(mountedViewer);
          expect(screen.container.querySelector("iframe")).toBeNull();
        }
      } finally {
        if (toggle.element().getAttribute("aria-pressed") === "true") await toggle.click();
      }

      await expect.element(toggle).toHaveAttribute("aria-pressed", "false");
      await expect.element(pdfJs).toHaveAttribute("data-src", "about:blank?renewed#initial");
      expect(screen.container.querySelector("iframe")).toBeNull();
    },
  );

  it("sets the default from Settings and the header button alike", async () => {
    await using screen = await render(
      <>
        <ForkPdfViewerSetting />
        {actions(host)}
      </>,
    );
    const setting = screen.getByRole("switch", { name: "Fast PDF viewer" });
    const toggle = screen.getByRole("button", { name: "Fast PDF viewer" });
    await expect.element(setting).not.toBeChecked();
    try {
      await setting.click();
      await expect.element(setting).toBeChecked();
      await expect.element(toggle).toHaveAttribute("aria-pressed", "true");
      await toggle.click();
      await expect.element(setting).not.toBeChecked();
    } finally {
      if (toggle.element().getAttribute("aria-pressed") === "true") await toggle.click();
    }
  });

  it("opens the PDF in the chosen Mac app, in place here and as a copy from elsewhere", async () => {
    const preview = { path: "/System/Applications/Preview.app", name: "Preview", icon: null };
    const skim = { path: "/Applications/Skim.app", name: "Skim", icon: null };
    const open = vi.fn<ForkPdfOpenWithBridge["open"]>(async () => {});
    const bridge: ForkPdfOpenWithBridge = {
      listApps: async () => ({ defaultPath: preview.path, apps: [preview, skim] }),
      open,
      showCopies: async () => {},
    };
    using _bridge = stubGlobal("desktopBridge", { forkPdfOpenWith: bridge });
    const pdf = new Uint8Array([37, 80, 68, 70]);
    createUrl.mockResolvedValue(AsyncResult.success({ relativeUrl: "/assets/fixture.pdf" }));
    using fetch = vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(pdf));
    localStorage.removeItem("t3code:fork:pdf-app");

    await using screen = await render(actions(host));
    // Until the reader picks one, macOS opens the file in its default, shown here by name.
    await screen.getByRole("button", { name: "Open in Preview" }).click();
    await vi.waitFor(() =>
      expect(open).toHaveBeenLastCalledWith({
        _tag: "local",
        environmentId: host,
        path: ABSOLUTE_PATH,
        appPath: null,
      }),
    );

    await screen.getByRole("button", { name: "Choose PDF app" }).click();
    await screen.getByRole("menuitem", { name: "Skim" }).click();
    await vi.waitFor(() =>
      expect(open).toHaveBeenLastCalledWith(expect.objectContaining({ appPath: skim.path })),
    );
    // The choice sticks, and another machine's PDF arrives as bytes for a copy.
    await screen.rerender(actions(remote));
    await screen.getByRole("button", { name: "Open a copy in Skim" }).click();
    await vi.waitFor(() =>
      expect(open).toHaveBeenLastCalledWith({
        _tag: "copy",
        environmentId: remote,
        path: ABSOLUTE_PATH,
        bytes: pdf,
        appPath: skim.path,
      }),
    );
    expect(fetch).toHaveBeenCalledOnce();
    expect(createUrl).toHaveBeenLastCalledWith({
      environmentId: remote,
      input: {
        resource: {
          _tag: "draft-workspace-file",
          cwd: "/Users/me/Documents",
          path: ABSOLUTE_PATH,
          disposition: "attachment",
        },
      },
    });

    // Without file access there is nothing to open.
    await screen.rerender(actions(guest));
    await expect
      .element(screen.getByRole("group", { name: "Open in a PDF app" }))
      .not.toBeInTheDocument();
    localStorage.removeItem("t3code:fork:pdf-app");
  });
});

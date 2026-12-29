import { EnvironmentId, ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { resolveMarkdownMediaPreview, retargetMarkdownMediaPreview } from "./markdownMedia";
import { resolveMarkdownLinkPresentation } from "./markdownLinks";

const input = {
  environmentId: EnvironmentId.make("environment-1"),
  threadId: ThreadId.make("thread-1"),
  workspaceRoot: "/repo",
};

describe("resolveMarkdownMediaPreview", () => {
  it("provides extensionless image actions only for image embeds", () => {
    const href = "https://cdn.example.com/render?id=42";
    expect(resolveMarkdownMediaPreview(href, input)).toBeNull();
    expect(resolveMarkdownMediaPreview(href, { ...input, imageEmbed: true })).toMatchObject({
      kind: "image",
      source: { actionsSource: { reference: { kind: "url", url: href }, mimeType: "image/*" } },
    });
  });

  it.each(["./image.png"])("uses the draft workspace when no thread exists: %s", (href) => {
    expect(
      resolveMarkdownMediaPreview(href, { ...input, threadId: undefined })?.source,
    ).toMatchObject({
      resource: { _tag: "draft-workspace-file", cwd: "/repo", path: `/repo/${href}` },
    });
  });

  it("keeps captured host media unavailable while allowing direct media", () => {
    const captured = { ...input, captured: true };
    for (const href of ["./image.png", "./clip.mp4", "./report.pdf", "./sound.mp3"]) {
      expect(resolveMarkdownMediaPreview(href, captured)).toBeNull();
    }
    expect(resolveMarkdownMediaPreview("https://cdn.example.com/report.pdf", captured)?.kind).toBe(
      "pdf",
    );
  });

  it.each(["https://docs.example.com/guide.html"])(
    "keeps ordinary remote links in the browser: %s",
    (href) => {
      expect(resolveMarkdownMediaPreview(href, input)).toBeNull();
      expect(resolveMarkdownMediaPreview(href, { ...input, imageEmbed: true })).toMatchObject({
        kind: "image",
        source: { uri: href.startsWith("//") ? `https:${href}` : href },
      });
    },
  );

  it.each(["javascript:report.csv"])("rejects blocked document links and embeds: %s", (href) => {
    expect(resolveMarkdownMediaPreview(href, input)).toBeNull();
    expect(resolveMarkdownMediaPreview(href, { ...input, imageEmbed: true })).toBeNull();
  });

  it.each(["src/main.ts", "report.csv", "LICENSE"])(
    "routes text and table links and embeds to the file screen: %s",
    (name) => {
      for (const href of [name, "./" + name, "/tmp/" + name, "file:///tmp/" + name]) {
        for (const imageEmbed of [false, true]) {
          expect(resolveMarkdownMediaPreview(href, { ...input, imageEmbed })).toMatchObject({
            kind: "file",
            source: { name: name.split("/").at(-1) },
          });
        }
        expect(resolveMarkdownLinkPresentation(href)).toMatchObject({ kind: "file" });
      }
    },
  );

  it.each([["src/main.ts:42", "/repo/src/main.ts", 42]])(
    "keeps positioned links on the file route: %s",
    (href, path, line) => {
      expect(resolveMarkdownMediaPreview(href, input)).toBeNull();
      const presentation = resolveMarkdownLinkPresentation(href);
      expect(presentation).toMatchObject({ kind: "file", line });
      if (presentation.kind === "file") {
        expect(
          presentation.path.startsWith("/") ? presentation.path : "/repo/" + presentation.path,
        ).toBe(path);
      }
    },
  );

  it.each(["mp3"])("resolves audio embeds as audio rather than images: %s", (extension) => {
    expect(
      resolveMarkdownMediaPreview("/tmp/sound." + extension, { ...input, imageEmbed: true }),
    ).toMatchObject({
      kind: "audio",
      source: { kind: "document", resource: { _tag: "media-file" } },
    });
  });

  it("does not authorize local files without thread or draft context", () => {
    expect(
      resolveMarkdownMediaPreview("/tmp/report.pdf", {
        ...input,
        threadId: undefined,
        workspaceRoot: null,
      }),
    ).toBeNull();
    expect(resolveMarkdownMediaPreview("report.pdf", { ...input, workspaceRoot: null })).toBeNull();
  });

  it("decodes document filenames once and preserves image and video embeds", () => {
    expect(resolveMarkdownMediaPreview("/tmp/report%23one%2520.pdf", input)).toMatchObject({
      kind: "pdf",
      source: {
        name: "report#one%20.pdf",
        mimeType: "application/pdf",
        resource: { path: "/tmp/report#one%20.pdf" },
      },
    });
    expect(
      resolveMarkdownMediaPreview("/tmp/image.png", { ...input, imageEmbed: true })?.kind,
    ).toBe("image");
    expect(resolveMarkdownMediaPreview("/tmp/clip.mp4", { ...input, imageEmbed: true })?.kind).toBe(
      "video",
    );
  });
});

describe("workspace-relative Markdown file actions", () => {
  const cases = [
    { href: "./image.png", kind: "image", relativePath: "docs/image.png" },
    { href: "../assets/clip.mp4", kind: "video", relativePath: "assets/clip.mp4" },
    { href: "../assets/report.pdf", kind: "pdf", relativePath: "assets/report.pdf" },
  ] as const;

  it.each(cases)(
    "rebases $kind actions without retargeting the scoped resource",
    ({ href, kind, relativePath }) => {
      for (const threadId of [input.threadId, undefined]) {
        const preview = resolveMarkdownMediaPreview(href, {
          ...input,
          threadId,
          workspaceRoot: "/repo/docs/",
          imageEmbed: true,
        });
        expect(preview?.kind).toBe(kind);
        const reference = preview?.source.actionsSource?.reference;
        expect(reference?.kind).toBe("file");
        if (!preview || reference?.kind !== "file") throw new Error("Missing file preview");
        const retargeted = retargetMarkdownMediaPreview(preview, reference.path, "/repo");
        expect(retargeted).toMatchObject({
          kind,
          source: {
            environmentId: input.environmentId,
            actionsSource: {
              environmentId: input.environmentId,
              threadId,
              reference: { kind: "file", path: reference.path, relativePath },
            },
          },
        });
        expect(retargeted.source).toHaveProperty("resource");
        const resource = "resource" in preview.source ? preview.source.resource : undefined;
        const resultResource =
          "resource" in retargeted.source ? retargeted.source.resource : undefined;
        expect(resultResource).toEqual(resource);
        expect(retargeted.source.actionsSource).toMatchObject({ resource });
        if (threadId === undefined) {
          expect(resultResource).toMatchObject({
            _tag: "draft-workspace-file",
            cwd: "/repo/docs/",
          });
        } else {
          expect(resultResource).toMatchObject({ _tag: "media-file", threadId });
        }
      }
    },
  );

  it.each([
    {
      href: "../../outside/report.pdf",
      documentRoot: "/repo/docs/",
      root: "/repo",
      relativePath: undefined,
    },
    {
      href: "../assets/report.pdf",
      documentRoot: "C:\\repo\\docs\\",
      root: "C:\\repo",
      relativePath: "assets/report.pdf",
    },
    {
      href: "D:\\other\\report.pdf",
      documentRoot: "C:\\repo\\docs\\",
      root: "C:\\repo",
      relativePath: undefined,
    },
  ])(
    "preserves absolute resource and workspace boundary for $href",
    ({ href, documentRoot, root, relativePath }) => {
      const preview = resolveMarkdownMediaPreview(href, { ...input, workspaceRoot: documentRoot });
      const reference = preview?.source.actionsSource?.reference;
      if (!preview || reference?.kind !== "file") throw new Error("Missing file preview");
      const retargeted = retargetMarkdownMediaPreview(preview, reference.path, root);
      expect(retargeted.source.actionsSource?.reference).toEqual({
        kind: "file",
        path: reference.path,
        ...(relativePath ? { relativePath } : {}),
      });
      expect(retargeted.source).toHaveProperty("resource");
      expect(retargeted.source).toMatchObject({
        resource: "resource" in preview.source ? preview.source.resource : undefined,
      });
    },
  );

  it("keeps a captured document's remote URL direct and its local paths blocked", () => {
    const context = { ...input, workspaceRoot: "/repo/docs/", captured: true, imageEmbed: true };
    for (const href of ["./image.png", "../assets/clip.mp4", "../assets/report.pdf"]) {
      expect(resolveMarkdownMediaPreview(href, context)).toBeNull();
    }
    const href = "https://cdn.example.com/report.pdf";
    const remote = resolveMarkdownMediaPreview(href, context);
    expect(remote?.source).toMatchObject({
      uri: href,
      actionsSource: { reference: { kind: "url", url: href } },
    });
    expect(remote?.source).not.toHaveProperty("resource");
    expect(remote?.source.actionsSource).not.toHaveProperty("environmentId");
  });
});

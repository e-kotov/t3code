import { expect, it } from "vite-plus/test";
import { toHtml } from "hast-util-to-html";
import { formatMachineFileReference } from "@t3tools/shared/forkMachineFileReference";
import { wordsHast, type WordsHastOptions } from "./wordsHast";

const href = formatMachineFileReference({
  environmentId: "linux",
  path: "/work/report #100%.pdf",
  line: 42,
})!;
const options: WordsHastOptions = {
  math: false,
  breaks: false,
  escapeHtml: false,
  insights: false,
  extensions: { machineFileReferences: true },
};
const html = (markdown: string, opts = options) => toHtml(wordsHast(markdown, opts));

it("retains a valid chat anchor through the real sanitizer as text and inline code, not a URL", () => {
  const rendered = html(`[Report](${href})`);
  expect(rendered).toContain("Report");
  expect(rendered).toContain('data-inline-code=""');
  expect(rendered).toContain(href);
  expect(rendered).not.toContain("<a");
  expect(rendered).not.toContain("href=");
});

it("does not opt other markdown renderers or inert previews into the reference", () => {
  const source = `[Report](${href})`;
  const normal = html(source, { ...options, extensions: {} });
  expect(normal).not.toContain(href);
  expect(normal).not.toContain("data-inline-code");
  const inert = html(source, {
    ...options,
    extensions: { machineFileReferences: true, inert: true },
  });
  expect(inert).not.toContain(href);
  expect(inert).not.toContain("data-inline-code");
  const preview = html(source, {
    ...options,
    extensions: { machineFileReferences: true, preview: { fallback: "", maxLength: 100 } },
  });
  expect(preview).not.toContain(href);
  const forge = html(source, {
    ...options,
    extensions: {
      machineFileReferences: true,
      mediaPage: { provider: "github", url: "https://example.com/" },
    },
  });
  expect(forge).not.toContain("data-inline-code");
  expect(forge).not.toContain('href="t3-file:');
});

it("leaves malformed links inert and never retains the scheme on image sources or navigation", () => {
  const malformed = "t3-file://v1/linux/relative.txt";
  const bad = html(`[Bad](${malformed}) ![Image](${href})`);
  expect(bad).not.toContain(malformed);
  expect(bad).not.toContain(href);
  expect(bad).not.toContain("data-inline-code");
  expect(bad).not.toContain('src="t3-file:');
  expect(bad).not.toContain('href="t3-file:');
});

it("does not change ordinary local file and external links", () => {
  const source = "[Local](/work/local.txt:7) [External](https://example.com/)";
  expect(html(source)).toEqual(html(source, { ...options, extensions: {} }));
});

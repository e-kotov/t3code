import { expect, it } from "vite-plus/test";
import { pullRequestArtifactDocument } from "./pullRequestArtifact.ts";

it("uses a finite positive pixel height for the Nitro preview and keeps the existing default", () => {
  expect(pullRequestArtifactDocument("<p>Preview</p>", true, 384)).toContain(
    "height:384px;border:0",
  );
  expect(pullRequestArtifactDocument("", true)).toContain("height:100dvh;border:0");
  for (const height of [0, -1, NaN, Infinity, "1px;display:none" as unknown as number]) {
    expect(pullRequestArtifactDocument("", true, height)).toContain("height:100dvh;border:0");
  }
});

it("preserves source escaping and the preview's sandbox and referrer policy", () => {
  const html = '<script>alert("test")</script>&';
  const preview = pullRequestArtifactDocument(html, true, 384);
  expect(preview).toContain('sandbox="allow-scripts" referrerpolicy="no-referrer"');
  expect(preview).toContain('srcdoc="&lt;script>alert(&quot;test&quot;)&lt;/script>&amp;"');
  expect(preview).toContain("Content-Security-Policy");
  const source = pullRequestArtifactDocument(html, false, 384);
  expect(source).toContain("&lt;script>alert(&quot;test&quot;)&lt;/script>&amp;");
  expect(source).not.toContain("<iframe");
  expect(source).not.toContain("height:384px");
});

import { describe, expect, it } from "vite-plus/test";

import { pdfOpenFailureMessage, readLimitedBytes, resolvePdfApp } from "./forkPdfOpenWith";

const preview = { path: "/System/Applications/Preview.app", name: "Preview", icon: null };
const skim = { path: "/Applications/Skim.app", name: "Skim", icon: null };

describe("resolvePdfApp", () => {
  it("launches the reader's app while installed and otherwise lets macOS choose", () => {
    const apps = { defaultPath: preview.path, apps: [preview, skim] };
    expect(resolvePdfApp(apps, skim.path)).toEqual({ app: skim, launchPath: skim.path });
    expect(resolvePdfApp(apps, null)).toEqual({ app: preview, launchPath: null });
    expect(resolvePdfApp(apps, "/Applications/Removed.app")).toEqual({
      app: preview,
      launchPath: null,
    });
    // A default macOS did not list is still the one macOS opens, never the first app listed.
    expect(resolvePdfApp({ defaultPath: null, apps: [skim, preview] }, null)).toEqual({
      app: null,
      launchPath: null,
    });
    expect(resolvePdfApp(null, skim.path)).toEqual({ app: null, launchPath: null });
  });
});

function streamed(chunks: number[], headers?: HeadersInit) {
  let pulled = 0;
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        const size = chunks[pulled];
        if (size === undefined) return controller.close();
        pulled += 1;
        controller.enqueue(new Uint8Array(size).fill(pulled));
      },
      // Pull only when read, so the count shows how far reading went.
    },
    { highWaterMark: 0 },
  );
  return {
    response: new Response(body, headers === undefined ? {} : { headers }),
    pulled: () => pulled,
  };
}

describe("readLimitedBytes", () => {
  it("returns every byte of a file within the limit", async () => {
    const { response } = streamed([3, 2]);
    expect(await readLimitedBytes(response, 5)).toEqual(new Uint8Array([1, 1, 1, 2, 2]));
  });

  it("stops reading as soon as the file passes the limit", async () => {
    const { response, pulled } = streamed([4, 4, 4, 4]);
    expect(await readLimitedBytes(response, 6)).toBeNull();
    expect(pulled()).toBe(2);
  });

  it("refuses a declared size over the limit before reading", async () => {
    const { response, pulled } = streamed([4], { "content-length": "9" });
    expect(await readLimitedBytes(response, 6)).toBeNull();
    expect(pulled()).toBe(0);
  });
});

describe("pdfOpenFailureMessage", () => {
  it("shows the desktop app's reason without Electron's wrapper", () => {
    const wrapped = new Error(
      "Error invoking remote method 'desktop:pdf-open-with-open': PdfOpenWithError: The PDF is gone.",
    );
    expect(pdfOpenFailureMessage(wrapped)).toBe("The PDF is gone.");
    expect(pdfOpenFailureMessage(new Error("Reconnect and try again."))).toBe(
      "Reconnect and try again.",
    );
    expect(pdfOpenFailureMessage("not an error")).toBeNull();
  });
});

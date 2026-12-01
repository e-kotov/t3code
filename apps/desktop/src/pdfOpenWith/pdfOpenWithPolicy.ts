import { PDF_OPEN_WITH_MAX_BYTES, type PdfOpenWithInput } from "@t3tools/contracts";
import * as NodePath from "node:path";

export type PdfOpenWithDecision =
  | { readonly _tag: "Allowed" }
  | { readonly _tag: "Refused"; readonly message: string };

const refused = (message: string): PdfOpenWithDecision => ({ _tag: "Refused", message });

/**
 * The renderer only names the app and the file. The app must be one macOS itself listed for
 * PDFs, a file on this Mac must belong to the environment this app hosts, and a copy must be a
 * PDF of a size one IPC message can carry.
 */
export function decidePdfOpenWith(
  input: PdfOpenWithInput,
  context: {
    readonly hostEnvironmentId: string | null;
    readonly appPaths: ReadonlyArray<string>;
  },
): PdfOpenWithDecision {
  if (input.appPath !== null && !context.appPaths.includes(input.appPath)) {
    return refused("That app is not one macOS offers for PDFs.");
  }
  if (input._tag === "local") {
    if (context.hostEnvironmentId === null || input.environmentId !== context.hostEnvironmentId) {
      return refused("This PDF is not on this Mac.");
    }
    if (!NodePath.isAbsolute(input.path) || !/\.pdf$/i.test(input.path)) {
      return refused("Only PDF files open this way.");
    }
    return { _tag: "Allowed" };
  }
  if (input.bytes.byteLength === 0) return refused("The PDF is empty.");
  if (input.bytes.byteLength > PDF_OPEN_WITH_MAX_BYTES) {
    return refused("The PDF is too large to copy to this Mac.");
  }
  return { _tag: "Allowed" };
}

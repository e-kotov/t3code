import type { Element, Root } from "hast";
import { parseMachineFileReference } from "@t3tools/shared/forkMachineFileReference";
import type { MarkdownExtensions } from "./wordsHast";

/** A validated reference is chat display data only, never a URL or an asset request. */
export function replaceMachineFileAnchors(tree: Root, extensions: MarkdownExtensions): void {
  if (extensions.inert || extensions.preview || extensions.changeRequest || extensions.mediaPage)
    return;
  const pending = [...tree.children];
  for (let node = pending.pop(); node; node = pending.pop()) {
    if (node.type !== "element") continue;
    const href = node.properties.href;
    if (node.tagName === "a" && typeof href === "string" && parseMachineFileReference(href)) {
      // Retain a simple authored label as text, but discard all authored attributes and children.
      const label = node.children
        .map((child) => (child.type === "text" ? child.value : ""))
        .join("")
        .trim();
      const code: Element = {
        type: "element",
        tagName: "code",
        properties: { dataInlineCode: "" },
        children: [{ type: "text", value: href }],
      };
      node.properties = {};
      if (label && label !== href) {
        node.tagName = "span";
        node.children = [{ type: "text", value: label + " " }, code];
      } else {
        node.tagName = code.tagName;
        node.properties = code.properties;
        node.children = code.children;
      }
    } else {
      for (const child of node.children) pending.push(child);
    }
  }
}

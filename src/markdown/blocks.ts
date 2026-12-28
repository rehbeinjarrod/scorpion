import type { Nodes } from "mdast";
import { type Offsets, offsetsOf, parseMarkdown } from "./parse.ts";

export type TextInBlock = { text: Offsets; block: Offsets };

const containers = new Set<Nodes["type"]>([
  "root",
  "blockquote",
  "footnoteDefinition",
  "list",
  "listItem",
  "table",
]);

export function textsInBlocks(source: string): TextInBlock[] {
  return textsIn(parseMarkdown(source));
}

function textsIn(node: Nodes, parent?: Nodes): TextInBlock[] {
  if (containers.has(node.type) && "children" in node)
    return node.children.flatMap((child) => textsIn(child, node));
  const isItemText = node.type === "paragraph" && parent?.type === "listItem";
  return [
    { text: offsetsOf(node), block: offsetsOf(isItemText ? parent : node) },
  ];
}

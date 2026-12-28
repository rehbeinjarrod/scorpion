import type { Nodes } from "mdast";
import { type Offsets, parseMarkdown } from "./parse.ts";

export type Extent = Offsets & { block: Offsets };

const containers = new Set<Nodes["type"]>([
  "root",
  "blockquote",
  "footnoteDefinition",
  "list",
  "listItem",
  "table",
]);

export function blockExtentsOf(text: string): Extent[] {
  return extentsIn(parseMarkdown(text));
}

function extentsIn(node: Nodes, parent?: Nodes): Extent[] {
  if (containers.has(node.type) && "children" in node)
    return node.children.flatMap((child) => extentsIn(child, node));
  const isItemText = node.type === "paragraph" && parent?.type === "listItem";
  return [{ ...offsetsOf(node), block: offsetsOf(isItemText ? parent : node) }];
}

function offsetsOf(node: Nodes): Offsets {
  return {
    start: node.position?.start.offset ?? 0,
    end: node.position?.end.offset ?? 0,
  };
}

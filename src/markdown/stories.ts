import { toString as textOf } from "mdast-util-to-string";
import { parseMarkdown } from "./parse.ts";
import { storiesHeading } from "./supersedes.ts";

export function storyNumbers(text: string): Set<number> {
  const nodes = parseMarkdown(text).children;
  const start = nodes.findIndex(
    (node) => node.type === "heading" && textOf(node) === storiesHeading,
  );
  const heading = nodes[start];
  const stories = new Set<number>();
  if (heading?.type !== "heading") return stories;
  for (const node of nodes.slice(start + 1)) {
    if (node.type === "heading" && node.depth <= heading.depth) break;
    if (node.type !== "list" || !node.ordered) continue;
    for (const item of node.children) {
      const written = text.slice(item.position?.start.offset);
      stories.add(Number.parseInt(written, 10));
    }
  }
  return stories;
}

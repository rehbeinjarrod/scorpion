import { toString as textOf } from "mdast-util-to-string";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { parseMarkdown } from "../markdown/parse.ts";
import { readSupersedes, type SupersedesLine } from "../markdown/supersedes.ts";

export type LandedSpec = {
  name: string;
  issue: string;
  expectedName: string | undefined;
  stories: Set<number>;
  supersedes: SupersedesLine[];
};

const storiesHeading = "User Stories";

export function readLandedSpec(name: string, text: string): LandedSpec | null {
  const front = readFrontMatter(text);
  if (!front.ok || !isMapping(front.data)) return null;
  const { issue } = front.data;
  if (typeof issue !== "string") return null;
  return {
    name,
    issue,
    expectedName: expectedName(text),
    stories: storyNumbers(text),
    supersedes: readSupersedes(text)?.lines ?? [],
  };
}

function expectedName(text: string): string | undefined {
  const title = parseMarkdown(text).children.find(
    (node) => node.type === "heading" && node.depth === 1,
  );
  if (!title?.position) return;
  const { start, end } = title.position;
  const slug = text
    .slice(start.offset, end.offset)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `${slug}.md`;
}

function storyNumbers(text: string): Set<number> {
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

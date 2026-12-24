import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { parseMarkdown } from "../markdown/parse.ts";
import { storyNumbers } from "../markdown/stories.ts";
import { readSupersedes, type SupersedesLine } from "../markdown/supersedes.ts";

export type LandedSpec = {
  name: string;
  issue: string;
  expectedName: string | undefined;
  stories: Set<number>;
  supersedes: SupersedesLine[];
};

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

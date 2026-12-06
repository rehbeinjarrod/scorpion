import type { RootContent } from "mdast";
import { toString as textOf } from "mdast-util-to-string";
import { readFrontMatter } from "../markdown/front-matter.ts";
import { parseMarkdown } from "../markdown/parse.ts";

/** A spec that has landed in the specs folder, as the check needs it. */
export type LandedSpec = {
  /** Its file name, e.g. `spec-lifecycle.md`. */
  name: string;
  /** Its front matter's `issue`: the spec issue's URL. */
  issue: string;
  /** The numbers of the stories under its User Stories heading. */
  stories: Set<number>;
};

/** An ordered list item's number as written, which may skip or repeat. */
const itemNumber = /^(\d+)[.)]/;

/** The heading the numbered stories sit under, as landed specs write it. */
const storiesHeading = "User Stories";

/**
 * Reads a landed spec, or returns null for a Markdown file whose front matter
 * carries no `issue`, such as the folder's rules file.
 */
export function readLandedSpec(name: string, text: string): LandedSpec | null {
  const front = readFrontMatter(text);
  if (!front.ok) return null;
  const { data } = front;
  if (typeof data !== "object" || data === null || !("issue" in data)) {
    return null;
  }
  const { issue } = data;
  if (typeof issue !== "string") return null;
  return { name, issue, stories: storyNumbers(text) };
}

/**
 * The numbers, as written, of the items of every ordered list under the
 * User Stories heading, up to the next heading of the same or a higher level.
 * Nested lists are not stories.
 */
function storyNumbers(text: string): Set<number> {
  const stories = new Set<number>();
  let depth: number | null = null;
  for (const node of parseMarkdown(text).children as RootContent[]) {
    if (node.type === "heading") {
      if (depth !== null && node.depth <= depth) break;
      if (depth === null && textOf(node).trim() === storiesHeading) {
        depth = node.depth;
      }
    } else if (depth !== null && node.type === "list" && node.ordered) {
      for (const item of node.children) {
        const at = item.position?.start.offset;
        const number =
          at === undefined ? null : itemNumber.exec(text.slice(at));
        if (number) stories.add(Number(number[1]));
      }
    }
  }
  return stories;
}

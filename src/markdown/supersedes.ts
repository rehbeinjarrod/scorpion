import type { List, Nodes } from "mdast";
import { parseMarkdown } from "./parse.ts";

export type StoryRef = { story: number; part?: string | undefined };

export type SupersedesClaim = {
  issue: string;
  superseded: StoryRef;
  by: StoryRef;
};

export type SupersedesLine = {
  source: string;
  claim: SupersedesClaim | undefined;
};

export type SupersedesSection = {
  start: number;
  end: number;
  lines: SupersedesLine[];
  onlyBullets: boolean;
};

export const supersedesHeading = "Supersedes";
export const storiesHeading = "User Stories";

const supersedesLine =
  /^[-*+] \[[^\]\n]*\]\(([^()\s]+)\) story ([1-9]\d*)(?:, part ([^\s,:]+))?: by story ([1-9]\d*)(?:, part ([^\s,:]+))?$/;

export function readSupersedes(text: string): SupersedesSection | undefined {
  const nodes = parseMarkdown(text).children;
  const source = (node: Nodes | undefined) =>
    text.slice(offsetOf(node, "start"), offsetOf(node, "end"));
  const stories = nodes.findIndex(
    (node) => source(node) === `## ${storiesHeading}`,
  );
  const at = nodes.findIndex(
    (node, index) =>
      index > stories && source(node) === `## ${supersedesHeading}`,
  );
  if (at === -1) return;
  const after = nodes.slice(at + 1);
  const next = after.findIndex(
    (node) => node.type === "heading" && node.depth <= 2,
  );
  const body = next === -1 ? after : after.slice(0, next);
  const bullets = body.filter(
    (node): node is List => node.type === "list" && !node.ordered,
  );
  return {
    start: offsetOf(nodes[at], "start"),
    end: next === -1 ? text.length : offsetOf(after[next], "start"),
    lines: bullets.flatMap((list) =>
      list.children.map((item) => readLine(source(item))),
    ),
    onlyBullets: bullets.length === body.length,
  };
}

function readLine(source: string): SupersedesLine {
  const match = supersedesLine.exec(source);
  if (!match) return { source, claim: undefined };
  const [, issue = "", story, part, byStory, byPart] = match;
  return {
    source,
    claim: {
      issue,
      superseded: { story: Number(story), part },
      by: { story: Number(byStory), part: byPart },
    },
  };
}

function offsetOf(node: Nodes | undefined, end: "start" | "end"): number {
  return node?.position?.[end].offset ?? 0;
}

export function sameStory(a: StoryRef, b: StoryRef): boolean {
  return a.story === b.story && a.part === b.part;
}

export type SupersededRow = StoryRef & {
  supersededBy?: (StoryRef & { issue: string }) | undefined;
};

export function rowNamesClaim(
  row: SupersededRow,
  claim: SupersedesClaim,
  successorIssue: unknown,
): boolean {
  const back = row.supersededBy;
  return (
    sameStory(row, claim.superseded) &&
    back !== undefined &&
    back.issue === successorIssue &&
    sameStory(back, claim.by)
  );
}

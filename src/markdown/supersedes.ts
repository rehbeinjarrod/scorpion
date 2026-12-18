import type { ListItem, Nodes } from "mdast";
import { toString as textOf } from "mdast-util-to-string";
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
  onlyOneBulletList: boolean;
};

export const supersedesHeading = "Supersedes";
export const storiesHeading = "User Stories";

const claimAfterLink =
  /^ story ([1-9]\d*)(?:, part ([^\s,:]+))?: by story ([1-9]\d*)(?:, part ([^\s,:]+))?$/;

export function readSupersedes(text: string): SupersedesSection | undefined {
  const nodes = parseMarkdown(text).children;
  const isSection = (node: Nodes, title: string) =>
    node.type === "heading" &&
    node.depth === 2 &&
    node.children.length === 1 &&
    node.children[0]?.type === "text" &&
    textOf(node) === title;
  const stories = nodes.findIndex((node) => isSection(node, storiesHeading));
  const at =
    stories === -1
      ? -1
      : nodes.findIndex(
          (node, index) =>
            index > stories && isSection(node, supersedesHeading),
        );
  const heading = nodes[at];
  if (heading?.type !== "heading") return;
  const next = nodes
    .slice(at + 1)
    .findIndex(
      (node) => node.type === "heading" && node.depth <= heading.depth,
    );
  const body =
    next === -1 ? nodes.slice(at + 1) : nodes.slice(at + 1, at + 1 + next);
  const end = next === -1 ? text.length : offsets(nodes[at + 1 + next]).start;
  const lists = body.filter((node) => node.type === "list" && !node.ordered);
  const lines = lists.flatMap((list) =>
    list.type === "list"
      ? list.children.map((item) => readLine(text, item))
      : [],
  );
  return {
    start: offsets(heading).start,
    end,
    lines,
    onlyOneBulletList: body.length <= 1 && lists.length === body.length,
  };
}

function readLine(text: string, item: ListItem): SupersedesLine {
  const { start, end } = offsets(item);
  const source = text.slice(start, end);
  const paragraph = item.children[0];
  const link =
    paragraph?.type === "paragraph" && item.children.length === 1
      ? paragraph.children[0]
      : undefined;
  if (link?.type !== "link") return { source, claim: undefined };
  const rest = text.slice(offsets(link).end, offsets(paragraph).end);
  const match = claimAfterLink.exec(rest);
  if (!match) return { source, claim: undefined };
  const [, story, part, byStory, byPart] = match;
  return {
    source,
    claim: {
      issue: link.url,
      superseded: storyRef(story, part),
      by: storyRef(byStory, byPart),
    },
  };
}

function storyRef(
  story: string | undefined,
  part: string | undefined,
): StoryRef {
  const ref: StoryRef = { story: Number(story) };
  if (part !== undefined) ref.part = part;
  return ref;
}

function offsets(node: Nodes | undefined): { start: number; end: number } {
  return {
    start: node?.position?.start.offset ?? 0,
    end: node?.position?.end.offset ?? 0,
  };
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
  successorIssue: string,
): boolean {
  const back = row.supersededBy;
  return (
    sameStory(row, claim.superseded) &&
    back?.issue === successorIssue &&
    sameStory(back, claim.by)
  );
}

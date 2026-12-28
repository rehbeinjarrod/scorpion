import GithubSlugger from "github-slugger";
import type {
  Definition,
  Image,
  Link,
  Heading as MdastHeading,
  Nodes,
  Root,
} from "mdast";
import {
  type CompileContext,
  type Extension,
  fromMarkdown,
  type Token,
} from "mdast-util-from-markdown";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toString as textOf } from "mdast-util-to-string";
import { frontmatter } from "micromark-extension-frontmatter";
import { gfm } from "micromark-extension-gfm";

export type Offsets = { start: number; end: number };

export type MarkdownLink =
  | {
      kind: "autolink";
      url: string;
      line: number;
      verbatimDestination?: undefined;
    }
  | {
      kind: "inline" | "definition";
      url: string;
      line: number;
      verbatimDestination?: Offsets;
    };

export type Heading = {
  text: string;
  githubAnchor: string;
  depth: MdastHeading["depth"];
  line: number;
};

export type MarkdownOutline = {
  links: MarkdownLink[];
  headings: Heading[];
  firstParagraph?: string;
};

export function readOutline(text: string): MarkdownOutline {
  const destinations = new Map<unknown, Offsets>();
  const tree = parseWith(text, recordDestinations(destinations));
  const slugger = new GithubSlugger();
  const outline: MarkdownOutline = { links: [], headings: [] };
  const visit = (node: Nodes): void => {
    const line = node.position?.start.line ?? 0;
    if (
      node.type === "link" ||
      node.type === "image" ||
      node.type === "definition"
    ) {
      outline.links.push(linkFrom(node, text, destinations.get(node), line));
    } else if (node.type === "heading") {
      const heading = textOf(node);
      outline.headings.push({
        text: heading,
        githubAnchor: slugger.slug(heading),
        depth: node.depth,
        line,
      });
    }
    if ("children" in node) for (const child of node.children) visit(child);
  };
  visit(tree);
  const first = tree.children.find((node) => node.type === "paragraph");
  if (first) outline.firstParagraph = textOf(first).replace(/\s+/g, " ").trim();
  return outline;
}

function linkFrom(
  node: Link | Image | Definition,
  text: string,
  at: Offsets | undefined,
  line: number,
): MarkdownLink {
  const { url } = node;
  const start = node.position?.start.offset ?? 0;
  if (node.type === "link" && text[start] !== "[")
    return { kind: "autolink", url, line };
  const kind = node.type === "definition" ? "definition" : "inline";
  const writtenAsUrl = at && text.slice(at.start, at.end) === url;
  return writtenAsUrl
    ? { kind, url, line, verbatimDestination: at }
    : { kind, url, line };
}

export function offsetsOf(node: Nodes): Offsets {
  return {
    start: node.position?.start.offset ?? 0,
    end: node.position?.end.offset ?? 0,
  };
}

export function parseMarkdown(text: string): Root {
  return parseWith(text);
}

function parseWith(text: string, ...mdastExtensions: Extension[]): Root {
  return fromMarkdown(text, {
    extensions: [frontmatter(["yaml"]), gfm()],
    mdastExtensions: [
      frontmatterFromMarkdown(["yaml"]),
      gfmFromMarkdown(),
      ...mdastExtensions,
    ],
  });
}

function recordDestinations(into: Map<unknown, Offsets>): Extension {
  function recordThenBufferLikeDefault(
    this: CompileContext,
    token: Token,
  ): undefined {
    const linkNode = this.stack.at(-1);
    into.set(linkNode, { start: token.start.offset, end: token.end.offset });
    this.buffer();
  }
  return {
    enter: {
      resourceDestinationString: recordThenBufferLikeDefault,
      definitionDestinationString: recordThenBufferLikeDefault,
    },
  };
}

/**
 * Obsidian 1.15.1 desktop's `stripHeading`, lowercased, which it compares when
 * resolving a heading anchor. It also turns the no-break space into a space.
 */
export function obsidianKey(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[!"#$%&()*+,.:;<=>?@^`{|}~/[\]\\\r\n]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function obsidianHeading(
  headings: readonly Heading[],
  anchor: string,
): Heading | undefined {
  const key = obsidianKey(anchor);
  return headings.find((h) => obsidianKey(h.text) === key);
}

import GithubSlugger from "github-slugger";
import type { Definition, Image, Link, Nodes, Root } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toString as textOf } from "mdast-util-to-string";
import { frontmatter } from "micromark-extension-frontmatter";
import { gfm } from "micromark-extension-gfm";

/** A link, image or link reference definition, with the URL as written. */
export type MarkdownLink = {
  url: string;
  line: number;
  /**
   * Where the URL sits in the file's text, as offsets, so it can be
   * rewritten in place. Missing when it can't be found, for instance when the
   * URL was written with escapes.
   */
  destination?: { start: number; end: number };
};

export type Heading = {
  /** The heading's plain text, without Markdown syntax. */
  text: string;
  /** The anchor GitHub gives the heading, de-duplicated within the file. */
  slug: string;
  /** 1 for `#`, up to 6 for `######`. */
  depth: number;
  line: number;
};

export type MarkdownOutline = {
  links: MarkdownLink[];
  headings: Heading[];
  /** The plain text of the file's first top-level paragraph. */
  lead?: string;
};

/**
 * Parses a Markdown file, with YAML front matter and GitHub Flavored
 * Markdown, into the links and headings it holds, in document order.
 */
export function readOutline(text: string): MarkdownOutline {
  const tree = parseMarkdown(text);
  const slugger = new GithubSlugger();
  const outline: MarkdownOutline = { links: [], headings: [] };
  const visit = (node: Nodes): void => {
    const line = node.position?.start.line ?? 0;
    if (
      node.type === "link" ||
      node.type === "image" ||
      node.type === "definition"
    ) {
      const link: MarkdownLink = { url: node.url, line };
      const at = destination(text, node);
      if (at) link.destination = at;
      outline.links.push(link);
    } else if (node.type === "heading") {
      const heading = textOf(node);
      outline.headings.push({
        text: heading,
        slug: slugger.slug(heading),
        depth: node.depth,
        line,
      });
    }
    if ("children" in node) for (const child of node.children) visit(child);
  };
  visit(tree);
  const lead = tree.children.find((node) => node.type === "paragraph");
  if (lead) outline.lead = textOf(lead).replace(/\s+/g, " ").trim();
  return outline;
}

/** Parses Markdown, with YAML front matter and GitHub Flavored Markdown. */
export function parseMarkdown(text: string): Root {
  return fromMarkdown(text, {
    extensions: [frontmatter(["yaml"]), gfm()],
    mdastExtensions: [frontmatterFromMarkdown(["yaml"]), gfmFromMarkdown()],
  });
}

/**
 * The offsets of a link's URL in `text`: the first place the URL appears
 * after the `](` or `]:` that ends its label.
 */
function destination(
  text: string,
  node: Link | Image | Definition,
): { start: number; end: number } | undefined {
  const start = node.position?.start.offset;
  const end = node.position?.end.offset;
  if (start === undefined || end === undefined || node.url === "") return;
  let from: number;
  if (node.type === "definition") {
    from = text.indexOf("]:", start);
  } else {
    const last = node.type === "link" ? node.children.at(-1) : undefined;
    from = text.indexOf("](", last?.position?.end.offset ?? start);
  }
  if (from === -1) return;
  const at = text.indexOf(node.url, from + 2);
  if (at === -1 || at + node.url.length > end) return;
  return { start: at, end: at + node.url.length };
}

/**
 * The key Obsidian (1.15.1, desktop) compares when it resolves a heading
 * anchor: its `stripHeading`, lowercased. ASCII punctuation other than `'`,
 * `-` and `_` becomes a space, whitespace runs collapse, and the ends are
 * trimmed (`\s` includes the no-break space, which Obsidian also turns into a
 * space). Obsidian takes the first heading whose key equals the fragment's.
 */
export function obsidianKey(text: string): string {
  return text
    .normalize("NFC")
    .replace(/[!"#$%&()*+,.:;<=>?@^`{|}~/[\]\\\r\n]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

/** The heading Obsidian lands on for a one-segment heading anchor. */
export function obsidianHeading(
  headings: readonly Heading[],
  anchor: string,
): Heading | undefined {
  const key = obsidianKey(anchor);
  return headings.find((h) => obsidianKey(h.text) === key);
}

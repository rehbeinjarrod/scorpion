import GithubSlugger from "github-slugger";
import type { Nodes } from "mdast";
import { fromMarkdown } from "mdast-util-from-markdown";
import { frontmatterFromMarkdown } from "mdast-util-frontmatter";
import { gfmFromMarkdown } from "mdast-util-gfm";
import { toString as textOf } from "mdast-util-to-string";
import { frontmatter } from "micromark-extension-frontmatter";
import { gfm } from "micromark-extension-gfm";

/** A link, image or link reference definition, with the URL as written. */
export type MarkdownLink = { url: string; line: number };

export type Heading = {
  /** The heading's plain text, without Markdown syntax. */
  text: string;
  /** The anchor GitHub gives the heading, de-duplicated within the file. */
  slug: string;
  line: number;
};

export type MarkdownOutline = { links: MarkdownLink[]; headings: Heading[] };

/**
 * Parses a Markdown file, with YAML front matter and GitHub Flavored
 * Markdown, into the links and headings it holds, in document order.
 */
export function readOutline(text: string): MarkdownOutline {
  const tree = fromMarkdown(text, {
    extensions: [frontmatter(["yaml"]), gfm()],
    mdastExtensions: [frontmatterFromMarkdown(["yaml"]), gfmFromMarkdown()],
  });
  const slugger = new GithubSlugger();
  const outline: MarkdownOutline = { links: [], headings: [] };
  const visit = (node: Nodes): void => {
    const line = node.position?.start.line ?? 0;
    if (
      node.type === "link" ||
      node.type === "image" ||
      node.type === "definition"
    ) {
      outline.links.push({ url: node.url, line });
    } else if (node.type === "heading") {
      const text = textOf(node);
      outline.headings.push({ text, slug: slugger.slug(text), line });
    }
    if ("children" in node) for (const child of node.children) visit(child);
  };
  visit(tree);
  return outline;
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

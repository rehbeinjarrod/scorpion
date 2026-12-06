import { readFile, stat } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import {
  type Heading,
  type MarkdownOutline,
  obsidianHeading,
  readOutline,
} from "./parse.ts";

/** A relative link, split into the file it points at and its anchor. */
type RelativeLink = {
  /** The absolute path the link resolves to. */
  target: string;
  /** The decoded `#fragment`, or `undefined` when there is none. */
  anchor: string | undefined;
  /** The `#fragment` as Obsidian decodes it, with `decodeURI`. */
  obsidianAnchor: string;
};

/**
 * Reads and parses Markdown files once each, however many links point into
 * them.
 */
export class Outlines {
  readonly #cache = new Map<string, Promise<MarkdownOutline>>();

  get(path: string): Promise<MarkdownOutline> {
    let outline = this.#cache.get(path);
    if (!outline) {
      outline = readFile(path, "utf8").then(readOutline);
      this.#cache.set(path, outline);
    }
    return outline;
  }
}

/** What is wrong with a relative link, or `undefined` when nothing is. */
export type LinkProblem =
  | { kind: "malformed" }
  | { kind: "missing"; target: string }
  /** No heading in `target` has the GitHub anchor. */
  | { kind: "anchor"; target: string; anchor: string }
  /** GitHub lands on `heading`, but Obsidian doesn't. */
  | { kind: "obsidian-anchor"; anchor: string; heading: Heading };

/**
 * Checks one link in `file`: that a relative link's percent-encoding decodes,
 * that it reaches an existing file or folder, and that an anchor into a
 * Markdown file matches a heading by its GitHub slug, which Obsidian also
 * resolves to the same heading. Links that aren't relative are not checked.
 */
export async function checkLink(
  file: string,
  url: string,
  outlines: Outlines,
): Promise<LinkProblem | undefined> {
  const link = resolveLink(file, url);
  if (link === undefined) return;
  if (link === "malformed") return { kind: "malformed" };
  const kind = await kindOf(link.target);
  if (kind === undefined) return { kind: "missing", target: link.target };
  if (
    link.anchor === undefined ||
    kind === "folder" ||
    !link.target.endsWith(".md")
  ) {
    return;
  }
  const { headings } = await outlines.get(link.target);
  const heading = headings.find((h) => h.slug === link.anchor);
  if (!heading) {
    return { kind: "anchor", target: link.target, anchor: link.anchor };
  }
  if (obsidianHeading(headings, link.obsidianAnchor) !== heading) {
    return { kind: "obsidian-anchor", anchor: link.anchor, heading };
  }
}

/**
 * Resolves a link relative to the file it is in. Returns `undefined` for a
 * link that isn't relative (a URL with a scheme, or a root or protocol-relative
 * path) and `"malformed"` when its percent-encoding can't be decoded.
 */
export function resolveLink(
  file: string,
  url: string,
): RelativeLink | "malformed" | undefined {
  if (url === "" || url.startsWith("/") || /^[a-z][a-z\d+.-]*:/i.test(url)) {
    return undefined;
  }
  const hash = url.indexOf("#");
  const path = (hash === -1 ? url : url.slice(0, hash)).replace(/\?.*$/, "");
  // A bare `#` links to the top of the file, not to a heading.
  const fragment = hash === -1 ? "" : url.slice(hash + 1);
  try {
    return {
      target:
        path === "" ? file : resolve(dirname(file), decodeURIComponent(path)),
      anchor: fragment === "" ? undefined : decodeURIComponent(fragment),
      obsidianAnchor: decodeURI(fragment),
    };
  } catch {
    return "malformed";
  }
}

/** Whether `path` is a file, a folder, or not there at all. */
export async function kindOf(
  path: string,
): Promise<"file" | "folder" | undefined> {
  try {
    return (await stat(path)).isFile() ? "file" : "folder";
  } catch {
    return undefined;
  }
}

/** A path from `root`, with forward slashes. */
export function displayPath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}

/** The rule a link problem breaks, and what to tell the reader. */
export type LinkFinding = {
  rule: "relative-link" | "anchor" | "obsidian-anchor";
  message: string;
};

/** Words a link problem as a finding, naming paths from `root`. */
export function describeLinkProblem(
  root: string,
  problem: LinkProblem,
): LinkFinding {
  switch (problem.kind) {
    case "malformed":
      return {
        rule: "relative-link",
        message: "The link is not valid percent-encoding",
      };
    case "missing":
      return {
        rule: "relative-link",
        message: `No file at ${displayPath(root, problem.target)}`,
      };
    case "anchor":
      return {
        rule: "anchor",
        message: `No heading in ${displayPath(root, problem.target)} has the GitHub anchor "#${problem.anchor}"`,
      };
    case "obsidian-anchor":
      return {
        rule: "obsidian-anchor",
        message: `Obsidian doesn't resolve "#${problem.anchor}" to the heading "${problem.heading.text}" on line ${problem.heading.line}; link a heading whose GitHub and Obsidian anchors are the same, such as a single word`,
      };
  }
}

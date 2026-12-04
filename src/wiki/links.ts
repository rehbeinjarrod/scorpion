import { readFile, stat } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { displayPath, type Finding } from "./findings.ts";
import {
  type Heading,
  type MarkdownOutline,
  obsidianKey,
  readOutline,
} from "./markdown.ts";

/** The wiki file a committed doc may link to: its rules, which git tracks. */
const committedRulesFile = "AGENTS.md";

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
 * Reads and parses Markdown files once each, since a file is read both to
 * check its own links and to look up its headings.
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

/**
 * Checks that every relative link in `file` reaches an existing file, and
 * that every anchor into a Markdown file matches one of its headings' GitHub
 * slugs. A link to a missing file is reported under `missingRule`.
 */
export async function checkLinks(
  root: string,
  file: string,
  outlines: Outlines,
  missingRule: "relative-link" | "index-line" = "relative-link",
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const from = displayPath(root, file);
  for (const { url, line } of (await outlines.get(file)).links) {
    const link = resolveLink(file, url);
    if (link === undefined) continue;
    const at = { file: from, line, link: url };
    if (link === "malformed") {
      findings.push({
        rule: "relative-link",
        ...at,
        message: "The link is not valid percent-encoding",
      });
      continue;
    }
    const kind = await kindOf(link.target);
    if (kind === undefined) {
      findings.push({
        rule: missingRule,
        ...at,
        message:
          missingRule === "index-line"
            ? `The index lists ${displayPath(root, link.target)}, which doesn't exist`
            : `No file at ${displayPath(root, link.target)}`,
      });
      continue;
    }
    if (
      link.anchor === undefined ||
      kind === "folder" ||
      !link.target.endsWith(".md")
    ) {
      continue;
    }
    const { headings } = await outlines.get(link.target);
    const heading = headings.find((h) => h.slug === link.anchor);
    if (!heading) {
      findings.push({
        rule: "anchor",
        ...at,
        message: `No heading in ${displayPath(root, link.target)} has the GitHub anchor "#${link.anchor}"`,
      });
    } else if (obsidianHeading(headings, link.obsidianAnchor) !== heading) {
      findings.push({
        rule: "obsidian-anchor",
        ...at,
        message: `Obsidian doesn't resolve "#${link.anchor}" to the heading "${heading.text}" on line ${heading.line}; link a heading whose GitHub and Obsidian anchors are the same, such as a single word`,
      });
    }
  }
  return findings;
}

/** The heading Obsidian lands on for a one-segment heading anchor. */
function obsidianHeading(
  headings: readonly Heading[],
  anchor: string,
): Heading | undefined {
  const key = obsidianKey(anchor);
  return headings.find((h) => obsidianKey(h.text) === key);
}

/**
 * Reports links in a committed doc that point into the wiki, other than to
 * its rules file. The wiki is local only, so such links break in clones.
 */
export async function checkCommittedLinks(
  root: string,
  file: string,
  outlines: Outlines,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  for (const { url, line } of (await outlines.get(file)).links) {
    const link = resolveLink(file, url);
    if (link === undefined || link === "malformed") continue;
    const inside = relative(root, link.target);
    if (
      inside === "" ||
      inside === committedRulesFile ||
      inside.startsWith("..") ||
      isAbsolute(inside)
    ) {
      continue;
    }
    findings.push({
      rule: "committed-link",
      file: displayPath(root, file),
      line,
      link: url,
      message:
        "A committed doc links into the local-only research wiki; restate the finding and cite its primary source instead",
    });
  }
  return findings;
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

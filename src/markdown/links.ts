import { readFile, stat } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import {
  type Heading,
  type MarkdownOutline,
  obsidianHeading,
  readOutline,
} from "./parse.ts";

type ResolvedLink =
  | { kind: "external" }
  | { kind: "malformed" }
  | {
      kind: "relative";
      target: string;
      githubAnchor: string | undefined;
      obsidianAnchor: string;
    };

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

export type LinkProblem =
  | { kind: "malformed" }
  | { kind: "missing"; target: string }
  | { kind: "anchor"; target: string; anchor: string }
  | { kind: "obsidian-anchor"; anchor: string; heading: Heading };

export async function checkLink(
  file: string,
  url: string,
  outlines: Outlines,
): Promise<LinkProblem | undefined> {
  const link = resolveLink(file, url);
  if (link.kind === "external") return;
  if (link.kind === "malformed") return { kind: "malformed" };
  const kind = await kindOf(link.target);
  if (kind === undefined) return { kind: "missing", target: link.target };
  if (
    link.githubAnchor === undefined ||
    kind === "folder" ||
    !link.target.endsWith(".md")
  ) {
    return;
  }
  const { headings } = await outlines.get(link.target);
  const heading = headings.find((h) => h.githubAnchor === link.githubAnchor);
  if (!heading) {
    return { kind: "anchor", target: link.target, anchor: link.githubAnchor };
  }
  if (obsidianHeading(headings, link.obsidianAnchor) !== heading) {
    return { kind: "obsidian-anchor", anchor: link.githubAnchor, heading };
  }
}

export function resolveLink(file: string, url: string): ResolvedLink {
  if (url === "" || url.startsWith("/") || /^[a-z][a-z\d+.-]*:/i.test(url)) {
    return { kind: "external" };
  }
  const hash = url.indexOf("#");
  const path = (hash === -1 ? url : url.slice(0, hash)).replace(/\?.*$/, "");
  const fragment = hash === -1 ? "" : url.slice(hash + 1);
  try {
    return {
      kind: "relative",
      target:
        path === "" ? file : resolve(dirname(file), decodeURIComponent(path)),
      githubAnchor: fragment === "" ? undefined : decodeURIComponent(fragment),
      obsidianAnchor: decodeURI(fragment),
    };
  } catch {
    return { kind: "malformed" };
  }
}

export async function kindOf(
  path: string,
): Promise<"file" | "folder" | undefined> {
  try {
    return (await stat(path)).isFile() ? "file" : "folder";
  } catch {
    return undefined;
  }
}

export function displayPath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}

export type LinkFinding = {
  rule: "relative-link" | "anchor" | "obsidian-anchor";
  message: string;
};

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
        message: `Obsidian doesn't resolve "#${problem.anchor}" to the heading "${problem.heading.text}" on line ${problem.heading.line}; link a heading whose GitHub and Obsidian anchors are the same, such as a single word, or link the file and name the heading in words`,
      };
  }
}

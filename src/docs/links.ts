import { resolve } from "node:path";
import {
  checkLink,
  describeLinkProblem,
  displayPath,
  type LinkFinding,
  Outlines,
  resolveLink,
} from "../markdown/links.ts";
import type { RepoFiles } from "./files.ts";

export type DocLinkFinding = LinkFinding & {
  /** Path from the repo root, with forward slashes. */
  file: string;
  /** The line the link is on, counted from 1. */
  line: number;
  /** The link's URL as written. */
  link: string;
};

/**
 * Checks every relative link in every committed doc under `root`. A link must
 * reach a file git tracks, or a folder holding one, so it resolves in every
 * clone. An anchor into a Markdown file must match a heading's GitHub slug,
 * and Obsidian must resolve it to the same heading. External URLs aren't
 * fetched.
 */
export async function checkDocLinks(
  root: string,
  { docs, targets }: RepoFiles,
): Promise<DocLinkFinding[]> {
  const outlines = new Outlines();
  const findings: DocLinkFinding[] = [];
  for (const doc of docs) {
    const file = resolve(root, doc);
    for (const { url, line } of (await outlines.get(file)).links) {
      const at = { file: doc, line, link: url };
      const link = resolveLink(file, url);
      if (link === undefined) continue;
      if (link !== "malformed") {
        const target = displayPath(root, link.target);
        if (!targets.has(target)) {
          findings.push({
            rule: "relative-link",
            ...at,
            message: `No file at ${target} that git tracks`,
          });
          continue;
        }
      }
      const problem = await checkLink(file, url, outlines);
      if (problem !== undefined)
        findings.push({ ...at, ...describeLinkProblem(root, problem) });
    }
  }
  return findings;
}

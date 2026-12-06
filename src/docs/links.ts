import { resolve } from "node:path";
import {
  checkLink,
  describeLinkProblem,
  displayPath,
  type LinkFinding,
  Outlines,
  resolveLink,
} from "../markdown/links.ts";
import { type RepoFiles, researchFolder } from "./files.ts";

/** The research wiki's rules file, which git tracks. */
const researchRulesFile = "docs/research/AGENTS.md";

export type DocLinkFinding = LinkFinding & {
  /** Path from the repo root, with forward slashes. */
  file: string;
  /** The line the link is on, counted from 1. */
  line: number;
  /** The link's URL as written. */
  link: string;
};

/**
 * Checks every relative link in every Markdown file git tracks under `root`,
 * leaving out research-wiki content but keeping its rules file. A link must
 * reach a file, or a folder holding one, that git doesn't ignore, so it
 * resolves in every clone. An anchor into a Markdown file must match a
 * heading's GitHub slug, and Obsidian must resolve it to the same heading.
 * External URLs aren't fetched.
 */
export async function checkDocLinks(
  root: string,
  { tracked, present }: RepoFiles,
): Promise<DocLinkFinding[]> {
  const docs = tracked
    .filter((path) => path.endsWith(".md"))
    .filter(
      (path) => !path.startsWith(researchFolder) || path === researchRulesFile,
    );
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
        if (!present.has(target)) {
          findings.push({
            rule: "relative-link",
            ...at,
            message: `No file at ${target} that git tracks or would track`,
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

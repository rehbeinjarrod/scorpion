import { isAbsolute, relative } from "node:path";
import { checkLink, type Outlines, resolveLink } from "../markdown/links.ts";
import { displayPath, type Finding } from "./findings.ts";

/** The wiki file a committed doc may link to: its rules, which git tracks. */
const committedRulesFile = "AGENTS.md";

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
    const problem = await checkLink(file, url, outlines);
    if (problem === undefined) continue;
    const at = { file: from, line, link: url };
    switch (problem.kind) {
      case "malformed":
        findings.push({
          rule: "relative-link",
          ...at,
          message: "The link is not valid percent-encoding",
        });
        break;
      case "missing":
        findings.push({
          rule: missingRule,
          ...at,
          message:
            missingRule === "index-line"
              ? `The index lists ${displayPath(root, problem.target)}, which doesn't exist`
              : `No file at ${displayPath(root, problem.target)}`,
        });
        break;
      case "anchor":
        findings.push({
          rule: "anchor",
          ...at,
          message: `No heading in ${displayPath(root, problem.target)} has the GitHub anchor "#${problem.anchor}"`,
        });
        break;
      case "obsidian-anchor":
        findings.push({
          rule: "obsidian-anchor",
          ...at,
          message: `Obsidian doesn't resolve "#${problem.anchor}" to the heading "${problem.heading.text}" on line ${problem.heading.line}; link a heading whose GitHub and Obsidian anchors are the same, such as a single word`,
        });
        break;
    }
  }
  return findings;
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

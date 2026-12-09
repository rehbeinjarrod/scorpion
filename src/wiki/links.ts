import { isAbsolute, relative } from "node:path";
import {
  checkLink,
  describeLinkProblem,
  type LinkProblem,
  type Outlines,
  resolveLink,
} from "../markdown/links.ts";
import { displayPath, type Finding, type LinkRule } from "./findings.ts";

const committedRulesFile = "AGENTS.md";

export async function checkLinks(
  root: string,
  file: string,
  outlines: Outlines,
): Promise<Finding[]> {
  return linkFindings(root, file, outlines, describeLinkProblem);
}

export async function checkIndexLinks(
  root: string,
  index: string,
  outlines: Outlines,
): Promise<Finding[]> {
  return linkFindings(root, index, outlines, (root, problem) =>
    problem.kind === "missing"
      ? {
          rule: "index-line",
          message: `The index lists ${displayPath(root, problem.target)}, which doesn't exist`,
        }
      : describeLinkProblem(root, problem),
  );
}

async function linkFindings(
  root: string,
  file: string,
  outlines: Outlines,
  describe: (
    root: string,
    problem: LinkProblem,
  ) => { rule: LinkRule; message: string },
): Promise<Finding[]> {
  const findings: Finding[] = [];
  for (const { url, line } of (await outlines.get(file)).links) {
    const problem = await checkLink(file, url, outlines);
    if (problem === undefined) continue;
    const { rule, message } = describe(root, problem);
    findings.push({
      rule,
      file: displayPath(root, file),
      line,
      link: url,
      message,
    });
  }
  return findings;
}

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

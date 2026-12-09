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
  file: string;
  line: number;
  link: string;
};

export async function checkDocLinks(
  root: string,
  { committedDocs, trackedFilesAndFolders }: RepoFiles,
): Promise<DocLinkFinding[]> {
  const outlines = new Outlines();
  const findings: DocLinkFinding[] = [];
  for (const doc of committedDocs) {
    const file = resolve(root, doc);
    for (const { url, line } of (await outlines.get(file)).links) {
      const at = { file: doc, line, link: url };
      const link = resolveLink(file, url);
      if (link.kind === "relative") {
        const target = displayPath(root, link.target);
        if (!trackedFilesAndFolders.has(target)) {
          findings.push({
            rule: "relative-link",
            ...at,
            message: `No file at ${target} that git tracks, so a clone wouldn't have it: link a committed file or an external URL`,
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

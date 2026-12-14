import { GitError } from "../git/run.ts";
import { listFiles } from "./files.ts";
import {
  checkDocFrontMatter,
  type FrontMatterFinding,
} from "./front-matter.ts";
import { checkDocLinks, type DocLinkFinding } from "./links.ts";
import { checkDocNames, type DocNameFinding } from "./names.ts";
import { checkRecordLinks, type RecordLinkFinding } from "./records.ts";
import { checkWikilinks, type WikilinkFinding } from "./wikilinks.ts";

export type Finding =
  | DocLinkFinding
  | WikilinkFinding
  | DocNameFinding
  | FrontMatterFinding
  | RecordLinkFinding;

export type DocsInput = {
  args: readonly string[];
  repoRoot: string;
  childEnv?: NodeJS.ProcessEnv;
};

export type DocsOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: docs check

check: checks every relative link in every Markdown file git tracks, leaving
out research-wiki content but keeping docs/research/AGENTS.md. Each link must
reach a file git tracks, staged ones included, or a folder holding one, and
each heading anchor a heading in the file it names, by the GitHub slug, which
Obsidian must resolve to the same heading. External URLs aren't fetched.
In the same files, reports a wikilink or embed whose target names one of them,
by file name or path, with or without .md, outside code spans and code blocks.
Each file's own name, but not its folders', must be kebab-case, or AGENTS.md,
CLAUDE.md, CONTEXT.md, README.md or SKILL.md in exactly that case.
Also checks the front matter of every Markdown file git tracks under docs/,
leaving out AGENTS.md files, docs/templates/ and docs/research/: an ADR against
the ADR schema, a landed spec against the spec schema, a feature's file in
docs/guides/reference/features/ against the feature schema, a business rule in
docs/requirements/business-rules/ against the business-rule schema, any other
file in docs/requirements/ against the requirement schema, and any other doc
against the common doc schema. An ADR's spec, when a path, must reach a landed
spec git tracks. A requirement or business rule must be named NNNN-<slug>.md,
with REQ-NNNN or BR-NNNN in its id.
Each link in a requirement's or business rule's front matter must reach a file
git tracks, of the right kind: derives-from a requirement or ADR, depends-on a
requirement, rules a business rule, and superseded-by another record of the
same kind. depends-on must form no cycle, and a constraint must name a
business rule in rules or an ADR in derives-from. Neither record may link to a
spec, in front matter or body: a landed spec in docs/specs/, or an issue that
a landed spec or an ADR names as its spec. Each link in a landed spec's
requirements must reach a requirement git tracks.
Prints JSON findings and exits 1 when there are any; exits 2 when git fails.
`;

export async function runDocs(input: DocsInput): Promise<DocsOutput> {
  if (input.args.includes("--help"))
    return { exitCode: 0, stdout: usage, stderr: "" };
  if (input.args.length !== 1 || input.args[0] !== "check") {
    return { exitCode: 2, stdout: "", stderr: usage };
  }
  try {
    const files = await listFiles(
      input.repoRoot,
      input.childEnv ?? process.env,
    );
    const findings: Finding[] = [
      ...(await checkDocLinks(input.repoRoot, files)),
      ...(await checkWikilinks(input.repoRoot, files)),
      ...checkDocNames(files),
      ...(await checkDocFrontMatter(input.repoRoot, files)),
      ...(await checkRecordLinks(input.repoRoot, files)),
    ];
    return {
      exitCode: findings.length > 0 ? 1 : 0,
      stdout: `${JSON.stringify({ findings }, null, 2)}\n`,
      stderr: "",
    };
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return { exitCode: 2, stdout: "", stderr: `${error.message}\n` };
  }
}

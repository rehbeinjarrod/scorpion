import { GitError, listFiles } from "./files.ts";
import {
  checkDocFrontMatter,
  type FrontMatterFinding,
} from "./front-matter.ts";
import { checkDocLinks, type DocLinkFinding } from "./links.ts";

export type Finding = DocLinkFinding | FrontMatterFinding;

export type DocsInput = {
  /** Arguments after the command name, e.g. `["check"]`. */
  args: readonly string[];
  /** The repo root: git lists the docs from here. */
  cwd: string;
  /** The environment git runs in; defaults to `process.env`. */
  env?: NodeJS.ProcessEnv;
};

export type DocsOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: docs check

check: checks every relative link in every Markdown file git tracks, leaving
out research-wiki content but keeping docs/research/AGENTS.md. Each link must
reach a file, or a folder holding one, that git doesn't ignore, and each
heading anchor a heading in the file it names, by the GitHub slug, which
Obsidian must resolve to the same heading. External URLs aren't fetched.
Also checks the front matter of every Markdown file git tracks under docs/,
leaving out AGENTS.md files, docs/templates/ and docs/research/: an ADR against
the ADR schema, a landed spec against the spec schema, any other doc against
the common doc schema. An ADR's spec, when a path, must reach a landed spec.
Prints JSON findings and exits 1 when there are any; exits 2 when git fails.
`;

/**
 * The docs command's entry point. The CLI and tests call this, so it never
 * touches process state: output and the exit code are returned.
 */
export async function runDocs(input: DocsInput): Promise<DocsOutput> {
  if (input.args.length !== 1 || input.args[0] !== "check") {
    return { exitCode: 2, stdout: "", stderr: usage };
  }
  try {
    const files = await listFiles(input.cwd, input.env ?? process.env);
    const findings: Finding[] = [
      ...(await checkDocLinks(input.cwd, files)),
      ...(await checkDocFrontMatter(input.cwd, files)),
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

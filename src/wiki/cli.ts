import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import type { Finding } from "./findings.ts";
import { fixWiki } from "./fix.ts";
import { lintWiki } from "./lint.ts";

export type WikiInput = {
  /** Arguments after the command name, e.g. `["lint"]`. */
  args: readonly string[];
  /** The working folder relative paths resolve against. */
  cwd: string;
  /** Standard input, for modes that read it. */
  stdin?: string;
};

export type WikiOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

/** Where the research wiki lives, relative to the repo root. */
export const defaultWikiPath = "docs/research";

const usage = `Usage: wiki <command> [options]

Commands:
  lint [--wiki <dir>] [--fix]
                        Check the research wiki. Prints JSON findings and
                        exits 1 when there are any. With --fix, first adds
                        missing index lines and repoints broken links that
                        have exactly one match, then prints what it fixed
                        and what remains.
`;

/**
 * The wiki command's entry point. The CLI, hooks and tests all call this, so
 * it never touches process state: output and the exit code are returned.
 */
export async function runWiki(input: WikiInput): Promise<WikiOutput> {
  const [command, ...rest] = input.args;
  switch (command) {
    case "lint":
      return lint(rest, input.cwd);
    default:
      return { exitCode: 2, stdout: "", stderr: usage };
  }
}

async function lint(args: string[], cwd: string): Promise<WikiOutput> {
  let wiki: string;
  let fix: boolean;
  try {
    const { values } = parseArgs({
      args,
      options: {
        wiki: { type: "string", default: defaultWikiPath },
        fix: { type: "boolean", default: false },
      },
    });
    wiki = resolve(cwd, values.wiki);
    fix = values.fix;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, stdout: "", stderr: `${reason}\n\n${usage}` };
  }
  if (!(await isDirectory(wiki))) {
    return {
      exitCode: 0,
      stdout: "",
      stderr: `No research wiki at ${wiki}; nothing to lint.\n`,
    };
  }
  let findings = await lintWiki(wiki, cwd);
  let report: { fixed?: Finding[]; findings: Finding[] } = { findings };
  if (fix) {
    const fixed = await fixWiki(wiki, findings);
    if (fixed.length > 0) findings = await lintWiki(wiki, cwd);
    report = { fixed, findings };
  }
  return {
    exitCode: findings.length > 0 ? 1 : 0,
    stdout: `${JSON.stringify(report, null, 2)}\n`,
    stderr: "",
  };
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

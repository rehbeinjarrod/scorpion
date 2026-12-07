import { parseArgs } from "node:util";
import { GitError } from "../git/run.ts";
import { checkHistory } from "./check.ts";

export type HistoryInput = {
  /** Arguments after the command name, e.g. `["check", "--base", "main"]`. */
  args: readonly string[];
  /** The repo root. */
  cwd: string;
  /** The environment git runs in; defaults to `process.env`. */
  env?: NodeJS.ProcessEnv;
};

export type HistoryOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: history check --base <ref>

check: compares HEAD with its merge base with <ref> and reports each forbidden
change. An ADR may make only the moves its lifecycle allows: accepting one may
change only its status and spec lines, and superseding one only its status line.
An accepted, rejected or superseded ADR, or a landed spec, may otherwise change
only its links' targets, and may not be renamed or deleted. A change under
plugin/, other than in plugin/evals/, needs a higher version in
plugin/.claude-plugin/plugin.json.
Prints JSON findings and exits 1 when there are any; exits 2 when git fails,
e.g. on an unknown ref.
`;

/**
 * The history command's entry point. The CLI and tests call this, so it never
 * touches process state: output and the exit code are returned.
 */
export async function runHistory(input: HistoryInput): Promise<HistoryOutput> {
  const [command, ...args] = input.args;
  if (command !== "check") return { exitCode: 2, stdout: "", stderr: usage };
  let base: string | undefined;
  try {
    base = parseArgs({ args, options: { base: { type: "string" } } }).values
      .base;
  } catch (error) {
    return usageError(error instanceof Error ? error.message : String(error));
  }
  if (base === undefined) return usageError("check needs --base <ref>");
  try {
    const findings = await checkHistory(
      input.cwd,
      base,
      input.env ?? process.env,
    );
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

function usageError(reason: string): HistoryOutput {
  return { exitCode: 2, stdout: "", stderr: `${reason}\n\n${usage}` };
}

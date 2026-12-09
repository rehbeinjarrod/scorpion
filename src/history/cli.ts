import { parseArgs } from "node:util";
import { GitError } from "../git/run.ts";
import { checkHistory } from "./check.ts";

export type HistoryInput = {
  args: readonly string[];
  repoRoot: string;
  childEnv?: NodeJS.ProcessEnv;
};

export type HistoryOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: history check --base <ref>

check: compares HEAD with its merge base with <ref> and reports each forbidden
change. An ADR may make only the moves its lifecycle allows, as its transition
table in src/history/moves.ts lists them: accepting one may change only its
status and spec lines, and superseding one only its status line.
An accepted, rejected or superseded ADR, or a landed spec, may otherwise change
only its links' targets, and may not be renamed or deleted. A change under
plugin/, other than in plugin/evals/, needs a higher version in
plugin/.claude-plugin/plugin.json.
Prints JSON findings and exits 1 when there are any; exits 2 when git fails,
e.g. on an unknown ref.
Not a step of check: CI runs it with --base origin/main on every PR.
`;

export async function runHistory(input: HistoryInput): Promise<HistoryOutput> {
  if (input.args.includes("--help"))
    return { exitCode: 0, stdout: usage, stderr: "" };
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
      input.repoRoot,
      base,
      input.childEnv ?? process.env,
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

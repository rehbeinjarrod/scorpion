import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { pushRefusal } from "./push-guard.ts";

export type Step = {
  /** The name the summary gives the step. */
  name: string;
  command: string;
  args: readonly string[];
};

export type CheckInput = {
  /** Arguments after the command name; none runs the check, `hook stop` the Stop hook, `hook push` the push guard. */
  args: readonly string[];
  /** The working folder each step runs in. */
  cwd: string;
  /** The steps to run, in order. The repo script passes `checkSteps`. */
  steps: readonly Step[];
  /** The hook's JSON from Claude Code. Only `hook push` reads it. */
  stdin?: string;
};

export type CheckOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

/**
 * What `npm run check` runs. Wiki lint is left out because the research wiki
 * is local-only, so the answer would differ between clones; build is left out
 * because it rewrites committed files, and `check:generated` already proves
 * them fresh.
 */
export const checkSteps: readonly Step[] = [
  { name: "typecheck", command: "npm", args: ["run", "typecheck"] },
  { name: "lint", command: "npm", args: ["run", "lint"] },
  { name: "test", command: "npm", args: ["test"] },
  { name: "check:generated", command: "npm", args: ["run", "check:generated"] },
  { name: "check:plugin", command: "npm", args: ["run", "check:plugin"] },
  {
    name: "specs check",
    command: "npm",
    args: ["run", "specs", "--", "check"],
  },
  {
    name: "docs check",
    command: "npm",
    args: ["run", "docs", "--", "check"],
  },
];

const usage = `Usage: check
       check hook stop
       check hook push

check: runs every step in order, each with its output captured, and never
stops at a failure: typecheck, lint, test, check:generated, check:plugin,
specs check and docs check.
Prints each step's output, then a summary line per step. Exits 1 when any
step failed, 0 when none did. Changes no file.

check hook stop: the repo's Claude Code Stop hook. Silent when the tree is
clean and not ahead of its upstream, or of origin/main with no upstream.
Otherwise blocks when node_modules is missing, or runs the same steps and
blocks when any failed. Always exits 0.

check hook push: the repo's Claude Code PreToolUse hook on Bash. Reads the
hook's JSON on stdin and refuses a git push that skips the pre-push hook, with
--no-verify or -c core.hooksPath. Otherwise silent, also on input it can't
read. Runs no step. Always exits 0.
`;

/** About 4 KB: the most a block reason carries. */
const reasonCap = 4000;

/**
 * The check command's entry point. The CLI and tests call this, so it never
 * touches process state: output and the exit code are returned.
 */
export async function runCheck(input: CheckInput): Promise<CheckOutput> {
  const [first, second, ...rest] = input.args;
  if (first === undefined) return check(input);
  if (first === "hook" && second === "stop" && rest.length === 0)
    return hookStop(input);
  if (first === "hook" && second === "push" && rest.length === 0)
    return hookPush(input);
  return { exitCode: 2, stdout: "", stderr: usage };
}

type StepResult = { name: string; passed: boolean; output: string };

async function runSteps(
  steps: readonly Step[],
  cwd: string,
): Promise<StepResult[]> {
  const results: StepResult[] = [];
  for (const step of steps)
    results.push({ name: step.name, ...(await runStep(step, cwd)) });
  return results;
}

async function check(input: CheckInput): Promise<CheckOutput> {
  const results = await runSteps(input.steps, input.cwd);
  let stdout = "";
  for (const { name, output } of results) {
    stdout += `== ${name} ==\n${output}`;
    if (!output.endsWith("\n")) stdout += "\n";
    stdout += "\n";
  }
  stdout += "Summary\n";
  for (const { name, passed } of results)
    stdout += `${passed ? "pass" : "FAIL"}  ${name}\n`;
  return {
    exitCode: results.every((r) => r.passed) ? 0 : 1,
    stdout,
    stderr: "",
  };
}

/**
 * The Stop hook. It blocks with JSON and exit 0, because Claude Code reads a
 * blank-stdout exit 2 unreliably. It blocks every red result, whatever
 * `stop_hook_active` says: Claude Code's own cap on consecutive blocks ends a
 * stuck turn.
 */
async function hookStop(input: CheckInput): Promise<CheckOutput> {
  const silent = { exitCode: 0, stdout: "", stderr: "" };
  if (!hasUnfinishedWork(input.cwd)) return silent;
  if (!existsSync(join(input.cwd, "node_modules")))
    return blockWith(
      "node_modules is missing, so npm run check can't run. Run `npm ci`, then finish your turn again.",
    );
  const failed = (await runSteps(input.steps, input.cwd)).filter(
    (r) => !r.passed,
  );
  if (failed.length === 0) return silent;
  return blockWith(redReason(failed));
}

function blockWith(reason: string): CheckOutput {
  return {
    exitCode: 0,
    stdout: `${JSON.stringify({ decision: "block", reason })}\n`,
    stderr: "",
  };
}

/**
 * The push guard. It denies with JSON and exit 0, and is silent otherwise, so
 * Claude Code's own permission rules still decide every other command.
 */
function hookPush(input: CheckInput): CheckOutput {
  const reason = pushRefusal(input.stdin ?? "");
  if (reason === undefined) return { exitCode: 0, stdout: "", stderr: "" };
  const output = {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  };
  return { exitCode: 0, stdout: `${JSON.stringify(output)}\n`, stderr: "" };
}

/**
 * Whether the tree has uncommitted or untracked changes, or commits ahead of
 * its upstream, or of origin/main with no upstream. When git can't answer,
 * the work counts as unfinished, so the check runs.
 */
function hasUnfinishedWork(cwd: string): boolean {
  const status = git(cwd, ["status", "--porcelain"]);
  if (status === undefined || status !== "") return true;
  const ahead =
    git(cwd, ["rev-list", "--count", "@{upstream}..HEAD"]) ??
    git(cwd, ["rev-list", "--count", "origin/main..HEAD"]);
  return ahead === undefined || Number(ahead) > 0;
}

/** Runs git in `cwd`: its trimmed stdout, or undefined when it failed. */
function git(cwd: string, args: string[]): string | undefined {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : undefined;
}

/**
 * Names each failed step with the tail of its output, sharing the cap
 * evenly between them.
 */
function redReason(failed: readonly StepResult[]): string {
  const head = `npm run check failed: ${failed.map((r) => r.name).join(", ")}. Fix them before ending your turn. The tail of each failed step's output:\n`;
  const sections = failed.map((r) => `\n== ${r.name} ==\n`);
  const room =
    reasonCap - Buffer.byteLength(head) - Buffer.byteLength(sections.join(""));
  const share = Math.max(0, Math.floor(room / failed.length));
  return (
    head +
    failed
      .map((r, i) => `${sections[i]}${tail(r.output.trimEnd(), share)}`)
      .join("")
  );
}

/** The last `max` bytes of `text`, cut at a line start when one is in reach. */
function tail(text: string, max: number): string {
  const bytes = Buffer.from(text, "utf8");
  if (bytes.length <= max) return text;
  const marker = "…\n";
  const kept = bytes
    .subarray(bytes.length - Math.max(0, max - Buffer.byteLength(marker)))
    .toString("utf8")
    .replace(/^\uFFFD+/, "");
  const lineStart = kept.indexOf("\n");
  const cut =
    lineStart >= 0 && lineStart < kept.length - 1
      ? kept.slice(lineStart + 1)
      : kept;
  return `${marker}${cut}`;
}

/** Runs one step, its stdout and stderr captured together in arrival order. */
function runStep(
  step: Step,
  cwd: string,
): Promise<{ passed: boolean; output: string }> {
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    const child = spawn(step.command, step.args, {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk));
    const output = () => Buffer.concat(chunks).toString("utf8");
    child.on("error", (error) =>
      resolve({ passed: false, output: `${output()}${error.message}\n` }),
    );
    child.on("close", (code) =>
      resolve({ passed: code === 0, output: output() }),
    );
  });
}

import { type ChildProcessByStdio, spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Readable } from "node:stream";
import { setTimeout as sleep } from "node:timers/promises";
import { refusalOfGeneratedEdit } from "./generated-guard.ts";
import { judgePush } from "./push-guard.ts";
import { reminderOnCodeReview } from "./review-reminder.ts";

export type Step = {
  name: string;
  command: string;
  args: readonly string[];
};

export type CheckInput = {
  args: readonly string[];
  repoRoot: string;
  steps: readonly Step[];
  stdin?: string;
  stopLimitMs?: number;
};

export type CheckOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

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
  {
    name: "evals check",
    command: "npm",
    args: ["run", "evals", "--", "check"],
  },
];

const stopSignals = ["SIGHUP", "SIGINT", "SIGTERM"] as const;

const settingsStopLimitMs = 300_000;
const defaultStopLimitMs = settingsStopLimitMs - 15_000;
const cleanUpLimitMs = 8_000;

const usage = `Usage: check
       check hook stop
       check hook push
       check hook generated
       check hook review

check: runs every step in order, each with its output captured, and never
stops at a failure: typecheck, lint, test, check:generated, check:plugin,
specs check, docs check and evals check.
Prints each step's output, then a summary line per step. Exits 1 when any step
failed, 0 when none did. Changes no file in the tree, so it leaves out build.
Gives the same answer in every clone, so it leaves out wiki lint, whose wiki
is local only. CI runs it too, and so does .githooks/pre-push, which aborts a
push while it fails.
When every step passes on a clean tree, records the commit in the checkout's
own git folder, for check hook stop alone to read. There is one record: the
next pass replaces it, and a red run on the same clean commit removes it.

check hook stop: the repo's Claude Code Stop hook. Silent when the tree is
clean and not ahead of its upstream, or of origin/main with no upstream, and
when it is clean and at the commit check last recorded as passing. Otherwise
blocks when node_modules is missing, or runs the same steps, records the result
as check does, and blocks when any failed. The repo's settings give it
${settingsStopLimitMs / 1000} seconds. It stops its own run after ${defaultStopLimitMs / 1000} seconds, ends the steps it
started, records no pass, and blocks naming the steps that hadn't finished.
Always exits 0, unless SIGHUP, SIGINT or SIGTERM stops it, when it ends its
step first. It ends a step with SIGTERM, so npm test removes its temporary
folder, and kills what is still running ${cleanUpLimitMs / 1000} seconds later.

check hook push: the repo's Claude Code PreToolUse hook on Bash. Reads the
hook's JSON on stdin and refuses a git push that skips the pre-push hook, with
--no-verify or -c core.hooksPath. Otherwise silent, also on input it can't
read. Runs no step. Always exits 0.

check hook generated: the repo's Claude Code PreToolUse hook on Edit and Write
in schemas/ and plugin/dist/. Reads the hook's JSON on stdin and refuses an
edit to a file in either folder, by absolute or relative path, saying where its
source is and to run npm run build. Otherwise silent, also on input it can't
read. check:generated stays the enforcer. Runs no step. Always exits 0.

check hook review: the repo's Claude Code hook for the code-review skill, on
PostToolUse for a Skill tool call and on UserPromptExpansion for the typed
command. Reads the hook's JSON on stdin and, when the skill is code-review,
alone or from any plugin, reminds an agent building a ticket to call
finish-build once it has acted on the review. Otherwise silent, also on input
it can't read. It only adds text: it blocks nothing and calls no skill. Runs no
step. Always exits 0.
`;

const reasonMaxBytes = 4000;

export function hookReadsStdin(args: readonly string[]): boolean {
  return (
    args[0] === "hook" &&
    (args[1] === "push" || args[1] === "generated" || args[1] === "review") &&
    !args.includes("--help")
  );
}

export async function runCheck(input: CheckInput): Promise<CheckOutput> {
  if (input.args.includes("--help"))
    return { exitCode: 0, stdout: usage, stderr: "" };
  const [first, second, ...rest] = input.args;
  if (first === undefined) return check(input);
  if (first === "hook" && second === "stop" && rest.length === 0)
    return hookStop(input);
  if (first === "hook" && second === "push" && rest.length === 0)
    return hookPush(input);
  if (first === "hook" && second === "generated" && rest.length === 0)
    return hookGenerated(input);
  if (first === "hook" && second === "review" && rest.length === 0)
    return hookReview(input);
  return { exitCode: 2, stdout: "", stderr: usage };
}

type StepResult = {
  name: string;
  passed: boolean;
  finished: boolean;
  output: string;
  stoppedBy?: NodeJS.Signals | undefined;
};

async function runSteps(
  steps: readonly Step[],
  cwd: string,
  timeLimit?: AbortSignal,
): Promise<StepResult[]> {
  const commit = cleanCommit(cwd);
  if (commit !== undefined) clearRecordOf(cwd, commit);
  const results: StepResult[] = [];
  for (const step of steps) {
    results.push({ name: step.name, ...(await runStep(step, cwd, timeLimit)) });
    if (results.at(-1)?.stoppedBy) break;
  }
  if (
    commit !== undefined &&
    results.every(({ passed }) => passed) &&
    commit === cleanCommit(cwd)
  )
    recordPass(cwd, commit);
  return results;
}

async function check(input: CheckInput): Promise<CheckOutput> {
  const results = await runSteps(input.steps, input.repoRoot);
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
 * It blocks with JSON and exit 0, because Claude Code reads a blank-stdout
 * exit 2 unreliably. It blocks every red result, whatever `stop_hook_active`
 * says: Claude Code's own cap on consecutive blocks ends a stuck turn.
 */
async function hookStop(input: CheckInput): Promise<CheckOutput> {
  const silent = { exitCode: 0, stdout: "", stderr: "" };
  if (gitConfirmsCleanAndPushed(input.repoRoot)) return silent;
  if (isAtPassedCommit(input.repoRoot)) return silent;
  if (!existsSync(join(input.repoRoot, "node_modules")))
    return blockWith(
      "node_modules is missing, so npm run check can't run. Run `npm ci`, then finish your turn again.",
    );
  const limitMs = input.stopLimitMs ?? defaultStopLimitMs;
  const results = await runSteps(
    input.steps,
    input.repoRoot,
    AbortSignal.timeout(limitMs),
  );
  const stoppedBy = results.at(-1)?.stoppedBy;
  if (stoppedBy) {
    process.kill(process.pid, stoppedBy);
    return silent;
  }
  const unfinished = results.filter((r) => !r.finished);
  const failed = results.filter((r) => r.finished && !r.passed);
  if (unfinished.length > 0)
    return blockWith(timedOutReason(limitMs, unfinished, failed));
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

function hookPush(input: CheckInput): CheckOutput {
  const verdict = judgePush(input.stdin ?? "");
  return denyWhenRefused(verdict.refused ? verdict.reason : undefined);
}

function hookGenerated(input: CheckInput): CheckOutput {
  return denyWhenRefused(
    refusalOfGeneratedEdit(input.stdin ?? "", input.repoRoot),
  );
}

function hookReview(input: CheckInput): CheckOutput {
  const reminder = reminderOnCodeReview(input.stdin ?? "");
  if (reminder === undefined) return { exitCode: 0, stdout: "", stderr: "" };
  const output = {
    hookSpecificOutput: {
      hookEventName: reminder.event,
      additionalContext: reminder.text,
    },
  };
  return { exitCode: 0, stdout: `${JSON.stringify(output)}\n`, stderr: "" };
}

/**
 * It denies with JSON and exit 0, and is silent otherwise, so Claude Code's own
 * permission rules still decide every other tool call.
 */
function denyWhenRefused(reason: string | undefined): CheckOutput {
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

function gitConfirmsCleanAndPushed(cwd: string): boolean {
  if (git(cwd, ["status", "--porcelain"]) !== "") return false;
  const ahead =
    git(cwd, ["rev-list", "--count", "@{upstream}..HEAD"]) ??
    git(cwd, ["rev-list", "--count", "origin/main..HEAD"]);
  return ahead === "0";
}

function isAtPassedCommit(cwd: string): boolean {
  const commit = cleanCommit(cwd);
  return commit !== undefined && commit === recordedCommit(cwd);
}

function cleanCommit(cwd: string): string | undefined {
  const status = git(cwd, [
    "status",
    "--porcelain=v2",
    "--branch",
    "--untracked-files=normal",
  ]);
  return /^# branch\.oid ([0-9a-f]+)(?:\n#.*)*$/.exec(status ?? "")?.[1];
}

function recordedCommit(cwd: string): string | undefined {
  const path = recordPath(cwd);
  return existsSync(path) ? readFileSync(path, "utf8") : undefined;
}

function clearRecordOf(cwd: string, commit: string): void {
  if (recordedCommit(cwd) === commit) writeFileSync(recordPath(cwd), "");
}

function recordPass(cwd: string, commit: string): void {
  try {
    writeFileSync(recordPath(cwd), commit);
  } catch {
    return;
  }
}

function recordPath(cwd: string): string {
  const gitFolder = git(cwd, ["rev-parse", "--absolute-git-dir"]);
  if (gitFolder === undefined) throw new Error(`${cwd} has no git folder`);
  return join(gitFolder, "scorpion-check-passed");
}

function git(cwd: string, args: string[]): string | undefined {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : undefined;
}

function timedOutReason(
  limitMs: number,
  unfinished: readonly StepResult[],
  failed: readonly StepResult[],
): string {
  const timedOut = `npm run check timed out after ${limitMs / 1000} seconds, before these steps finished: ${unfinished.map((r) => r.name).join(", ")}. Run \`npm run check\` yourself and fix what fails, then finish your turn again.`;
  return failed.length === 0 ? timedOut : redReason(failed, `${timedOut}\n\n`);
}

function redReason(failed: readonly StepResult[], opening = ""): string {
  const head = `${opening}npm run check failed: ${failed.map((r) => r.name).join(", ")}. Fix them before ending your turn. The tail of each failed step's output:\n`;
  const sections = failed.map((r) => `\n== ${r.name} ==\n`);
  const room =
    reasonMaxBytes -
    Buffer.byteLength(head) -
    Buffer.byteLength(sections.join(""));
  const share = Math.max(0, Math.floor(room / failed.length));
  return (
    head +
    failed
      .map((r, i) => `${sections[i]}${tail(r.output.trimEnd(), share)}`)
      .join("")
  );
}

function tail(text: string, max: number): string {
  const bytes = Buffer.from(text);
  if (bytes.length <= max) return text;
  const marker = "…\n";
  const kept = bytes
    .subarray(bytes.length - Math.max(0, max - Buffer.byteLength(marker)))
    .toString("utf8")
    .replace(/^\uFFFD+/, "");
  return `${marker}${kept.slice(kept.indexOf("\n") + 1)}`;
}

function runStep(
  step: Step,
  cwd: string,
  timeLimit?: AbortSignal,
): Promise<Omit<StepResult, "name">> {
  const unfinished = { passed: false, finished: false, output: "" };
  if (timeLimit?.aborted) return Promise.resolve(unfinished);
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    const child = spawn(step.command, step.args, {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      detached: timeLimit !== undefined,
    });
    let ending: Promise<void> | undefined;
    let stoppedBy: NodeJS.Signals | undefined;
    const stop = () => {
      ending ??= endStep(child);
    };
    const stopWithHook = (signal: NodeJS.Signals) => {
      stoppedBy ??= signal;
      stop();
    };
    if (timeLimit !== undefined) {
      timeLimit.addEventListener("abort", stop);
      for (const signal of stopSignals) process.on(signal, stopWithHook);
    }
    const end = async (result: Omit<StepResult, "name">) => {
      await ending;
      timeLimit?.removeEventListener("abort", stop);
      for (const signal of stopSignals) process.off(signal, stopWithHook);
      resolve(ending === undefined ? result : { ...unfinished, stoppedBy });
    };
    child.stdout.on("data", (chunk: Buffer) => chunks.push(chunk));
    child.stderr.on("data", (chunk: Buffer) => chunks.push(chunk));
    const output = () => Buffer.concat(chunks).toString("utf8");
    child.on("error", (error) =>
      end({
        passed: false,
        finished: true,
        output: `${output()}${error.message}\n`,
      }),
    );
    child.on("close", (code) =>
      end({ passed: code === 0, finished: true, output: output() }),
    );
  });
}

async function endStep(
  child: ChildProcessByStdio<null, Readable, Readable>,
): Promise<void> {
  await endGroup(child.pid);
  child.stdout.destroy();
  child.stderr.destroy();
}

async function endGroup(leader: number | undefined): Promise<void> {
  if (leader === undefined) return;
  const deadline = Date.now() + cleanUpLimitMs;
  signalGroup(leader, "SIGTERM");
  while (Date.now() < deadline) {
    if (!signalGroup(leader, 0)) return;
    await sleep(50);
  }
  signalGroup(leader, "SIGKILL");
}

function signalGroup(leader: number, signal: NodeJS.Signals | 0): boolean {
  try {
    process.kill(-leader, signal);
    return true;
  } catch (error) {
    return !(
      error instanceof Error &&
      "code" in error &&
      error.code === "ESRCH"
    );
  }
}

import { spawn } from "node:child_process";

export type Step = {
  /** The name the summary gives the step. */
  name: string;
  command: string;
  args: readonly string[];
};

export type CheckInput = {
  /** Arguments after the command name; none runs the check. */
  args: readonly string[];
  /** The working folder each step runs in. */
  cwd: string;
  /** The steps to run, in order. The repo script passes `checkSteps`. */
  steps: readonly Step[];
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
  {
    name: "specs check",
    command: "npm",
    args: ["run", "specs", "--", "check"],
  },
];

const usage = `Usage: check

Runs every step in order, each with its output captured, and never stops at
a failure: typecheck, lint, test, check:generated and specs check. Prints
each step's output, then a summary line per step. Exits 1 when any step
failed, 0 when none did. Changes no file.
`;

/**
 * The check command's entry point. The CLI and tests call this, so it never
 * touches process state: output and the exit code are returned.
 */
export async function runCheck(input: CheckInput): Promise<CheckOutput> {
  if (input.args.length > 0) return { exitCode: 2, stdout: "", stderr: usage };

  const results: { name: string; passed: boolean }[] = [];
  let stdout = "";
  for (const step of input.steps) {
    const { passed, output } = await runStep(step, input.cwd);
    results.push({ name: step.name, passed });
    stdout += `== ${step.name} ==\n${output}`;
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

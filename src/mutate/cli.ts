import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { mergeBaseOf } from "../git/changes.ts";
import { withClone } from "../git/clone.ts";
import { GitError } from "../git/run.ts";
import { mutateChanged } from "./changed.ts";
import { changedInScope, scopeName, wholeScope } from "./scope.ts";
import { readFloor, runStryker, StrykerError } from "./stryker.ts";
import { listSurvivors, mutationScore } from "./survivors.ts";

export type MutateInput = {
  /** Arguments after the command name, e.g. `["--base", "origin/main"]`. */
  args: readonly string[];
  /** The repo root. */
  cwd: string;
  /** The environment git and the tests run in; defaults to `process.env`. */
  env?: NodeJS.ProcessEnv;
  /** Where the clone goes; defaults to the system temp folder. */
  tempFolder?: string;
};

export type MutateOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: mutate [--base <ref>]

Runs StrykerJS on ${scopeName}, and lists each survivor, a
change to the code that no test notices, with its file, line, original and
replacement. Its status is no-coverage when no test reaches it.
With --base, makes only the changes that start or end on a line changed since
the merge base with <ref>, uncommitted and untracked work included, and exits 0
whatever it finds. Without it, mutates everything in scope, and exits 1 when the score is below the floor:
thresholds.break in stryker.config.json.
Works in a throwaway clone holding the checkout's files as they stand, so the
checkout never changes. Prints JSON; exits 2 when git or StrykerJS fails, e.g.
because a test fails with nothing mutated.
`;

/**
 * The mutate command's entry point. The CLI and tests call this, so it never
 * touches process state: output and the exit code are returned.
 */
export async function runMutate(input: MutateInput): Promise<MutateOutput> {
  const { cwd, env = process.env, tempFolder = tmpdir() } = input;
  let base: string | undefined;
  try {
    const options = { base: { type: "string" } } as const;
    base = parseArgs({ args: [...input.args], options }).values.base;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return failure(`${reason}\n\n${usage}`);
  }
  try {
    const mergeBase =
      base === undefined ? undefined : await mergeBaseOf(cwd, base, env);
    return await withClone(cwd, env, tempFolder, async (clone) => {
      if (mergeBase === undefined) {
        const floor = await readFloor(clone);
        const report = await runStryker(clone, wholeScope);
        const score = mutationScore(report);
        const survivors = listSurvivors(report);
        return output({ score, floor, survivors }, score < floor ? 1 : 0);
      }
      const changed = await changedInScope(clone, mergeBase);
      if (changed.size === 0) {
        const message = `Nothing to mutate: no line in ${scopeName} changed since the merge base with ${base}`;
        return output({ message, survivors: [] }, 0);
      }
      const report = await mutateChanged(clone, changed);
      return output({ survivors: listSurvivors(report) }, 0);
    });
  } catch (error) {
    if (error instanceof GitError || error instanceof StrykerError)
      return failure(`${error.message}\n`);
    throw error;
  }
}

function output(result: object, exitCode: number): MutateOutput {
  const stdout = `${JSON.stringify(result, null, 2)}\n`;
  return { exitCode, stdout, stderr: "" };
}

function failure(stderr: string): MutateOutput {
  return { exitCode: 2, stdout: "", stderr };
}

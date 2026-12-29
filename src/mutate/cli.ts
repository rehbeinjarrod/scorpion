import { tmpdir } from "node:os";
import { parseArgs } from "node:util";
import { mergeBaseOf } from "../git/changes.ts";
import { CloneError, withClone } from "../git/clone.ts";
import { GitError } from "../git/run.ts";
import { mutateChanged } from "./changed.ts";
import { changedInScope, scopeName, wholeScope } from "./scope.ts";
import { readFloor, runStryker, StrykerError } from "./stryker.ts";
import { listSurvivors, mutationScore } from "./survivors.ts";

export type MutateInput = {
  args: readonly string[];
  repoRoot: string;
  childEnv?: NodeJS.ProcessEnv;
  tempFolder?: string;
};

export type MutateOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: mutate (--base <ref> | --all)

Runs StrykerJS on ${scopeName}, and lists each survivor, a
change to the code that no test notices, with its file, line, original and
replacement. Its status is no-coverage when no test reaches it.
With --base, makes only the changes that start or end on a line changed since
the merge base with <ref>, uncommitted and untracked work included, exits 0
whatever it finds, and says so when no such line is in scope. Runs only the test
files that can reach a changed file through their imports, and any whose imports
it can't follow. With --all, mutates everything in scope and runs every test
file, which takes hours (2.5 and 4 on a GitHub runner when measured), and exits
1 when the score is below the floor: thresholds.break in stryker.config.json.
Needs one of the two, and takes only one.
Works in a throwaway clone holding the checkout's files as they stand, so the
checkout never changes. Prints JSON; exits 2 when git or StrykerJS fails, e.g.
because a test fails with nothing mutated, or because the initial run of the
tests hits its limit: dryRunTimeoutMinutes in stryker.config.json.
Not a step of check: the weekly workflow runs it with --all.
`;

export async function runMutate(input: MutateInput): Promise<MutateOutput> {
  if (input.args.includes("--help"))
    return { exitCode: 0, stdout: usage, stderr: "" };
  const { repoRoot, childEnv = process.env, tempFolder = tmpdir() } = input;
  let base: string | undefined;
  let all: boolean | undefined;
  try {
    const options = {
      base: { type: "string" },
      all: { type: "boolean" },
    } as const;
    ({ base, all } = parseArgs({ args: [...input.args], options }).values);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return failure(`${reason}\n\n${usage}`);
  }
  if (base === undefined && !all)
    return failure(
      `mutate needs --base <ref>, or --all for the whole scope\n\n${usage}`,
    );
  if (base !== undefined && all)
    return failure(`mutate takes --base or --all, not both\n\n${usage}`);
  try {
    const mergeBase =
      base === undefined
        ? undefined
        : await mergeBaseOf(repoRoot, base, childEnv);
    return await withClone(repoRoot, childEnv, tempFolder, async (clone) => {
      if (mergeBase === undefined) {
        const floor = await readFloor(clone);
        const report = await runStryker(clone, wholeScope);
        const score = mutationScore(report);
        const survivors = listSurvivors(report);
        const belowFloor = score !== undefined && score < floor;
        return output(
          { score: score ?? null, floor, survivors },
          belowFloor ? 1 : 0,
        );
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
    if (
      error instanceof GitError ||
      error instanceof CloneError ||
      error instanceof StrykerError
    )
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

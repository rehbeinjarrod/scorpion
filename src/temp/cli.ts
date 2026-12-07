import { tmpdir } from "node:os";
import { sweepTemp } from "./sweep.ts";

export type TempInput = {
  /** Arguments after the command name, e.g. `["sweep"]`. */
  args: readonly string[];
  /** The folder to sweep; defaults to the system temp folder. */
  tempFolder?: string;
  /** The time a folder's age is taken at; defaults to the current time. */
  now?: Date;
  /** The user whose folders may go; defaults to the current user. */
  uid?: number;
};

export type TempOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: temp sweep

sweep: removes the scorpion-* folders a killed run of the tests, specs pinned
or mutate left in the system temp folder. Only folders directly in it,
owned by the current user and last modified at least an hour ago go; files,
symbolic links and everything else stay. Prints as JSON the folders removed and those it couldn't remove, each
with the reason, and exits 1 when there are any of those; a folder already
gone isn't one. Exits 2 when the temp folder can't be read.
`;

/**
 * The temp command's entry point. The CLI and tests call this, so it never
 * touches process state: output and the exit code are returned.
 */
export async function runTemp(input: TempInput): Promise<TempOutput> {
  if (input.args.length !== 1 || input.args[0] !== "sweep") {
    return { exitCode: 2, stdout: "", stderr: usage };
  }
  const uid = input.uid ?? process.getuid?.();
  if (uid === undefined) {
    return {
      exitCode: 2,
      stdout: "",
      stderr: "This system has no user ids, so no folder's owner is known\n",
    };
  }
  try {
    const result = await sweepTemp(
      input.tempFolder ?? tmpdir(),
      input.now ?? new Date(),
      uid,
    );
    return {
      exitCode: result.failed.length > 0 ? 1 : 0,
      stdout: `${JSON.stringify(result, null, 2)}\n`,
      stderr: "",
    };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, stdout: "", stderr: `${reason}\n` };
  }
}

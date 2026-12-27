import { tmpdir } from "node:os";
import { reasonOf } from "./errors.ts";
import { sweepTemp } from "./sweep.ts";

export type TempInput = {
  args: readonly string[];
  tempFolder?: string;
  now?: Date;
  uid?: number;
};

export type TempOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: temp sweep

sweep: removes the scorpion-* folders a killed run of the tests, specs
pinned, mutate or evals stale --base left in the system temp folder. Only
folders directly in it, owned by the current user and last modified at least
an hour ago go.

Also removes the workspaces evals scaffold laid anywhere under the temp
folder, once nothing in one has changed for an hour. It knows them by the
mark scaffold leaves, looks only in folders the current user owns, and passes
over a folder it can't read. One inside a scorpion-* folder goes only with
that folder. A folder inside one that can't be opened counts by its own last
change.

Once it has decided to remove a folder or workspace, and only then, it gives
the owner full permissions on the folders in it when one blocks the removal,
such as one claude plugin eval --keep-temp sealed. It changes only folders the
current user owns, and nothing through a symbolic link. A folder it decides to
leave keeps its permissions.

Files, symbolic links and everything else stay. Prints as JSON the folders
and workspaces removed and those it couldn't remove, each with the reason,
and exits 1 when there are any of those; one already gone isn't one. Exits 2
when the temp folder can't be read.
`;

export async function runTemp(input: TempInput): Promise<TempOutput> {
  if (input.args.includes("--help"))
    return { exitCode: 0, stdout: usage, stderr: "" };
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
    return { exitCode: 2, stdout: "", stderr: `${reasonOf(error)}\n` };
  }
}

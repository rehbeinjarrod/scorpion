import { statfs } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { evalFolderPrefix } from "../git/eval-folder.ts";
import { reasonOf } from "./errors.ts";
import { readSpace, type StatFileSystem } from "./space.ts";
import { sweepTemp } from "./sweep.ts";

export type TempInput = {
  args: readonly string[];
  tempFolder?: string;
  homeFolder?: string;
  now?: Date;
  uid?: number;
  statFileSystem?: StatFileSystem;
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
that folder.

Also removes the ${evalFolderPrefix}* folders a killed evals run left directly in
the home folder, once nothing in one has changed for an hour. Only folders the
current user owns go, and nothing else in the home folder is touched.

In a workspace or an eval folder, a folder that can't be opened counts by its
own last change.

Once it has decided to remove any of these, and only then, it gives the owner
full permissions on the folders in it when one blocks the removal, such as one claude plugin eval --keep-temp sealed. It changes only folders the
current user owns, and nothing through a symbolic link. A folder it decides to
leave keeps its permissions.

Files, symbolic links and everything else stay. Prints as JSON the full paths
of the folders and workspaces removed and those it couldn't remove, each with
the reason, and exits 1 when there are any of those; one already gone isn't
one. When the home folder can't be read, it sweeps the temp folder all the
same, and gives the reason under unread. Exits 2 when the temp folder can't be
read.

Under space it gives the used and total bytes of the file system holding the
temp folder, read after the sweep, and leaves them out when the system can't
give them. They are the file system's, not the current user's quota on it.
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
  const tempFolder = input.tempFolder ?? tmpdir();
  try {
    const swept = await sweepTemp(
      tempFolder,
      input.homeFolder ?? homedir(),
      input.now ?? new Date(),
      uid,
    );
    const space = await readSpace(tempFolder, input.statFileSystem ?? statfs);
    const result = { ...swept, space };
    return {
      exitCode: result.failed.length > 0 ? 1 : 0,
      stdout: `${JSON.stringify(result, null, 2)}\n`,
      stderr: "",
    };
  } catch (error) {
    return { exitCode: 2, stdout: "", stderr: `${reasonOf(error)}\n` };
  }
}

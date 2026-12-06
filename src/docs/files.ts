import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Room for a listing of every path in a large repo. */
const maxBuffer = 64 * 1024 * 1024;

/** The research wiki, local only but for its rules file. */
export const researchFolder = "docs/research/";

/** A repo's files as git sees them, as paths from the root. */
export type RepoFiles = {
  /** The files git tracks, sorted, less any deleted but not yet staged. */
  tracked: string[];
  /**
   * Those, every file git would track, and every folder holding one, the
   * root (`""`) among them: what a doc may point at.
   */
  present: ReadonlySet<string>;
};

/** Git failed, e.g. the folder isn't in a git repo. */
export class GitError extends Error {}

/** Lists the files under `root`. `env` is the environment git runs in. */
export async function listFiles(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<RepoFiles> {
  const deleted = new Set(await gitFiles(root, env, "--deleted"));
  const tracked = (await gitFiles(root, env, "--cached"))
    .filter((path) => !deleted.has(path))
    .sort();
  const present = new Set([
    ...tracked,
    ...(await gitFiles(root, env, "--others", "--exclude-standard")),
  ]);
  // Every folder holding such a file, the repo root ("") among them.
  for (const path of [...present]) {
    for (
      let at = path.lastIndexOf("/");
      at !== -1;
      at = path.lastIndexOf("/", at - 1)
    ) {
      present.add(path.slice(0, at));
    }
  }
  present.add("");
  return { tracked, present };
}

/** The paths `git ls-files` lists with `options`, from `root`. */
async function gitFiles(
  root: string,
  env: NodeJS.ProcessEnv,
  ...options: string[]
): Promise<string[]> {
  const args = ["ls-files", "-z", ...options];
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd: root,
      env,
      maxBuffer,
    });
    return stdout.split("\0").filter(Boolean);
  } catch (error) {
    const stderr =
      (error as { stderr?: string }).stderr?.trim() || String(error);
    throw new GitError(`git ${args.join(" ")} failed: ${stderr}`);
  }
}

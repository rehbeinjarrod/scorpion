import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Room for a listing of every path in a large repo. */
const maxBuffer = 64 * 1024 * 1024;

/** Git failed, e.g. the folder isn't in a git repo, or a ref is unknown. */
export class GitError extends Error {}

/**
 * Runs git in `cwd` with the environment `env`, and returns its stdout as
 * written. Throws a `GitError` when git fails.
 */
export async function runGit(
  cwd: string,
  env: NodeJS.ProcessEnv,
  ...args: string[]
): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd,
      env,
      maxBuffer,
    });
    return stdout;
  } catch (error) {
    throw new GitError(`git ${args.join(" ")} failed: ${reason(error)}`);
  }
}

/**
 * The paths a git command lists, in git's order. `args` must include `-z`, so
 * that git quotes no path.
 */
export async function listGitPaths(
  cwd: string,
  env: NodeJS.ProcessEnv,
  ...args: string[]
): Promise<string[]> {
  return (await runGit(cwd, env, ...args)).split("\0").filter(Boolean);
}

/** Why git failed: what it wrote to stderr, or the error when that's empty. */
function reason(error: unknown): string {
  const stderr =
    error instanceof Error && "stderr" in error ? error.stderr : undefined;
  return (typeof stderr === "string" && stderr.trim()) || String(error);
}

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Finding } from "./check.ts";

const execFileAsync = promisify(execFile);

/** Room for a diff listing every path in a large repo. */
const maxBuffer = 64 * 1024 * 1024;

/** The only folders a closure may change, from the repo root. */
export const closureFolders = ["docs/specs/", "docs/architecture/decisions/"];

/** Git failed, e.g. it found no merge base with the ref. */
export class GitError extends Error {}

/**
 * Checks a closure branch: diffs `cwd`'s `HEAD` against its merge base with
 * `base` and reports each changed path outside `closureFolders`. Renames are
 * split into a deletion and an addition, so a file moved in from outside is
 * reported by its old path. `env` is the environment git runs in.
 */
export async function checkClosure(
  cwd: string,
  base: string,
  env: NodeJS.ProcessEnv,
): Promise<Finding[]> {
  const run = async (...args: string[]) => {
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
  };
  const mergeBase = (await run("merge-base", base, "HEAD")).trim();
  const changed = (
    await run("diff", "--name-only", "--no-renames", "-z", mergeBase, "HEAD")
  )
    .split("\0")
    .filter(Boolean)
    .sort();
  return changed
    .filter((path) => !closureFolders.some((folder) => path.startsWith(folder)))
    .map((file) => ({
      rule: "closure-path",
      file,
      message: `A closure may change only ${closureFolders.join(" and ")}; this branch changes ${file} since its merge base with ${base}.`,
    }));
}

/** Why git failed: what it wrote to stderr, or the error when that's empty. */
function reason(error: unknown): string {
  const stderr =
    error instanceof Error && "stderr" in error ? error.stderr : undefined;
  return (typeof stderr === "string" && stderr.trim()) || String(error);
}

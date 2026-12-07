import { listGitPaths, runGit } from "../git/run.ts";
import type { Finding } from "./check.ts";

/** The only folders a closure may change, from the repo root. */
export const closureFolders = ["docs/specs/", "docs/architecture/decisions/"];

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
  const mergeBase = (await runGit(cwd, env, "merge-base", base, "HEAD")).trim();
  const changed = (
    await listGitPaths(
      cwd,
      env,
      "diff",
      "--name-only",
      "--no-renames",
      "-z",
      mergeBase,
      "HEAD",
    )
  ).sort();
  return changed
    .filter((path) => !closureFolders.some((folder) => path.startsWith(folder)))
    .map((file) => ({
      rule: "closure-path",
      file,
      message: `A closure may change only ${closureFolders.join(" and ")}; this branch changes ${file} since its merge base with ${base}.`,
    }));
}

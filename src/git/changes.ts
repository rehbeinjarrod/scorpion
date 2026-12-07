import { listGitPaths, runGit } from "./run.ts";

/** The paths a branch changed, and the commit they changed since. */
export type BranchChanges = {
  /** The merge base of `HEAD` and the ref the branch is compared with. */
  mergeBase: string;
  /**
   * Every path that differs, from the repo root, sorted. A rename is a
   * deletion and an addition, so both its paths are here.
   */
  paths: string[];
};

/**
 * What `cwd`'s `HEAD` changed since its merge base with `base`. `env` is the
 * environment git runs in.
 */
export async function branchChanges(
  cwd: string,
  base: string,
  env: NodeJS.ProcessEnv,
): Promise<BranchChanges> {
  const mergeBase = (await runGit(cwd, env, "merge-base", base, "HEAD")).trim();
  const paths = await listGitPaths(
    cwd,
    env,
    "diff",
    "--name-only",
    "--no-renames",
    "-z",
    mergeBase,
    "HEAD",
  );
  return { mergeBase, paths: paths.sort() };
}

/** The text of the file at `path` in `commit`, or undefined when it has none. */
export async function fileAt(
  cwd: string,
  commit: string,
  path: string,
  env: NodeJS.ProcessEnv,
): Promise<string | undefined> {
  const listed = await listGitPaths(
    cwd,
    env,
    "--literal-pathspecs",
    "ls-tree",
    "--full-tree",
    "--name-only",
    "-z",
    commit,
    path,
  );
  if (listed.length === 0) return undefined;
  return runGit(cwd, env, "cat-file", "blob", `${commit}:${path}`);
}

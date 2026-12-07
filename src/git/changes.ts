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

/** The commit where `cwd`'s `HEAD` left `base`. */
export async function mergeBaseOf(
  cwd: string,
  base: string,
  env: NodeJS.ProcessEnv,
): Promise<string> {
  return (await runGit(cwd, env, "merge-base", base, "HEAD")).trim();
}

/**
 * What `cwd`'s `HEAD` changed since its merge base with `base`. `env` is the
 * environment git runs in.
 */
export async function branchChanges(
  cwd: string,
  base: string,
  env: NodeJS.ProcessEnv,
): Promise<BranchChanges> {
  const mergeBase = await mergeBaseOf(cwd, base, env);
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

/** Lines of a file, counted from 1, both ends included. */
export type LineRange = { start: number; end: number };

/**
 * The lines that `root`'s files, as they stand, add or change since `commit`,
 * by path from the repo root. An untracked file is all added, unless it is
 * ignored; a tracked file moved without a change has no lines. `env` is the
 * environment git runs in.
 */
export async function changedLines(
  root: string,
  commit: string,
  env: NodeJS.ProcessEnv,
): Promise<Map<string, LineRange[]>> {
  // Every option a user's configuration could change is set here.
  const diff = await runGit(
    root,
    env,
    "-c",
    "core.quotePath=false",
    "diff",
    "--unified=0",
    "--inter-hunk-context=0",
    "--find-renames",
    "--no-color",
    "--no-ext-diff",
    "--no-textconv",
    "--src-prefix=a/",
    "--dst-prefix=b/",
    commit,
  );
  const changed = readDiff(diff);
  const untracked = await listGitPaths(
    root,
    env,
    "ls-files",
    "-z",
    "--others",
    "--exclude-standard",
  );
  for (const path of untracked)
    changed.set(path, [{ start: 1, end: Number.MAX_SAFE_INTEGER }]);
  return changed;
}

/** Reads the lines each file gains from a diff with no context lines. */
function readDiff(diff: string): Map<string, LineRange[]> {
  const changed = new Map<string, LineRange[]>();
  // A line of a file's content starts with `+`, `-` or `\`, so it's none of
  // the lines matched here, but for `+++ b/`, which first names the file.
  for (const file of diff.split(/^diff --git /m)) {
    const path = /^\+\+\+ b\/(.*?)\t?$/m.exec(file)?.[1];
    if (path === undefined) continue;
    const ranges: LineRange[] = [];
    for (const [, from, count = "1"] of file.matchAll(
      /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/gm,
    )) {
      const start = Number(from);
      const end = start + Number(count) - 1;
      // A hunk that only removes lines adds none.
      if (end >= start) ranges.push({ start, end });
    }
    if (ranges.length > 0) changed.set(path, ranges);
  }
  return changed;
}

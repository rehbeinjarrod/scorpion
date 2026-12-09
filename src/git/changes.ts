import { type RepoPath, repoPath } from "./repo-path.ts";
import { listGitPaths, runGit } from "./run.ts";

export type BranchChanges = {
  mergeBase: string;
  paths: RepoPath[];
};

export async function mergeBaseOf(
  cwd: string,
  base: string,
  env: NodeJS.ProcessEnv,
): Promise<string> {
  return (await runGit(cwd, env, "merge-base", base, "HEAD")).trim();
}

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
    "-z",
    "--name-only",
    "--no-renames",
    mergeBase,
    "HEAD",
  );
  return { mergeBase, paths: paths.sort().map(repoPath) };
}

export async function fileAt(
  cwd: string,
  commit: string,
  path: RepoPath,
  env: NodeJS.ProcessEnv,
): Promise<string | undefined> {
  const entry = await runGit(
    cwd,
    env,
    "--literal-pathspecs",
    "ls-tree",
    "--full-tree",
    commit,
    path,
  );
  if (entry === "") return undefined;
  return runGit(cwd, env, "cat-file", "blob", `${commit}:${path}`);
}

export type LineRange = { firstLine: number; lastLine: number };

const everyLine: LineRange = {
  firstLine: 1,
  lastLine: Number.MAX_SAFE_INTEGER,
};

export async function changedLines(
  root: string,
  commit: string,
  env: NodeJS.ProcessEnv,
): Promise<Map<string, LineRange[]>> {
  const changed = await linesAddedToTrackedFiles(root, commit, env);
  for (const path of await untrackedFilesNotIgnored(root, env))
    changed.set(path, [everyLine]);
  return changed;
}

async function linesAddedToTrackedFiles(
  root: string,
  commit: string,
  env: NodeJS.ProcessEnv,
): Promise<Map<string, LineRange[]>> {
  const diff = await runGit(root, env, ...diffInFixedFormat, commit);
  return addedLinesByPath(diff);
}

function untrackedFilesNotIgnored(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<string[]> {
  return listGitPaths(
    root,
    env,
    "ls-files",
    "-z",
    "--others",
    "--exclude-standard",
  );
}

const diffInFixedFormat = [
  "-c",
  "core.quotePath=false",
  "diff",
  "--unified=0",
  "--inter-hunk-context=0",
  "--find-renames",
  "--no-color",
  "--no-ext-diff",
  "--no-textconv",
  "--dst-prefix=b/",
];

function addedLinesByPath(
  diffWithoutContext: string,
): Map<string, LineRange[]> {
  const added = new Map<string, LineRange[]>();
  for (const file of `\n${diffWithoutContext}`.split("\ndiff --git ")) {
    const lines = file.split("\n");
    // Git starts each line of a file's content with `+`, `-` or `\`, so one can
    // look like `+++ b/`, but only after the header that names the file.
    const header = lines.find((line) => line.startsWith("+++ b/"));
    if (header === undefined) continue;
    const path = header.slice("+++ b/".length).replace("\t", "");
    const ranges = lines.flatMap(linesAddedByHunk);
    if (ranges.length > 0) added.set(path, ranges);
  }
  return added;
}

function linesAddedByHunk(diffLine: string): LineRange[] {
  const hunk = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(diffLine);
  if (hunk === null) return [];
  const firstLine = Number(hunk[1]);
  const count = Number(hunk[2] ?? "1");
  return count === 0 ? [] : [{ firstLine, lastLine: firstLine + count - 1 }];
}

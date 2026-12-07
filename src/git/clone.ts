import {
  appendFile,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readlink,
  realpath,
  rm,
  stat,
  symlink,
} from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { listGitPaths, runGit } from "./run.ts";

/**
 * What the name of every temporary folder the repo makes starts with, so that
 * `temp sweep` finds those a killed run leaves.
 */
export const tempPrefix = "scorpion-";

export type ThrowawayClone = {
  /** The clone's root, with every symbolic link in its path resolved. */
  root: string;
  /** An empty folder beside the clone, for a run's temporary files. */
  temp: string;
  /** The environment to run commands in the clone with. */
  env: NodeJS.ProcessEnv;
};

/**
 * Calls `use` with a throwaway clone of the git repo whose root is
 * `checkout`, and removes it when `use` ends. The clone holds the checkout's
 * files and index as they stand: uncommitted and untracked files included,
 * ignored ones not, except `node_modules`, which is linked. The clone and its
 * temp folder sit in one folder in `tempFolder`.
 */
export async function withClone<T>(
  checkout: string,
  env: NodeJS.ProcessEnv,
  tempFolder: string,
  use: (clone: ThrowawayClone) => Promise<T>,
): Promise<T> {
  const folder = await realpath(
    await mkdtemp(join(tempFolder, `${tempPrefix}clone-`)),
  );
  try {
    const root = join(folder, "repo");
    const temp = join(folder, "temp");
    await mkdir(temp);
    const cloneEnv = { ...withoutCaller(env), TMPDIR: temp };
    await makeClone(checkout, root, cloneEnv);
    return await use({ root, temp, env: cloneEnv });
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 3 });
  }
}

/**
 * The environment without what a calling git hook or test run sets: git would
 * reach the checkout, and a test process would report to that run.
 */
function withoutCaller(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const kept = Object.entries(env).filter(
    ([key]) => !key.startsWith("GIT_") && !key.startsWith("NODE_TEST_"),
  );
  // Left out rather than unset, Node would copy its own value to the child.
  return { ...Object.fromEntries(kept), NODE_V8_COVERAGE: undefined };
}

async function makeClone(
  checkout: string,
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  await runGit(
    checkout,
    env,
    "clone",
    "--quiet",
    // Borrows the checkout's objects, so staged content is there too.
    "--shared",
    "--no-checkout",
    "--",
    checkout,
    root,
  );
  // So that nothing run in the clone can push to the checkout.
  await runGit(root, env, "remote", "remove", "origin");

  const index = await runGit(checkout, env, "rev-parse", "--git-path", "index");
  await ifExists(() =>
    copyFile(
      resolve(checkout, index.replace(/\n$/, "")),
      join(root, ".git", "index"),
    ),
  );
  const paths = await listGitPaths(
    checkout,
    env,
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
  );
  for (const path of new Set(paths)) {
    // Listed when the checkout's is itself a link; it is linked below.
    if (path === "node_modules") continue;
    // A tracked file deleted from the checkout is still listed.
    await ifExists(() => copyEntry(join(checkout, path), join(root, path)));
  }

  const modules = join(checkout, "node_modules");
  if (await ifExists(() => stat(modules))) {
    await symlink(modules, join(root, "node_modules"));
    // A `node_modules/` ignore rule matches only a folder, not a link.
    const exclude = join(root, ".git", "info", "exclude");
    await mkdir(dirname(exclude), { recursive: true });
    await appendFile(exclude, "\n/node_modules\n");
  }
}

/** Copies a file or symbolic link; a folder is a nested repo, left out. */
async function copyEntry(from: string, to: string): Promise<void> {
  const stats = await lstat(from);
  if (stats.isDirectory()) return;
  await mkdir(dirname(to), { recursive: true });
  if (stats.isSymbolicLink()) await symlink(await readlink(from), to);
  else await copyFile(from, to);
}

/** What `read` returns, or undefined when the path it reads is missing. */
async function ifExists<T>(read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read();
  } catch (error) {
    const code =
      error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "ENOENT" || code === "ENOTDIR") return undefined;
    throw error;
  }
}

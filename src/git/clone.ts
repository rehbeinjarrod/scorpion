import { constants } from "node:fs";
import {
  access,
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
import { GitError, listGitPaths, runGit } from "./run.ts";

export const sweptFolderPrefix = "scorpion-";

export class CloneError extends Error {}

export type ThrowawayClone = {
  realRoot: string;
  temp: string;
  env: NodeJS.ProcessEnv;
};

export async function withClone<T>(
  checkout: string,
  env: NodeJS.ProcessEnv,
  tempFolder: string,
  use: (clone: ThrowawayClone) => Promise<T>,
): Promise<T> {
  const folder = await realpath(
    await mkdtemp(join(tempFolder, `${sweptFolderPrefix}clone-`)),
  );
  try {
    const realRoot = join(folder, "repo");
    const temp = join(folder, "temp");
    await mkdir(temp);
    const cloneEnv = { ...withoutCaller(env), TMPDIR: temp };
    try {
      await makeClone(checkout, realRoot, cloneEnv);
    } catch (error) {
      if (
        error instanceof GitError ||
        !(error instanceof Error) ||
        errorCode(error) === undefined
      )
        throw error;
      throw new CloneError(
        `Couldn't make a throwaway clone of ${checkout}: ${error.message}`,
        { cause: error },
      );
    }
    return await use({ realRoot, temp, env: cloneEnv });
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
  await cloneWithoutFiles(checkout, root, env);
  await preventPushesToCheckout(root, env);
  await copyIndex(checkout, root, env);
  await copyFilesNotIgnored(checkout, root, env);
  await linkNodeModules(checkout, root);
}

async function cloneWithoutFiles(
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
}

async function preventPushesToCheckout(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  await runGit(root, env, "remote", "remove", "origin");
}

async function copyIndex(
  checkout: string,
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const index = await runGit(checkout, env, "rev-parse", "--git-path", "index");
  await ifExists(() =>
    copyFile(
      resolve(checkout, index.replace(/\n$/, "")),
      join(root, ".git", "index"),
    ),
  );
}

async function copyFilesNotIgnored(
  checkout: string,
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const tracked = await listGitPaths(checkout, env, "ls-files", "-z");
  const untracked = await listGitPaths(
    checkout,
    env,
    "ls-files",
    "-z",
    "--others",
    "--exclude-standard",
  );
  for (const path of new Set(tracked)) {
    if (isLinkedModules(path)) continue;
    // A tracked file deleted from the checkout is still listed.
    await ifExists(() => copyEntry(join(checkout, path), join(root, path)));
  }
  for (const path of untracked) {
    if (isLinkedModules(path)) continue;
    const from = join(checkout, path);
    await ifExists(async () => {
      // A sandbox can leave files in the checkout that it won't let us read.
      if (await isReadable(from)) await copyEntry(from, join(root, path));
    });
  }
}

/** Listed when the checkout's node_modules is itself a link. */
function isLinkedModules(path: string): boolean {
  return path === "node_modules";
}

async function linkNodeModules(checkout: string, root: string): Promise<void> {
  const modules = join(checkout, "node_modules");
  if (!(await ifExists(() => stat(modules)))) return;
  await symlink(modules, join(root, "node_modules"));
  // A `node_modules/` ignore rule matches only a folder, not a link.
  const exclude = join(root, ".git", "info", "exclude");
  await mkdir(dirname(exclude), { recursive: true });
  await appendFile(exclude, "\n/node_modules\n");
}

async function copyEntry(from: string, to: string): Promise<void> {
  const stats = await lstat(from);
  // Git lists a nested repo as a folder.
  if (stats.isDirectory()) return;
  await mkdir(dirname(to), { recursive: true });
  if (stats.isSymbolicLink()) await symlink(await readlink(from), to);
  else await copyFile(from, to);
}

async function ifExists<T>(read: () => Promise<T>): Promise<T | undefined> {
  try {
    return await read();
  } catch (error) {
    const code = errorCode(error);
    if (code === "ENOENT" || code === "ENOTDIR") return undefined;
    throw error;
  }
}

async function isReadable(path: string): Promise<boolean> {
  try {
    // A link is copied as a link, so its target need not be readable.
    if (!(await lstat(path)).isSymbolicLink())
      await access(path, constants.R_OK);
    return true;
  } catch (error) {
    const code = errorCode(error);
    if (code === "EACCES" || code === "EPERM") return false;
    throw error;
  }
}

function errorCode(error: unknown): unknown {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

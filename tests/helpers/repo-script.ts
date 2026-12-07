import { spawnSync } from "node:child_process";
import { copyFile, mkdir, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanEnv } from "./git.ts";
import { makeTempFolder } from "./temp-folder.ts";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

/** What the repo's tools read: the npm scripts, and each tool's config. */
const configFiles = [
  "package.json",
  "biome.json",
  "tsconfig.json",
  ".gitignore",
];

/**
 * Runs one of the repo's own npm scripts, such as `lint`, in a throwaway
 * project that holds only `files`, with the repo's own config and installed
 * tools. Returns the exit code, and stdout and stderr together.
 */
export async function runRepoScript(
  script: string,
  files: Record<string, string>,
): Promise<{ exitCode: number | null; output: string }> {
  const root = await makeTempFolder("repo-script");
  for (const name of configFiles) {
    await copyFile(join(repoRoot, name), join(root, name));
  }
  await symlink(join(repoRoot, "node_modules"), join(root, "node_modules"));
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  // Without the variables of the test run the calling test is itself part of.
  const { NODE_TEST_CONTEXT, NODE_V8_COVERAGE, ...env } = cleanEnv({
    NO_COLOR: "1",
  });
  const result = spawnSync("npm", ["run", script], {
    cwd: root,
    env,
    encoding: "utf8",
  });
  if (result.error) throw result.error;
  return { exitCode: result.status, output: result.stdout + result.stderr };
}

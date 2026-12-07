// The check behind `check:generated`: compares the committed generated files
// under `root` with a fresh build, the JSON Schemas in `schemas/` from the Zod
// definitions and the plugin's bundles in `plugin/dist/`.
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { generateJsonSchemas } from "../src/schemas/index.ts";
import { buildBundles, bundleDir } from "./bundles.ts";

export type CheckGeneratedInput = {
  /** The folder holding the committed `schemas/` and `plugin/dist/`. */
  root: string;
};

export type CheckGeneratedOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

/** Every generated file a fresh build makes: path from the root → content. */
async function freshBuild(): Promise<Map<string, string>> {
  const expected = new Map<string, string>();
  for (const [name, content] of generateJsonSchemas())
    expected.set(`schemas/${name}`, content);
  for (const [path, content] of await buildBundles())
    expected.set(path, content);
  return expected;
}

/** Fails, exit 1, when a committed generated file differs from a fresh build. */
export async function runCheckGenerated(
  input: CheckGeneratedInput,
): Promise<CheckGeneratedOutput> {
  const { root } = input;
  const expected = await freshBuild();

  /** The files in a folder the build owns, ending in `extension`. */
  async function committedIn(dir: string, extension = ""): Promise<string[]> {
    try {
      return (await readdir(join(root, dir)))
        .filter((name) => name.endsWith(extension))
        .map((name) => `${dir}${name}`);
    } catch (error) {
      if (isMissing(error)) return [];
      throw error;
    }
  }

  const problems: string[] = [];
  for (const [path, content] of expected) {
    let committed: string;
    try {
      committed = await readFile(join(root, path), "utf8");
    } catch (error) {
      if (!isMissing(error)) throw error;
      problems.push(`${path} is missing`);
      continue;
    }
    if (committed !== content) problems.push(`${path} is out of date`);
  }
  const committed = [
    ...(await committedIn("schemas/", ".json")),
    ...(await committedIn(bundleDir)),
  ];
  for (const path of committed) {
    if (!expected.has(path)) problems.push(`${path} has no source`);
  }

  if (problems.length > 0)
    return {
      exitCode: 1,
      stdout: "",
      stderr: `${problems.join("\n")}\nRun \`npm run build\` to regenerate.\n`,
    };
  return {
    exitCode: 0,
    stdout: "Generated schemas and bundles are up to date.\n",
    stderr: "",
  };
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

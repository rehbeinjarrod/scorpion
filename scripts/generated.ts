import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { generateJsonSchemas } from "../src/schemas/index.ts";
import { buildPlugin, bundleDir } from "./bundles.ts";

export type CheckGeneratedInput = {
  repoRoot: string;
};

export type CheckGeneratedOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

async function freshBuild(): Promise<Map<string, string>> {
  const expected = new Map<string, string>();
  for (const [name, content] of generateJsonSchemas())
    expected.set(`schemas/${name}`, content);
  for (const [path, content] of (await buildPlugin()).files)
    expected.set(path, content);
  return expected;
}

export async function runCheckGenerated(
  input: CheckGeneratedInput,
): Promise<CheckGeneratedOutput> {
  const { repoRoot } = input;
  const expected = await freshBuild();

  async function committedIn(dir: string, extension = ""): Promise<string[]> {
    try {
      return (await readdir(join(repoRoot, dir)))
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
      committed = await readFile(join(repoRoot, path), "utf8");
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
    stdout: "Generated schemas and plugin files are up to date.\n",
    stderr: "",
  };
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

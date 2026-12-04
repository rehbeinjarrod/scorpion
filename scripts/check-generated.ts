// Fails when the committed generated files differ from a fresh build: the JSON
// Schemas in `schemas/` from the Zod definitions, and the plugin's bundles in
// `plugin/dist/`. Run `npm run build` to fix.
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { generateJsonSchemas } from "../src/schemas/index.ts";
import { buildBundles, bundleDir } from "./bundles.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

const expected = new Map<string, string>();
for (const [name, content] of generateJsonSchemas())
  expected.set(`schemas/${name}`, content);
for (const [path, content] of await buildBundles()) expected.set(path, content);

/** The files in a folder the build owns, ending in `extension`. */
async function committedIn(dir: string, extension = ""): Promise<string[]> {
  try {
    return (await readdir(root + dir))
      .filter((name) => name.endsWith(extension))
      .map((name) => `${dir}${name}`);
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

function isMissing(error: unknown): boolean {
  return (error as NodeJS.ErrnoException).code === "ENOENT";
}

const problems: string[] = [];
for (const [path, content] of expected) {
  let committed: string | undefined;
  try {
    committed = await readFile(root + path, "utf8");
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

if (problems.length > 0) {
  process.stderr.write(
    `${problems.join("\n")}\nRun \`npm run build\` to regenerate.\n`,
  );
  process.exitCode = 1;
} else {
  process.stdout.write("Generated schemas and bundles are up to date.\n");
}

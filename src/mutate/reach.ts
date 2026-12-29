import { glob, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { ThrowawayClone } from "../git/clone.ts";
import { namedImports } from "./imports.ts";
import { readTestPatterns } from "./stryker.ts";

/**
 * The test files that can load one of these files into their own process, the
 * only one StrykerJS's TAP runner records coverage in. A test file is kept when
 * its imports can't all be followed, as leaving out one that kills a mutant
 * would report a false survivor.
 */
export async function testFilesReaching(
  clone: ThrowawayClone,
  files: readonly string[],
): Promise<string[]> {
  const targets = new Set(files.map((file) => join(clone.realRoot, file)));
  const followed = new Map<string, Promise<string[] | undefined>>();
  const importsOf = (path: string) => {
    const imports = followed.get(path) ?? followImports(path);
    followed.set(path, imports);
    return imports;
  };
  const canReach = async (testFile: string) => {
    const reached = new Set([testFile]);
    // A Set's loop also visits what is added to it on the way.
    for (const path of reached) {
      if (targets.has(path)) return true;
      const imports = await importsOf(path);
      if (imports === undefined) return true;
      for (const imported of imports) reached.add(imported);
    }
    return false;
  };
  const reaching: string[] = [];
  const testFiles = glob(await readTestPatterns(clone), {
    cwd: clone.realRoot,
    exclude: ["**/node_modules/**"],
  });
  for await (const testFile of testFiles)
    if (await canReach(join(clone.realRoot, testFile))) reaching.push(testFile);
  return reaching.sort();
}

async function followImports(path: string): Promise<string[] | undefined> {
  const names = namedImports(await readFile(path, "utf8"));
  if (names === undefined || names.some((name) => name.startsWith("#")))
    return undefined;
  const isPath = (name: string) => /^(\.{0,2}\/|file:)/.test(name);
  try {
    return await Promise.all(
      names
        .filter(isPath)
        .map((name) =>
          realpath(fileURLToPath(new URL(name, pathToFileURL(path)))),
        ),
    );
  } catch {
    // Nothing is there yet, such as a file the test writes before loading it.
    return undefined;
  }
}

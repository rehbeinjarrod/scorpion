import { glob, readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { ThrowawayClone } from "../git/clone.ts";
import { namedImports, unfollowable } from "./imports.ts";
import { readTestPatterns } from "./stryker.ts";

/**
 * StrykerJS's TAP runner records coverage only in a test file's own process, so
 * reaching these files through a child process doesn't count.
 */
export async function testFilesReaching(
  clone: ThrowawayClone,
  files: readonly string[],
): Promise<string[]> {
  const targets = new Set(files.map((file) => join(clone.realRoot, file)));
  const followed = new Map<string, Promise<string[] | typeof unfollowable>>();
  const importsOf = (path: string) => {
    const imports = followed.get(path) ?? followImports(path);
    followed.set(path, imports);
    return imports;
  };
  const mayReach = async (testFile: string) => {
    const queued = [testFile];
    const visited = new Set<string>();
    for (let path = queued.pop(); path !== undefined; path = queued.pop()) {
      if (visited.has(path)) continue;
      visited.add(path);
      if (targets.has(path)) return true;
      const imports = await importsOf(path);
      if (imports === unfollowable) return true;
      queued.push(...imports);
    }
    return false;
  };
  const reaching: string[] = [];
  const testFiles = glob(await readTestPatterns(clone), {
    cwd: clone.realRoot,
    exclude: ["**/node_modules/**"],
  });
  for await (const testFile of testFiles)
    if (await mayReach(join(clone.realRoot, testFile))) reaching.push(testFile);
  return reaching.sort();
}

async function followImports(
  path: string,
): Promise<string[] | typeof unfollowable> {
  const names = namedImports(await readFile(path, "utf8"));
  if (names === unfollowable || names.some((name) => name.startsWith("#")))
    return unfollowable;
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
    return unfollowable;
  }
}

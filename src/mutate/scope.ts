import { changedLines } from "../git/changes.ts";
import type { ThrowawayClone } from "../git/clone.ts";

/** What is mutated, for messages. */
export const scopeName = "src/ outside src/schemas/";

/** StrykerJS's patterns for every file in scope. */
export const wholeScope = ["src/**/*.ts", "!src/schemas/**"];

function inScope(path: string): boolean {
  return (
    path.startsWith("src/") &&
    !path.startsWith("src/schemas/") &&
    path.endsWith(".ts")
  );
}

/**
 * StrykerJS's patterns for the lines in scope that the clone's files change
 * since `commit`.
 */
export async function changedScope(
  clone: ThrowawayClone,
  commit: string,
): Promise<string[]> {
  const changed = await changedLines(clone.root, commit, clone.env);
  return [...changed]
    .filter(([path]) => inScope(path))
    .flatMap(([path, ranges]) =>
      ranges.map(({ start, end }) => `${path}:${start}-${end}`),
    );
}

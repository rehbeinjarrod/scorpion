import { changedLines, type LineRange } from "../git/changes.ts";
import type { ThrowawayClone } from "../git/clone.ts";

const root = "src/";
const excluded = "src/schemas/";

/** What is mutated, for messages. */
export const scopeName = `${root} outside ${excluded}`;

/** StrykerJS's patterns for every file in scope. */
export const wholeScope = [`${root}**/*.ts`, `!${excluded}**`];

/** Changed lines by file, as a path from the repo root. */
export type ChangedLines = ReadonlyMap<string, readonly LineRange[]>;

/** The lines in scope that the clone's files change since `commit`. */
export async function changedInScope(
  clone: ThrowawayClone,
  commit: string,
): Promise<ChangedLines> {
  const changed = await changedLines(clone.root, commit, clone.env);
  return new Map(
    [...changed].filter(
      ([path]) =>
        path.startsWith(root) &&
        !path.startsWith(excluded) &&
        path.endsWith(".ts"),
    ),
  );
}

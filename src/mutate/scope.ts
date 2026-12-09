import { changedLines, type LineRange } from "../git/changes.ts";
import type { ThrowawayClone } from "../git/clone.ts";

const root = "src/";
const excluded = "src/schemas/";

export const scopeName = `${root} outside ${excluded}`;

export const wholeScope = [`${root}**/*.ts`, `!${excluded}**`];

export type ChangedLines = ReadonlyMap<string, readonly LineRange[]>;

export async function changedInScope(
  clone: ThrowawayClone,
  commit: string,
): Promise<ChangedLines> {
  const changed = await changedLines(clone.realRoot, commit, clone.env);
  return new Map(
    [...changed].filter(
      ([path]) =>
        path.startsWith(root) &&
        !path.startsWith(excluded) &&
        path.endsWith(".ts"),
    ),
  );
}

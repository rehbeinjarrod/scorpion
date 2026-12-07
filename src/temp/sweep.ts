import { lstat, readdir, rm } from "node:fs/promises";
import { join } from "node:path";

export type SweepResult = {
  /** The path of each folder removed. */
  removed: string[];
  /** Each folder that couldn't be removed, and why. */
  failed: { folder: string; reason: string }[];
};

/** What the name of every temporary folder the tests make starts with. */
export const tempPrefix = "scorpion-";

/** Younger folders may belong to a test run in progress. */
const minAgeMs = 60 * 60 * 1000;

/**
 * Removes the `scorpion-*` folders directly in `tempFolder` that `uid` owns
 * and that were last modified at least an hour before `now`. Throws only when
 * `tempFolder` can't be read.
 */
export async function sweepTemp(
  tempFolder: string,
  now: Date,
  uid: number,
): Promise<SweepResult> {
  const result: SweepResult = { removed: [], failed: [] };
  for (const name of (await readdir(tempFolder)).sort()) {
    if (!name.startsWith(tempPrefix)) continue;
    const folder = join(tempFolder, name);
    try {
      // lstat, so a symbolic link is seen as a link, not the folder it names.
      const stats = await lstat(folder);
      if (!stats.isDirectory() || stats.uid !== uid) continue;
      if (now.getTime() - stats.mtimeMs < minAgeMs) continue;
      await rm(folder, { recursive: true });
      result.removed.push(folder);
    } catch (error) {
      if (isMissing(error)) continue;
      const reason = error instanceof Error ? error.message : String(error);
      result.failed.push({ folder, reason });
    }
  }
  return result;
}

/** Whether the error says the folder is already gone. */
function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

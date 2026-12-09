import { lstat, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { sweptFolderPrefix } from "../git/clone.ts";

export type SweepResult = {
  removed: string[];
  failed: { folder: string; reason: string }[];
};

const abandonedAfterMs = 60 * 60 * 1000;

export async function sweepTemp(
  tempFolder: string,
  now: Date,
  uid: number,
): Promise<SweepResult> {
  const result: SweepResult = { removed: [], failed: [] };
  for (const name of (await readdir(tempFolder)).sort()) {
    if (!name.startsWith(sweptFolderPrefix)) continue;
    const folder = join(tempFolder, name);
    try {
      const stats = await lstat(folder);
      if (!stats.isDirectory() || stats.uid !== uid) continue;
      if (now.getTime() - stats.mtimeMs < abandonedAfterMs) continue;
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

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

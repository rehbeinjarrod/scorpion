import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { sweptFolderPrefix } from "../git/clone.ts";
import { removeTempFolder } from "../git/remove.ts";
import { isMissing, reasonOf } from "./errors.ts";
import { sweepEvalFolders } from "./eval-folders.ts";
import { sweepWorkspaces } from "./workspaces.ts";

export type SweepResult = {
  removed: string[];
  failed: { folder: string; reason: string }[];
};

export type SweepReport = SweepResult & {
  unread?: { folder: string; reason: string } | undefined;
};

const abandonedAfterMs = 60 * 60 * 1000;

export async function sweepTemp(
  tempFolder: string,
  homeFolder: string,
  now: Date,
  uid: number,
): Promise<SweepReport> {
  const result: SweepResult = { removed: [], failed: [] };
  for (const name of (await readdir(tempFolder)).sort()) {
    if (!name.startsWith(sweptFolderPrefix)) continue;
    const folder = join(tempFolder, name);
    try {
      const stats = await lstat(folder);
      if (!stats.isDirectory() || stats.uid !== uid) continue;
      if (now.getTime() - stats.mtimeMs < abandonedAfterMs) continue;
      await removeTempFolder(folder, uid);
      result.removed.push(folder);
    } catch (error) {
      if (isMissing(error)) continue;
      const reason = reasonOf(error);
      result.failed.push({ folder, reason });
    }
  }
  const cutoffMs = now.getTime() - abandonedAfterMs;
  const workspaces = await sweepWorkspaces(tempFolder, cutoffMs, uid);
  const evalFolders = await sweepEvalFolders(homeFolder, cutoffMs, uid);
  return {
    removed: [...result.removed, ...workspaces.removed, ...evalFolders.removed],
    failed: [...result.failed, ...workspaces.failed, ...evalFolders.failed],
    unread: evalFolders.unread,
  };
}

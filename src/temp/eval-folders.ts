import { lstat } from "node:fs/promises";
import { join } from "node:path";
import { evalFolderPrefix } from "../git/eval-folder.ts";
import { isMissing, reasonOf } from "./errors.ts";
import type { SweepReport } from "./sweep.ts";
import { removeUnchanged, subfolders } from "./workspaces.ts";

export async function sweepEvalFolders(
  homeFolder: string,
  cutoffMs: number,
  uid: number,
): Promise<SweepReport> {
  let folders: string[];
  try {
    folders = await ownedEvalFolders(homeFolder, uid);
  } catch (error) {
    const unread = { folder: homeFolder, reason: reasonOf(error) };
    return { removed: [], failed: [], unread };
  }
  return removeUnchanged(folders, cutoffMs, uid);
}

async function ownedEvalFolders(
  homeFolder: string,
  uid: number,
): Promise<string[]> {
  const owned: string[] = [];
  for (const name of await subfolders(homeFolder)) {
    if (!name.startsWith(evalFolderPrefix)) continue;
    const folder = join(homeFolder, name);
    if ((await ownerOf(folder)) === uid) owned.push(folder);
  }
  return owned;
}

async function ownerOf(folder: string): Promise<number | undefined> {
  try {
    return (await lstat(folder)).uid;
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

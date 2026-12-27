import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { evalFolderPrefix } from "../git/eval-folder.ts";
import { reasonOf } from "./errors.ts";
import type { SweepResult } from "./sweep.ts";
import { isOwnedBy, removeUnchanged } from "./workspaces.ts";

export async function sweepEvalFolders(
  homeFolder: string,
  cutoffMs: number,
  uid: number,
): Promise<SweepResult> {
  let names: string[];
  try {
    names = await evalFolderNames(homeFolder);
  } catch (error) {
    const unread = { folder: homeFolder, reason: reasonOf(error) };
    return { removed: [], failed: [], unread };
  }
  const owned: string[] = [];
  for (const name of names) {
    const folder = join(homeFolder, name);
    if (await isOwnedBy(folder, uid)) owned.push(folder);
  }
  return removeUnchanged(owned, cutoffMs, uid);
}

async function evalFolderNames(homeFolder: string): Promise<string[]> {
  const entries = await readdir(homeFolder, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => name.startsWith(evalFolderPrefix))
    .sort();
}

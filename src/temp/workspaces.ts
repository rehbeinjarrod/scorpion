import { lstat, readdir } from "node:fs/promises";
import { join } from "node:path";
import { sweptFolderPrefix } from "../git/clone.ts";
import { removeTempFolder } from "../git/remove.ts";
import { isMarkedWorkspace } from "../git/workspace-mark.ts";
import { isDenied, isMissing, reasonOf } from "./errors.ts";
import type { SweepResult } from "./sweep.ts";

export async function sweepWorkspaces(
  tempFolder: string,
  cutoffMs: number,
  uid: number,
): Promise<SweepResult> {
  return removeUnchanged(await findWorkspaces(tempFolder, uid), cutoffMs, uid);
}

export async function removeUnchanged(
  folders: readonly string[],
  cutoffMs: number,
  uid: number,
): Promise<SweepResult> {
  const result: SweepResult = { removed: [], failed: [] };
  for (const folder of folders) {
    try {
      if (await changedAfter(folder, cutoffMs)) continue;
      await removeTempFolder(folder, uid);
      result.removed.push(folder);
    } catch (error) {
      if (isMissing(error)) continue;
      result.failed.push({ folder, reason: reasonOf(error) });
    }
  }
  return result;
}

async function findWorkspaces(
  tempFolder: string,
  uid: number,
): Promise<string[]> {
  const found: string[] = [];
  for (const name of await readableSubfolders(tempFolder)) {
    if (goesByItsOwnAge(name)) continue;
    found.push(...(await workspacesIn(join(tempFolder, name), uid)));
  }
  return found;
}

function goesByItsOwnAge(topLevelName: string): boolean {
  return topLevelName.startsWith(sweptFolderPrefix);
}

async function workspacesIn(folder: string, uid: number): Promise<string[]> {
  if (!(await isOwnedBy(folder, uid))) return [];
  if (await isMarkedWorkspace(folder)) return [folder];
  const found: string[] = [];
  for (const name of await readableSubfolders(folder))
    found.push(...(await workspacesIn(join(folder, name), uid)));
  return found;
}

async function readableSubfolders(folder: string): Promise<string[]> {
  try {
    return await subfolders(folder);
  } catch {
    return [];
  }
}

export async function subfolders(folder: string): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

async function isOwnedBy(folder: string, uid: number): Promise<boolean> {
  const stats = await lstat(folder).catch(() => undefined);
  return stats?.uid === uid;
}

async function changedAfter(path: string, cutoffMs: number): Promise<boolean> {
  const stats = await lstat(path);
  if (stats.mtimeMs > cutoffMs) return true;
  if (!stats.isDirectory()) return false;
  try {
    for (const name of await readdir(path))
      if (await changedAfter(join(path, name), cutoffMs)) return true;
  } catch (error) {
    if (!isDenied(error)) throw error;
  }
  return false;
}

import { lstat, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

const markFolder = "node_modules";
const markFile = ".scorpion-workspace";

export async function markWorkspace(workspace: string): Promise<void> {
  await mkdir(join(workspace, markFolder));
  await writeFile(join(workspace, markFolder, markFile), "");
}

export async function isMarkedWorkspace(folder: string): Promise<boolean> {
  try {
    const packages = await lstat(join(folder, markFolder));
    if (!packages.isDirectory()) return false;
    await lstat(join(folder, markFolder, markFile));
    return true;
  } catch {
    return false;
  }
}

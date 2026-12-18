import { chmod, lstat, readdir, rm } from "node:fs/promises";
import { join } from "node:path";

export async function removeTempFolder(
  folder: string,
  uid: number | undefined,
): Promise<void> {
  const remove = () =>
    rm(folder, { recursive: true, force: true, maxRetries: 3 });
  try {
    await remove();
  } catch {
    await restoreOwnerAccess(folder, uid);
    await remove();
  }
}

async function restoreOwnerAccess(
  path: string,
  uid: number | undefined,
): Promise<void> {
  try {
    const stats = await lstat(path);
    if (!stats.isDirectory() || stats.uid !== uid) return;
    await chmod(path, stats.mode | 0o700);
    for (const entry of await readdir(path))
      await restoreOwnerAccess(join(path, entry), uid);
  } catch {
    // The failed removal goes on deleting entries after it rejects, and the
    // retry reports whatever is still in the way.
  }
}

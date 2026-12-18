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
  } catch (error) {
    if (uid === undefined || !isPermissionError(error)) throw error;
    await restoreOwnerAccess(folder, uid).catch(() => {
      throw error;
    });
    await remove();
  }
}

function isPermissionError(error: unknown): boolean {
  const code = codeOf(error);
  return code === "EACCES" || code === "EPERM";
}

async function restoreOwnerAccess(path: string, uid: number): Promise<void> {
  try {
    const stats = await lstat(path);
    if (!stats.isDirectory() || stats.uid !== uid) return;
    await chmod(path, stats.mode | 0o700);
    for (const entry of await readdir(path))
      await restoreOwnerAccess(join(path, entry), uid);
  } catch (error) {
    // The failed removal goes on deleting entries after it rejects.
    if (codeOf(error) !== "ENOENT") throw error;
  }
}

function codeOf(error: unknown): unknown {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

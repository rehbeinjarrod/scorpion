export type Space = { used: number; total: number };

export type StatFileSystem = (
  path: string,
) => Promise<{ bsize: number; blocks: number; bfree: number }>;

export async function readSpace(
  folder: string,
  statFileSystem: StatFileSystem,
): Promise<Space | undefined> {
  try {
    const { bsize, blocks, bfree } = await statFileSystem(folder);
    if (blocks === 0) return undefined;
    return { used: (blocks - bfree) * bsize, total: blocks * bsize };
  } catch {
    return undefined;
  }
}

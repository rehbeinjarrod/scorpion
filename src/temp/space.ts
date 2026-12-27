export type Space = { used: number; total: number };

export type StatFileSystem = (
  path: string,
) => Promise<{ bsize: number; blocks: number; bfree: number }>;

export async function readSpace(
  folder: string,
  statFileSystem: StatFileSystem,
): Promise<Space | undefined> {
  const stats = await statFileSystem(folder).catch(() => undefined);
  if (stats === undefined || stats.blocks === 0) return undefined;
  const { bsize, blocks, bfree } = stats;
  return { used: (blocks - bfree) * bsize, total: blocks * bsize };
}

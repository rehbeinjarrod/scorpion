import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";

export function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

export function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function subfolders(path: string): Promise<string[]> {
  try {
    return (await readdir(path, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

export async function readIfPresent(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

export type Finding = { path: string; message: string };

export async function readJson(
  root: string,
  path: string,
  ifMissing?: unknown,
): Promise<{ ok: true; data: unknown } | { ok: false; finding: Finding }> {
  const text = await readIfPresent(join(root, path));
  if (text === undefined)
    return ifMissing === undefined
      ? { ok: false, finding: { path, message: "is missing" } }
      : { ok: true, data: ifMissing };
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch (error) {
    return {
      ok: false,
      finding: { path, message: `isn't JSON: ${reasonOf(error)}` },
    };
  }
}

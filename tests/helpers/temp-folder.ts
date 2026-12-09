import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";
import { sweptFolderPrefix } from "../../src/git/clone.ts";

/**
 * To share a folder between tests, call this at the top level of the test file: it
 * then goes after the file's last test. Don't call it in a `before` hook, which
 * would remove the folder as soon as the hook ends.
 */
export async function makeTempFolder(name: string): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), `${sweptFolderPrefix}${name}-`));
  after(() => rm(folder, { recursive: true, force: true, maxRetries: 3 }));
  return folder;
}

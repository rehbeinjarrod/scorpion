import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after } from "node:test";
import { tempPrefix } from "../../src/temp/sweep.ts";

/**
 * Makes an empty `scorpion-<name>-*` folder in the system temp folder, and
 * removes it when the test that called this ends, pass or fail. To share one
 * between tests, call this at the top level of the test file: it then goes
 * after the file's last test. Don't call it in a `before` hook, which would
 * remove the folder as soon as the hook ends.
 *
 * The only place tests may make a temporary folder; a test enforces it.
 */
export async function makeTempFolder(name: string): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), `${tempPrefix}${name}-`));
  after(() => rm(folder, { recursive: true, force: true, maxRetries: 3 }));
  return folder;
}

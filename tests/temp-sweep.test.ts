import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import {
  chmod,
  mkdir,
  readdir,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { runTemp, type TempInput } from "../src/temp/cli.ts";
import { cleanEnv } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const now = new Date("2026-12-07T12:00:00Z");
const anHourAgo = new Date("2026-12-07T11:00:00Z");
const underAnHourAgo = new Date("2026-12-07T11:00:01Z");

/** Makes a folder holding a file, last modified at `modified`. */
async function makeFolder(path: string, modified = anHourAgo) {
  await mkdir(path, { recursive: true });
  await writeFile(join(path, "file"), "");
  await utimes(path, modified, modified);
}

/** Sweeps `tempFolder` as at `now`. */
async function sweep(tempFolder: string, input: Partial<TempInput> = {}) {
  const result = await runTemp({ args: ["sweep"], tempFolder, now, ...input });
  return { ...result, json: JSON.parse(result.stdout) };
}

/** Asserts that a sweep of `temp` removes nothing and leaves `names` in it. */
async function assertLeaves(
  temp: string,
  names: string[],
  input: Partial<TempInput> = {},
) {
  const result = await sweep(temp, input);
  assert.deepEqual(result.json, { removed: [], failed: [] });
  assert.equal(result.exitCode, 0);
  assert.deepEqual((await readdir(temp)).sort(), names);
}

describe("temp sweep", () => {
  test("removes scorpion-* folders an hour old, with what they hold, and reports them", async () => {
    const temp = await makeTempFolder("sweep");
    await makeFolder(join(temp, "scorpion-a"));
    await makeFolder(join(temp, "scorpion-b"));
    const result = await sweep(temp);
    assert.deepEqual(result.json, {
      removed: [join(temp, "scorpion-a"), join(temp, "scorpion-b")],
      failed: [],
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stderr, "");
    assert.deepEqual(await readdir(temp), []);
  });

  test("leaves a folder less than an hour old", async () => {
    const temp = await makeTempFolder("sweep");
    await makeFolder(join(temp, "scorpion-recent"), underAnHourAgo);
    await assertLeaves(temp, ["scorpion-recent"]);
  });

  test("leaves a folder whose name doesn't start with scorpion-", async () => {
    const temp = await makeTempFolder("sweep");
    const names = ["claude-1000", "my-scorpion-a", "scorpion"];
    for (const name of names) await makeFolder(join(temp, name));
    await assertLeaves(temp, names);
  });

  test("leaves a scorpion-* folder that isn't directly in the temp folder", async () => {
    const temp = await makeTempFolder("sweep");
    await makeFolder(join(temp, "other", "scorpion-nested"));
    await assertLeaves(temp, ["other"]);
    assert.deepEqual(await readdir(join(temp, "other")), ["scorpion-nested"]);
  });

  test("leaves a folder another user owns", async () => {
    const temp = await makeTempFolder("sweep");
    await makeFolder(join(temp, "scorpion-theirs"));
    const uid = (process.getuid?.() ?? 0) + 1;
    await assertLeaves(temp, ["scorpion-theirs"], { uid });
  });

  test("leaves a file with a matching name", async () => {
    const temp = await makeTempFolder("sweep");
    await writeFile(join(temp, "scorpion-file"), "");
    await utimes(join(temp, "scorpion-file"), anHourAgo, anHourAgo);
    await assertLeaves(temp, ["scorpion-file"]);
  });

  test("leaves a symbolic link with a matching name, and the folder it points to", async () => {
    const temp = await makeTempFolder("sweep");
    await makeFolder(join(temp, "target"));
    await symlink(join(temp, "target"), join(temp, "scorpion-link"));
    // The link itself is new, so a sweep a day on is what its age can't stop.
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await assertLeaves(temp, ["scorpion-link", "target"], { now: tomorrow });
    assert.deepEqual(await readdir(join(temp, "target")), ["file"]);
  });

  test("reports a folder it couldn't remove, removes the rest and exits 1", {
    skip: process.getuid?.() === 0 && "root can remove anything",
  }, async () => {
    const temp = await makeTempFolder("sweep");
    const stuck = join(temp, "scorpion-a-stuck");
    const locked = join(stuck, "locked");
    await makeFolder(locked);
    await chmod(locked, 0o500);
    await utimes(stuck, anHourAgo, anHourAgo);
    await makeFolder(join(temp, "scorpion-b"));

    // Unlocked again whatever happens, so the helper can remove it.
    const result = await sweep(temp).finally(() => chmod(locked, 0o700));
    assert.deepEqual(result.json.removed, [join(temp, "scorpion-b")]);
    assert.equal(result.json.failed.length, 1);
    assert.equal(result.json.failed[0].folder, stuck);
    assert.match(result.json.failed[0].reason, /EACCES/);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(await readdir(temp), ["scorpion-a-stuck"]);
  });

  test("doesn't count a folder already gone as a failure, or as removed", async () => {
    const temp = await makeTempFolder("sweep");
    const folders = Array.from({ length: 200 }, (_, i) =>
      join(temp, `scorpion-${String(i).padStart(3, "0")}`),
    );
    for (const folder of folders) await makeFolder(folder);
    const [first, last] = [folders[0], folders.at(-1)];
    assert.ok(first && last);

    // The sweep goes in name order, so once the first folder is gone it has
    // listed the last and is far from reaching it.
    let done = false;
    const sweeping = sweep(temp).finally(() => {
      done = true;
    });
    while (existsSync(first) && !done) await setImmediate();
    rmSync(last, { recursive: true });

    const result = await sweeping;
    assert.deepEqual(result.json, {
      removed: folders.slice(0, -1),
      failed: [],
    });
    assert.equal(result.exitCode, 0);
  });

  test("prints usage and exits 2 on anything but sweep", async () => {
    const temp = await makeTempFolder("sweep");
    await makeFolder(join(temp, "scorpion-a"));
    for (const args of [[], ["nope"], ["sweep", "extra"]]) {
      const result = await runTemp({ args, tempFolder: temp, now });
      assert.equal(result.exitCode, 2);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /Usage: temp sweep/);
    }
    assert.deepEqual(await readdir(temp), ["scorpion-a"]);
  });

  test("exits 2 when the temp folder can't be read", async () => {
    const temp = join(await makeTempFolder("sweep"), "missing");
    const result = await runTemp({ args: ["sweep"], tempFolder: temp, now });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /ENOENT/);
  });

  test("npm run temp -- sweep sweeps the system temp folder as of now", async () => {
    const temp = await makeTempFolder("sweep");
    await makeFolder(join(temp, "scorpion-old"), new Date("2026-01-01"));
    await makeFolder(join(temp, "scorpion-new"), new Date());
    const child = spawnSync("npm", ["run", "--silent", "temp", "--", "sweep"], {
      cwd: repoRoot,
      env: cleanEnv({ TMPDIR: temp }),
      encoding: "utf8",
    });
    assert.equal(child.status, 0, child.stderr);
    assert.deepEqual(JSON.parse(child.stdout), {
      removed: [join(temp, "scorpion-old")],
      failed: [],
    });
    assert.ok((await readdir(temp)).includes("scorpion-new"));
  });
});

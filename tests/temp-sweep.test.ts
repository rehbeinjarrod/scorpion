import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import {
  chmod,
  cp,
  lutimes,
  mkdir,
  readdir,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { setImmediate } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { runEvals } from "../src/evals/cli.ts";
import { runTemp, type TempInput } from "../src/temp/cli.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const now = new Date("2026-12-07T12:00:00Z");
const anHourAgo = new Date("2026-12-07T11:00:00Z");
const underAnHourAgo = new Date("2026-12-07T11:00:01Z");

async function makeFolder(path: string, modified = anHourAgo) {
  await mkdir(path, { recursive: true });
  await writeFile(join(path, "file"), "");
  await utimes(path, modified, modified);
}

async function sweep(tempFolder: string, input: Partial<TempInput> = {}) {
  const result = await runTemp({ args: ["sweep"], tempFolder, now, ...input });
  return { ...result, json: JSON.parse(result.stdout) };
}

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

async function untilGoneOrSettled(
  path: string,
  sweeping: Promise<unknown>,
): Promise<void> {
  let done = false;
  const finish = () => {
    done = true;
  };
  sweeping.then(finish, finish);
  while (existsSync(path) && !done) await setImmediate();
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
    const onceTheNewLinkIsADayOld = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await assertLeaves(temp, ["scorpion-link", "target"], {
      now: onceTheNewLinkIsADayOld,
    });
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
    const [firstByName, lastByName] = [folders[0], folders.at(-1)];
    assert.ok(firstByName && lastByName);

    const sweeping = sweep(temp);
    await untilGoneOrSettled(firstByName, sweeping);
    rmSync(lastByName, { recursive: true });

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

const evalCase = "evals/cases/a-skill/a-case";

async function makeEvalsRepo(): Promise<string> {
  const root = await makeTempFolder("sweep-repo");
  git(root, "init", "--quiet");
  const files = {
    "package.json": JSON.stringify({
      devDependencies: { "@anthropic-ai/claude-code": "2.1.337" },
    }),
    "evals/ledger.json": JSON.stringify({
      model: "claude-sonnet-5-5",
      judgeModel: "claude-haiku-5-5",
      cases: {},
    }),
    "scripts/wiki.ts": "",
    "scripts/specs.ts": "",
    "src/specs/test-reporter.ts": "",
    "src/file.md": "# A file\n",
    "evals/fixtures/wiki/file.md": "# A page\n",
    [`${evalCase}/case.yaml`]: "inputs: [src, evals/fixtures/wiki]\n",
  };
  for (const [file, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await writeFile(join(root, file), text);
  }
  return root;
}

async function setModified(path: string, modified: Date) {
  for (const name of await readdir(path, { recursive: true }))
    await lutimes(join(path, name), modified, modified);
  await utimes(path, modified, modified);
}

async function layWorkspace(path: string, modified = anHourAgo) {
  await mkdir(path, { recursive: true });
  const result = await runEvals({
    args: ["scaffold", evalCase, path],
    repoRoot: await makeEvalsRepo(),
    childEnv: cleanEnv(),
  });
  assert.deepEqual(result, { exitCode: 0, stdout: "", stderr: "" });
  await setModified(path, modified);
}

describe("temp sweep of the workspaces evals scaffold lays", () => {
  test("removes workspaces an hour old, at the top of the temp folder and nested in it, and reports them", async () => {
    const temp = await makeTempFolder("sweep");
    const top = join(temp, "workspace");
    const nested = join(temp, "claude", "session", "ws", "a-case");
    await layWorkspace(top);
    await layWorkspace(nested);
    const result = await sweep(temp);
    assert.deepEqual(result.json, { removed: [nested, top], failed: [] });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stderr, "");
    assert.deepEqual(await readdir(temp), ["claude"]);
    assert.deepEqual(await readdir(dirname(nested)), []);
  });

  test("removes a workspace whose scaffold was cut short", async () => {
    const temp = await makeTempFolder("sweep");
    const workspace = join(temp, "workspace");
    await mkdir(workspace);
    const root = await makeEvalsRepo();
    const overlay = join(root, evalCase, "workspace", "docs");
    await mkdir(overlay, { recursive: true });
    await writeFile(join(overlay, "research"), "a file where a folder is\n");
    await assert.rejects(
      runEvals({
        args: ["scaffold", evalCase, workspace],
        repoRoot: root,
        childEnv: cleanEnv(),
      }),
    );
    await setModified(workspace, anHourAgo);
    assert.deepEqual((await sweep(temp)).json.removed, [workspace]);
  });

  test("leaves a workspace where only a nested file changed within the hour", async () => {
    const temp = await makeTempFolder("sweep");
    const workspace = join(temp, "workspace");
    await layWorkspace(workspace);
    const nested = join(workspace, "docs", "research", "file.md");
    await utimes(nested, underAnHourAgo, underAnHourAgo);
    await assertLeaves(temp, ["workspace"]);
    assert.ok(existsSync(nested));
  });

  test("leaves a folder with no mark, however old", async () => {
    const temp = await makeTempFolder("sweep");
    const longAgo = new Date("2020-01-01");
    await makeFolder(join(temp, "project", "node_modules", "yaml"), longAgo);
    await setModified(join(temp, "project"), longAgo);
    await assertLeaves(temp, ["project"]);
    assert.ok(existsSync(join(temp, "project", "node_modules", "yaml")));
  });

  test("leaves a workspace another user owns", async () => {
    const temp = await makeTempFolder("sweep");
    await layWorkspace(join(temp, "workspace"));
    const uid = (process.getuid?.() ?? 0) + 1;
    await assertLeaves(temp, ["workspace"], { uid });
  });

  test("leaves a workspace reached only through a symbolic link, at any depth", async () => {
    const temp = await makeTempFolder("sweep");
    const outside = await makeTempFolder("sweep-outside");
    const workspace = join(outside, "workspace");
    await layWorkspace(workspace);
    await symlink(outside, join(temp, "to-its-parent"));
    await symlink(workspace, join(temp, "to-it"));
    await mkdir(join(temp, "folder"));
    await symlink(workspace, join(temp, "folder", "to-it"));
    await setModified(temp, anHourAgo);
    await assertLeaves(temp, ["folder", "to-it", "to-its-parent"]);
    assert.ok(existsSync(join(workspace, "package.json")));
  });

  test("leaves a folder whose node_modules links to a workspace's", async () => {
    const temp = await makeTempFolder("sweep");
    const workspace = join(await makeTempFolder("sweep-outside"), "workspace");
    await layWorkspace(workspace);
    const project = join(temp, "project");
    await makeFolder(project);
    await symlink(
      join(workspace, "node_modules"),
      join(project, "node_modules"),
    );
    await setModified(project, anHourAgo);
    await assertLeaves(temp, ["project"]);
  });

  test("leaves a workspace in a scorpion-* folder that is itself less than an hour old", async () => {
    const temp = await makeTempFolder("sweep");
    const running = join(temp, "scorpion-running");
    await layWorkspace(join(running, "workspace"));
    await utimes(running, underAnHourAgo, underAnHourAgo);
    await assertLeaves(temp, ["scorpion-running"]);
    assert.deepEqual(await readdir(running), ["workspace"]);
  });

  test("passes over folders it can't read, and sweeps the rest", {
    skip: process.getuid?.() === 0 && "root can read anything",
  }, async () => {
    const temp = await makeTempFolder("sweep");
    const unreadable = join(temp, "claude", "a-unreadable");
    const unsearchable = join(temp, "claude", "b-unsearchable");
    await layWorkspace(join(unreadable, "workspace"));
    await layWorkspace(join(unsearchable, "workspace"));
    const workspace = join(temp, "claude", "workspace");
    await layWorkspace(workspace);
    await chmod(unreadable, 0o300);
    await chmod(unsearchable, 0o600);

    const result = await sweep(temp).finally(async () => {
      await chmod(unreadable, 0o700);
      await chmod(unsearchable, 0o700);
    });
    assert.deepEqual(result.json, { removed: [workspace], failed: [] });
    assert.equal(result.exitCode, 0);
  });

  test("reports a workspace it couldn't remove, or whose age it can't tell, removes the rest and exits 1", {
    skip: process.getuid?.() === 0 && "root can remove anything",
  }, async () => {
    const temp = await makeTempFolder("sweep");
    const stuck = join(temp, "a-stuck");
    const unknown = join(temp, "b-unknown");
    const workspace = join(temp, "c-workspace");
    for (const path of [stuck, unknown, workspace]) await layWorkspace(path);
    const locked = [join(stuck, "src"), join(unknown, "src")] as const;
    await chmod(locked[0], 0o500);
    await chmod(locked[1], 0);

    const result = await sweep(temp).finally(async () => {
      for (const path of locked) await chmod(path, 0o700);
    });
    assert.deepEqual(result.json.removed, [workspace]);
    const { failed } = result.json as {
      failed: { folder: string; reason: string }[];
    };
    assert.deepEqual(
      failed.map(({ folder }) => folder),
      [stuck, unknown],
    );
    for (const { reason } of failed) assert.match(reason, /EACCES/);
    assert.equal(result.exitCode, 1);
    assert.ok(existsSync(join(unknown, "package.json")));
  });

  test("reports workspaces in name order, and doesn't count one already gone as a failure, or as removed", async () => {
    const temp = await makeTempFolder("sweep");
    const laid = join(await makeTempFolder("sweep-laid"), "workspace");
    await layWorkspace(laid);
    const workspaces = Array.from({ length: 100 }, (_, i) =>
      join(temp, `workspace-${String(i).padStart(3, "0")}`),
    );
    for (const workspace of workspaces.toReversed())
      await cp(laid, workspace, { recursive: true });
    await setModified(temp, anHourAgo);
    const [firstByName, lastByName] = [workspaces[0], workspaces.at(-1)];
    assert.ok(firstByName && lastByName);

    const sweeping = sweep(temp);
    await untilGoneOrSettled(firstByName, sweeping);
    rmSync(lastByName, { recursive: true });

    const result = await sweeping;
    assert.deepEqual(result.json, {
      removed: workspaces.slice(0, -1),
      failed: [],
    });
    assert.equal(result.exitCode, 0);
  });
});

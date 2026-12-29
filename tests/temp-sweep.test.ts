import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import {
  chmod,
  cp,
  lstat,
  lutimes,
  mkdir,
  readdir,
  rename,
  statfs,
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
import type { SweepResult } from "../src/temp/sweep.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const now = new Date("2026-12-07T12:00:00Z");
const anHourAgo = new Date("2026-12-07T11:00:00Z");
const underAnHourAgo = new Date("2026-12-07T11:00:01Z");

const emptyHome = await makeTempFolder("sweep-empty-home");

async function makeFolder(path: string, modified = anHourAgo) {
  await mkdir(path, { recursive: true });
  await writeFile(join(path, "file"), "");
  await utimes(path, modified, modified);
}

/** Seals a run's folder as `claude plugin eval --keep-temp` does. */
async function makeSealedRun(parent: string, modified = anHourAgo) {
  const run = join(parent, "claude-eval-1");
  await mkdir(join(run, "out"), { recursive: true });
  await writeFile(join(run, "out", "trace.jsonl"), "");
  await mkdir(join(run, "sealed", "home", "cwd"), { recursive: true });
  await writeFile(join(run, "sealed", "home", "cwd", "file"), "");
  await setModified(parent, modified);
  await chmod(join(run, "sealed"), 0);
  await chmod(run, 0o500);
  return run;
}

async function makeEvalFolder(path: string, { modified = anHourAgo } = {}) {
  await makeFolder(join(path, "run", "workspace"));
  await setModified(path, modified);
}

function unseal(folder: string) {
  spawnSync("chmod", ["-R", "u+rwx", folder]);
}

async function modeOf(path: string): Promise<number> {
  return (await lstat(path)).mode & 0o7777;
}

async function assertStillSealed(run: string) {
  assert.equal(await modeOf(run), 0o500);
  assert.equal(await modeOf(join(run, "sealed")), 0);
}

async function sweep(tempFolder: string, input: Partial<TempInput> = {}) {
  const result = await runTemp({
    args: ["sweep"],
    tempFolder,
    homeFolder: emptyHome,
    now,
    ...input,
  });
  return { ...result, ...splitSpace(result.stdout) };
}

function splitSpace(stdout: string) {
  const { space, ...json } = JSON.parse(stdout);
  return { space, json };
}

function npmRunSweep(tempFolder: string, homeFolder: string) {
  return spawnSync("npm", ["run", "--silent", "temp", "--", "sweep"], {
    cwd: repoRoot,
    env: cleanEnv({ TMPDIR: tempFolder, HOME: homeFolder }),
    encoding: "utf8",
  });
}

function assertFailed({ failed }: SweepResult, folders: string[]) {
  assert.deepEqual(
    failed.map(({ folder }) => folder),
    folders,
  );
  for (const { reason } of failed) assert.match(reason, /EACCES/);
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

  test("removes a scorpion-* folder holding a read-only folder with an unopenable one inside", async () => {
    const temp = await makeTempFolder("sweep");
    const folder = join(temp, "scorpion-evals-a");
    await makeSealedRun(folder);
    const result = await sweep(temp).finally(() => unseal(temp));
    assert.deepEqual(result.json, { removed: [folder], failed: [] });
    assert.equal(result.exitCode, 0);
    assert.deepEqual(await readdir(temp), []);
  });

  test("leaves the permissions of a sealed folder it doesn't remove, as less than an hour old or another user's", async () => {
    const temp = await makeTempFolder("sweep");
    const recent = join(temp, "scorpion-recent");
    const run = await makeSealedRun(recent, underAnHourAgo);
    const someoneElse = (process.getuid?.() ?? 0) + 1;
    const inTwoHours = new Date(now.getTime() + 2 * 60 * 60 * 1000);
    try {
      await assertLeaves(temp, ["scorpion-recent"]);
      await assertLeaves(temp, ["scorpion-recent"], {
        uid: someoneElse,
        now: inTwoHours,
      });
      await assertStillSealed(run);
    } finally {
      unseal(temp);
    }
  });

  test("changes nothing a link in a sealed folder it removes points to", async () => {
    const temp = await makeTempFolder("sweep");
    const outside = await makeTempFolder("sweep-outside");
    const target = join(outside, "target");
    await makeFolder(target);
    await chmod(join(target, "file"), 0o400);
    await chmod(target, 0o500);
    const folder = join(temp, "scorpion-evals-a");
    const sealed = join(folder, "claude-eval-1", "sealed");
    await mkdir(sealed, { recursive: true });
    await symlink(target, join(sealed, "a-link-to-a-folder"));
    await symlink(join(target, "file"), join(sealed, "a-link-to-a-file"));
    await makeSealedRun(folder);
    try {
      assert.deepEqual((await sweep(temp)).json.removed, [folder]);
      assert.equal(await modeOf(target), 0o500);
      assert.equal(await modeOf(join(target, "file")), 0o400);
      assert.deepEqual(await readdir(target), ["file"]);
    } finally {
      unseal(temp);
      unseal(outside);
    }
  });

  test("reports a folder it couldn't remove, removes the rest and exits 1", {
    skip: process.getuid?.() === 0 && "root can remove anything",
  }, async () => {
    const temp = await makeTempFolder("sweep");
    const stuck = [join(temp, "scorpion-a"), join(temp, "scorpion-b")];
    for (const folder of stuck) await makeFolder(folder);
    const workspace = join(temp, "claude", "workspace");
    await layWorkspace(workspace);
    await chmod(temp, 0o500);

    const result = await sweep(temp).finally(() => chmod(temp, 0o700));
    assert.deepEqual(result.json.removed, [workspace]);
    assertFailed(result.json, stuck);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(await readdir(temp), [
      "claude",
      "scorpion-a",
      "scorpion-b",
    ]);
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
      const result = await runTemp({
        args,
        tempFolder: temp,
        homeFolder: emptyHome,
        now,
      });
      assert.equal(result.exitCode, 2);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /Usage: temp sweep/);
    }
    assert.deepEqual(await readdir(temp), ["scorpion-a"]);
  });

  test("exits 2 when the temp folder can't be read", async () => {
    const temp = join(await makeTempFolder("sweep"), "missing");
    const result = await runTemp({
      args: ["sweep"],
      tempFolder: temp,
      homeFolder: emptyHome,
      now,
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /ENOENT/);
  });

  test("npm run temp -- sweep sweeps the system temp folder as of now", async () => {
    const temp = await makeTempFolder("sweep");
    await makeFolder(join(temp, "scorpion-old"), new Date("2026-01-01"));
    await makeFolder(join(temp, "scorpion-new"), new Date());
    const child = npmRunSweep(temp, emptyHome);
    assert.equal(child.status, 0, child.stderr);
    assert.deepEqual(splitSpace(child.stdout).json, {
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

  test("removes a workspace holding a sealed folder, and one holding a folder it can list but not search", async () => {
    const temp = await makeTempFolder("sweep");
    const sealed = join(temp, "a-sealed");
    const unsearchable = join(temp, "b-unsearchable");
    await layWorkspace(sealed);
    await layWorkspace(unsearchable);
    await makeSealedRun(sealed);
    await chmod(join(unsearchable, "src"), 0o600);
    const result = await sweep(temp).finally(() => unseal(temp));
    assert.deepEqual(result.json, {
      removed: [sealed, unsearchable],
      failed: [],
    });
    assert.equal(result.exitCode, 0);
    assert.deepEqual(await readdir(temp), []);
  });

  test("leaves a workspace holding a sealed folder, permissions and all, when that folder or a file beside it changed within the hour", async () => {
    for (const changed of ["claude-eval-1/sealed", "z-file"]) {
      const temp = await makeTempFolder("sweep");
      const workspace = join(temp, "workspace");
      await layWorkspace(workspace);
      const run = await makeSealedRun(workspace);
      await writeFile(join(workspace, "z-file"), "");
      for (const name of ["z-file", "."])
        await utimes(join(workspace, name), anHourAgo, anHourAgo);
      const path = join(workspace, changed);
      await utimes(path, underAnHourAgo, underAnHourAgo);
      try {
        await assertLeaves(temp, ["workspace"]);
        await assertStillSealed(run);
      } finally {
        unseal(temp);
      }
    }
  });

  test("reports a workspace whose age it can't tell because a path in it is too long to read, and leaves it whole", async () => {
    const temp = await makeTempFolder("sweep");
    const outside = await makeTempFolder("sweep-outside");
    const workspace = join(temp, "workspace");
    await layWorkspace(workspace);
    const halfTheLongestPath = Array(10).fill("d".repeat(220));
    const upper = join(workspace, ...halfTheLongestPath);
    const lower = join(outside, "lower");
    await mkdir(upper, { recursive: true });
    await mkdir(join(lower, ...halfTheLongestPath), { recursive: true });
    await setModified(workspace, anHourAgo);
    await setModified(lower, anHourAgo);
    await rename(lower, join(upper, "lower"));
    await utimes(upper, anHourAgo, anHourAgo);
    const before = await readdir(workspace);
    try {
      const result = await sweep(temp);
      assert.deepEqual(result.json.removed, []);
      assert.equal(result.json.failed.length, 1);
      assert.equal(result.json.failed[0].folder, workspace);
      assert.match(result.json.failed[0].reason, /ENAMETOOLONG/);
      assert.equal(result.exitCode, 1);
      assert.deepEqual(await readdir(workspace), before);
    } finally {
      spawnSync("rm", ["-rf", workspace]);
    }
  });

  test("reports a workspace it couldn't remove, removes the rest and exits 1", {
    skip: process.getuid?.() === 0 && "root can remove anything",
  }, async () => {
    const temp = await makeTempFolder("sweep");
    const locked = join(temp, "a-locked");
    const stuck = [join(locked, "a"), join(locked, "b")];
    const workspace = join(temp, "b-workspace");
    for (const path of [...stuck, workspace]) await layWorkspace(path);
    await chmod(locked, 0o500);

    const result = await sweep(temp).finally(() => chmod(locked, 0o700));
    assert.deepEqual(result.json.removed, [workspace]);
    assertFailed(result.json, stuck);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(await readdir(temp), ["a-locked"]);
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

describe("temp sweep of the folders evals run makes in the home folder", () => {
  const someoneElse = (process.getuid?.() ?? 0) + 1;

  async function assertHomeKeeps(
    home: string,
    names: string[],
    input: Partial<TempInput> = {},
  ) {
    const result = await sweep(await makeTempFolder("sweep"), {
      homeFolder: home,
      ...input,
    });
    assert.deepEqual(result.json, { removed: [], failed: [] });
    assert.equal(result.exitCode, 0);
    assert.deepEqual((await readdir(home)).sort(), names);
  }

  test("removes .scorpion-evals-* folders an hour old, and lists them by full path after the temp folder's", async () => {
    const temp = await makeTempFolder("sweep");
    const home = await makeTempFolder("sweep-home");
    await makeFolder(join(temp, "scorpion-a"));
    const folders = [
      join(home, ".scorpion-evals-a"),
      join(home, ".scorpion-evals-b"),
    ];
    for (const folder of folders) await makeEvalFolder(folder);
    const result = await sweep(temp, { homeFolder: home });
    assert.deepEqual(result.json, {
      removed: [join(temp, "scorpion-a"), ...folders],
      failed: [],
    });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stderr, "");
    assert.deepEqual(await readdir(home), []);
  });

  test("leaves an eval folder where only something nested changed within the hour", async () => {
    const home = await makeTempFolder("sweep-home");
    const folder = join(home, ".scorpion-evals-running");
    await makeEvalFolder(folder);
    const nested = join(folder, "run", "workspace", "file");
    await utimes(nested, underAnHourAgo, underAnHourAgo);
    await assertHomeKeeps(home, [".scorpion-evals-running"]);
    assert.ok(existsSync(nested));
  });

  test("removes an eval folder holding a sealed run an hour old", async () => {
    const home = await makeTempFolder("sweep-home");
    const folder = join(home, ".scorpion-evals-sealed");
    await makeSealedRun(folder);
    const result = await sweep(await makeTempFolder("sweep"), {
      homeFolder: home,
    }).finally(() => unseal(home));
    assert.deepEqual(result.json, { removed: [folder], failed: [] });
    assert.deepEqual(await readdir(home), []);
  });

  test("leaves an eval folder sealed when the folder in it that can't be opened changed within the hour", async () => {
    const home = await makeTempFolder("sweep-home");
    const run = await makeSealedRun(join(home, ".scorpion-evals-sealed"));
    await utimes(join(run, "sealed"), underAnHourAgo, underAnHourAgo);
    try {
      await assertHomeKeeps(home, [".scorpion-evals-sealed"]);
      await assertStillSealed(run);
    } finally {
      unseal(home);
    }
  });

  test("leaves an eval folder another user owns", async () => {
    const home = await makeTempFolder("sweep-home");
    await makeEvalFolder(join(home, ".scorpion-evals-theirs"));
    await assertHomeKeeps(home, [".scorpion-evals-theirs"], {
      uid: someoneElse,
    });
  });

  test("leaves a file or symbolic link named like an eval folder, and what the link points to", async () => {
    const home = await makeTempFolder("sweep-home");
    const target = join(await makeTempFolder("sweep-outside"), "target");
    await makeEvalFolder(target);
    await writeFile(join(home, ".scorpion-evals-file"), "");
    await symlink(target, join(home, ".scorpion-evals-link"));
    await setModified(home, anHourAgo);
    await assertHomeKeeps(home, [
      ".scorpion-evals-file",
      ".scorpion-evals-link",
    ]);
    assert.deepEqual(await readdir(target), ["run"]);
  });

  test("leaves everything else in the home folder, however old", async () => {
    const home = await makeTempFolder("sweep-home");
    await makeFolder(join(home, ".scorpion-evals"));
    await makeFolder(join(home, "scorpion-a"));
    await makeEvalFolder(join(home, "projects", ".scorpion-evals-nested"));
    await layWorkspace(join(home, "workspace"));
    await setModified(home, new Date("2020-01-01"));
    await assertHomeKeeps(home, [
      ".scorpion-evals",
      "projects",
      "scorpion-a",
      "workspace",
    ]);
    assert.deepEqual(await readdir(join(home, "projects")), [
      ".scorpion-evals-nested",
    ]);
  });

  test("leaves a .scorpion-evals-* folder in the temp folder", async () => {
    const temp = await makeTempFolder("sweep");
    await makeEvalFolder(join(temp, ".scorpion-evals-a"));
    await assertLeaves(temp, [".scorpion-evals-a"]);
  });

  test("goes by a scorpion-* folder's own last change in the temp folder, even when something nested is newer", async () => {
    const temp = await makeTempFolder("sweep");
    const folder = join(temp, "scorpion-a");
    await makeFolder(folder);
    await utimes(join(folder, "file"), underAnHourAgo, underAnHourAgo);
    assert.deepEqual((await sweep(temp)).json.removed, [folder]);
  });

  test("reports an eval folder it couldn't remove after the temp folder's failures, and exits 1", {
    skip: process.getuid?.() === 0 && "root can remove anything",
  }, async () => {
    const temp = await makeTempFolder("sweep");
    const home = await makeTempFolder("sweep-home");
    const stuck = [
      join(temp, "scorpion-a"),
      join(home, ".scorpion-evals-a"),
      join(home, ".scorpion-evals-b"),
    ];
    for (const folder of stuck) await makeFolder(folder);
    await setModified(home, anHourAgo);
    await chmod(temp, 0o500);
    await chmod(home, 0o500);
    const result = await sweep(temp, { homeFolder: home }).finally(async () => {
      await chmod(temp, 0o700);
      await chmod(home, 0o700);
    });
    assert.deepEqual(result.json.removed, []);
    assertFailed(result.json, stuck);
    assert.equal(result.exitCode, 1);
  });

  test("sweeps the temp folder when the home folder can't be read, and says so", async () => {
    const temp = await makeTempFolder("sweep");
    await makeFolder(join(temp, "scorpion-a"));
    const home = join(await makeTempFolder("sweep-home"), "missing");
    const result = await sweep(temp, { homeFolder: home });
    const { unread, ...rest } = result.json;
    assert.deepEqual(rest, {
      removed: [join(temp, "scorpion-a")],
      failed: [],
    });
    assert.equal(unread.folder, home);
    assert.match(unread.reason, /ENOENT/);
    assert.equal(result.exitCode, 0);
    assert.deepEqual(await readdir(temp), []);
  });

  test("says so when the home folder can be listed but not entered", {
    skip: process.getuid?.() === 0 && "root can enter anything",
  }, async () => {
    const home = await makeTempFolder("sweep-home");
    await makeEvalFolder(join(home, ".scorpion-evals-a"));
    await chmod(home, 0o600);
    const result = await sweep(await makeTempFolder("sweep"), {
      homeFolder: home,
    }).finally(() => chmod(home, 0o700));
    assert.equal(result.json.unread.folder, home);
    assert.match(result.json.unread.reason, /EACCES/);
    assert.deepEqual(await readdir(home), [".scorpion-evals-a"]);
  });

  test("npm run temp -- sweep sweeps the user's home folder as of now", async () => {
    const home = await makeTempFolder("sweep-home");
    const old = join(home, ".scorpion-evals-old");
    await makeEvalFolder(old, { modified: new Date("2026-01-01") });
    await makeEvalFolder(join(home, ".scorpion-evals-new"), {
      modified: new Date(),
    });
    const child = npmRunSweep(await makeTempFolder("sweep"), home);
    assert.equal(child.status, 0, child.stderr);
    assert.deepEqual(splitSpace(child.stdout).json, {
      removed: [old],
      failed: [],
    });
    assert.ok((await readdir(home)).includes(".scorpion-evals-new"));
  });

  test("describes the home folder in its help", async () => {
    const { stdout } = await runTemp({ args: ["sweep", "--help"] });
    const help = stdout.replace(/\s+/g, " ");
    assert.match(
      help,
      /removes the \.scorpion-evals-\* folders a killed evals run left directly in the home folder, once nothing in one has changed for an hour\./,
    );
    assert.match(
      help,
      /When the home folder can't be read, it sweeps the temp folder all the same, and gives the reason under unread\./,
    );
  });

  test("describes the permission change in its help", async () => {
    const { stdout } = await runTemp({ args: ["sweep", "--help"] });
    assert.match(
      stdout.replace(/\s+/g, " "),
      /Once it has decided to remove any of these, and only then, it gives the owner full permissions on the folders in it when one blocks the removal, such as one claude plugin eval --keep-temp sealed\. It changes only folders the current user owns, and nothing through a symbolic link\. A folder it decides to leave keeps its permissions\./,
    );
  });
});

describe("temp sweep's report of how full the temp folder is", () => {
  const fileSystem = { bsize: 4096, blocks: 1000, bfree: 250 };
  const space = { used: 750 * 4096, total: 1000 * 4096 };

  test("gives the used and total bytes of the temp folder's file system", async () => {
    const temp = await makeTempFolder("sweep");
    const result = await sweep(temp, {
      statFileSystem: async (path) =>
        path === temp ? fileSystem : { bsize: 1, blocks: 1, bfree: 1 },
    });
    assert.deepEqual(result.space, space);
    assert.equal(result.exitCode, 0);
  });

  test("reads the space after everything it removes is gone", async () => {
    const temp = await makeTempFolder("sweep");
    const home = await makeTempFolder("sweep-home");
    await makeFolder(join(temp, "scorpion-a"));
    await layWorkspace(join(temp, "workspace"));
    await makeEvalFolder(join(home, ".scorpion-evals-a"));
    const result = await sweep(temp, {
      homeFolder: home,
      statFileSystem: async () => {
        const left = [...(await readdir(temp)), ...(await readdir(home))];
        return { bsize: 1, blocks: 10, bfree: 10 - left.length };
      },
    });
    assert.equal(result.json.removed.length, 3);
    assert.deepEqual(result.space, { used: 0, total: 10 });
  });

  test("gives the space when it couldn't remove a folder, and still exits 1", {
    skip: process.getuid?.() === 0 && "root can remove anything",
  }, async () => {
    const temp = await makeTempFolder("sweep");
    await makeFolder(join(temp, "scorpion-a"));
    await chmod(temp, 0o500);
    const result = await sweep(temp, {
      statFileSystem: async () => fileSystem,
    }).finally(() => chmod(temp, 0o700));
    assertFailed(result.json, [join(temp, "scorpion-a")]);
    assert.deepEqual(result.space, space);
    assert.equal(result.exitCode, 1);
  });

  test("leaves the space out, and still succeeds, when the system can't give it", async () => {
    const cannotGive = {
      "an error": async () => {
        throw new Error("ENOSYS: function not implemented, statfs");
      },
      "a file system of no size": async () => ({
        bsize: 4096,
        blocks: 0,
        bfree: 0,
      }),
    };
    for (const [name, statFileSystem] of Object.entries(cannotGive)) {
      const temp = await makeTempFolder("sweep");
      await makeFolder(join(temp, "scorpion-a"));
      const result = await sweep(temp, { statFileSystem });
      assert.deepEqual(
        JSON.parse(result.stdout),
        { removed: [join(temp, "scorpion-a")], failed: [] },
        name,
      );
      assert.equal(result.exitCode, 0, name);
      assert.equal(result.stderr, "", name);
    }
  });

  test("npm run temp -- sweep reads the real file system", async () => {
    const temp = await makeTempFolder("sweep");
    const child = npmRunSweep(temp, emptyHome);
    assert.equal(child.status, 0, child.stderr);
    const { bsize, blocks } = await statfs(temp);
    const { space } = splitSpace(child.stdout);
    assert.equal(space.total, bsize * blocks);
    assert.ok(space.used > 0 && space.used <= space.total);
  });

  test("describes the space in its help", async () => {
    const { stdout } = await runTemp({ args: ["sweep", "--help"] });
    assert.match(
      stdout.replace(/\s+/g, " "),
      /Under space it gives the used and total bytes of the file system holding the temp folder, read after the sweep, and leaves them out when the system can't give them\. They are the file system's, not the current user's quota on it\./,
    );
  });
});

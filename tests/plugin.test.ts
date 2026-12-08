import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import {
  chmod,
  copyFile,
  readdir,
  readFile,
  symlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runCheckGenerated } from "../scripts/generated.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";
import { makeTestWiki } from "./helpers/test-wiki.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const pluginRoot = join(repoRoot, "plugin");

/** The plugin's SessionStart command, as its hooks file declares it. */
async function sessionStartCommand(): Promise<string> {
  const hooks = JSON.parse(
    await readFile(join(pluginRoot, "hooks", "hooks.json"), "utf8"),
  );
  const commands = hooks.hooks.SessionStart.flatMap(
    (group: { hooks: { command: string }[] }) =>
      group.hooks.map((hook) => hook.command),
  );
  assert.equal(commands.length, 1);
  return commands[0];
}

/**
 * Runs the SessionStart command the way Claude Code does, with the plugin
 * root set, and `PATH` holding only `bin`.
 */
async function runSessionStart(bin: string) {
  const child = spawnSync("/bin/sh", ["-c", await sessionStartCommand()], {
    env: { PATH: bin, CLAUDE_PLUGIN_ROOT: pluginRoot },
    input: JSON.stringify({ hook_event_name: "SessionStart" }),
    encoding: "utf8",
  });
  return { exitCode: child.status, stdout: child.stdout, stderr: child.stderr };
}

/** A folder for `PATH` holding `sh`, and nothing else. */
async function binWithoutNode(): Promise<string> {
  const bin = await makeTempFolder("bin");
  await symlink("/bin/sh", join(bin, "sh"));
  return bin;
}

/** A folder for `PATH` holding `sh` and a fake `node` reporting `version`. */
async function binWithNode(version: string): Promise<string> {
  const bin = await binWithoutNode();
  const node = join(bin, "node");
  await writeFile(node, `#!/bin/sh\nprintf '%s\\n' '${version}'\n`);
  await chmod(node, 0o755);
  return bin;
}

function assertExplainsNode(result: {
  exitCode: number | null;
  stdout: string;
}) {
  assert.equal(result.exitCode, 0);
  const output = JSON.parse(result.stdout);
  assert.match(output.systemMessage, /Node\.js 22\.18 or later/);
  assert.equal(output.hookSpecificOutput.hookEventName, "SessionStart");
  assert.match(output.hookSpecificOutput.additionalContext, /Node\.js/);
}

describe("plugin SessionStart node check", () => {
  test("explains a missing node", async () => {
    assertExplainsNode(await runSessionStart(await binWithoutNode()));
  });

  test("explains a node older than 22.18", async () => {
    assertExplainsNode(await runSessionStart(await binWithNode("v22.17.1")));
    assertExplainsNode(await runSessionStart(await binWithNode("v20.19.0")));
    assertExplainsNode(await runSessionStart(await binWithNode("v22")));
  });

  test("prints valid JSON whatever node prints", async () => {
    const odd = 'v1 "quoted" \\ back\tslash';
    assertExplainsNode(await runSessionStart(await binWithNode(odd)));
  });

  test("says nothing when node is 22.18 or later", async () => {
    for (const version of ["v22.18.0", "v24.1.0", "v100.0.0"]) {
      const result = await runSessionStart(await binWithNode(version));
      assert.deepEqual(result, { exitCode: 0, stdout: "", stderr: "" });
    }
  });
});

/**
 * Copies a committed bundle alone into a fresh temporary folder, with no
 * `node_modules` beside it or above it, and returns its path. Run in place,
 * Node would resolve a bare import from the repo's `node_modules`, so a
 * runtime dependency would go unnoticed.
 */
async function isolatedBundle(name: string): Promise<string> {
  const dir = await makeTempFolder("bundle");
  const bundle = join(dir, name);
  await copyFile(join(pluginRoot, "dist", name), bundle);
  return bundle;
}

describe("plugin bundle", () => {
  // A new bundle needs its own run test below, beside the wiki bundle's.
  test("the wiki bundle is the only committed bundle", async () => {
    assert.deepEqual(await readdir(join(pluginRoot, "dist")), ["wiki.mjs"]);
    // Nor does the build make one that isn't committed yet.
    const { stderr } = await runCheckGenerated({ root: repoRoot });
    assert.doesNotMatch(stderr, /plugin\/dist\/\S+ is missing/);
  });

  test("the committed wiki bundle runs on its own", async () => {
    const cwd = await makeTestWiki({
      "index.md": "# Research index\n",
      "log.md": "# Research log\n",
    });
    const child = spawnSync(
      process.execPath,
      [await isolatedBundle("wiki.mjs"), "lint"],
      { cwd, encoding: "utf8" },
    );
    assert.equal(child.stderr, "");
    assert.equal(child.status, 0);
    assert.deepEqual(JSON.parse(child.stdout), { findings: [] });
  });

  test("the committed wiki bundle does nothing in a hook with no wiki", async () => {
    const cwd = await makeTempFolder("no-wiki");
    const child = spawnSync(
      process.execPath,
      [await isolatedBundle("wiki.mjs"), "hook", "guard"],
      { cwd, input: "{}", encoding: "utf8" },
    );
    assert.equal(child.status, 0);
    assert.deepEqual(JSON.parse(child.stdout), {});
  });
});

describe("plugin manifest", () => {
  // Strict validation fails without them. The version is bumped as shipped
  // content changes, so only its shape is pinned.
  test("plugin.json has a semver version and an author with a name", async () => {
    const manifest = JSON.parse(
      await readFile(join(pluginRoot, ".claude-plugin", "plugin.json"), "utf8"),
    );
    assert.match(manifest.version ?? "", /^\d+\.\d+\.\d+$/);
    assert.match(manifest.author?.name ?? "", /\S/);
  });
});

describe("plugin layout", () => {
  // claude.ai and Cowork refuse a plugin with a top-level `bin/`.
  for (const [name, root] of [
    ["the repo", repoRoot],
    ["plugin/", pluginRoot],
  ] as const) {
    test(`${name} has no top-level bin/`, () => {
      assert.equal(existsSync(join(root, "bin")), false);
    });
  }
});

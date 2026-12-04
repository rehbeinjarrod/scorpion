import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmod, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { makeTestWiki } from "./helpers/test-wiki.ts";

const pluginRoot = fileURLToPath(new URL("../plugin/", import.meta.url));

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
  const bin = await mkdtemp(join(tmpdir(), "scorpion-bin-"));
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

describe("plugin bundle", () => {
  test("the committed wiki bundle runs on its own", async () => {
    const cwd = await makeTestWiki({
      "index.md": "# Research index\n",
      "log.md": "# Research log\n",
    });
    const child = spawnSync(
      process.execPath,
      [join(pluginRoot, "dist", "wiki.mjs"), "lint"],
      { cwd, encoding: "utf8" },
    );
    assert.equal(child.stderr, "");
    assert.equal(child.status, 0);
    assert.deepEqual(JSON.parse(child.stdout), { findings: [] });
  });

  test("the committed wiki bundle does nothing in a hook with no wiki", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "scorpion-no-wiki-"));
    const child = spawnSync(
      process.execPath,
      [join(pluginRoot, "dist", "wiki.mjs"), "hook", "guard"],
      { cwd, input: "{}", encoding: "utf8" },
    );
    assert.equal(child.status, 0);
    assert.deepEqual(JSON.parse(child.stdout), {});
  });
});

import assert from "node:assert/strict";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import {
  type CheckOutput,
  hookReadsStdin,
  runCheck,
} from "../src/check/cli.ts";
import {
  assertSilent,
  denial,
  hooksRunning,
  runAsSettingsRun,
} from "./helpers/hook-guard.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const checkout = "/work/scorpion";

function hookInput(
  tool: string,
  filePath: string,
  cwd: string = checkout,
): string {
  return JSON.stringify({
    session_id: "test",
    hook_event_name: "PreToolUse",
    cwd,
    tool_name: tool,
    tool_input:
      tool === "Write"
        ? { file_path: filePath, content: "{}" }
        : { file_path: filePath, old_string: "a", new_string: "b" },
  });
}

async function hookGenerated(stdin?: string): Promise<CheckOutput> {
  return runCheck({
    args: ["hook", "generated"],
    repoRoot: checkout,
    steps: [],
    ...(stdin === undefined ? {} : { stdin }),
  });
}

describe("check hook generated", () => {
  test("refuses an Edit or Write in schemas/ or plugin/dist/, by absolute or relative path", async () => {
    for (const tool of ["Edit", "Write"])
      for (const path of [
        "schemas/doc.json",
        "./schemas/new.json",
        `${checkout}/schemas/doc.json`,
        "plugin/dist/wiki.mjs",
        `${checkout}/plugin/dist/third-party-notices.txt`,
        `${checkout}/plugin/dist/nested/file.js`,
      ])
        denial(await hookGenerated(hookInput(tool, path)), `${tool} ${path}`);
  });

  test("resolves a relative path against the hook's cwd", async () => {
    denial(
      await hookGenerated(
        hookInput("Edit", "../schemas/doc.json", `${checkout}/src`),
      ),
      "../schemas/doc.json from src",
    );
    denial(
      await hookGenerated(
        hookInput("Edit", "dist/wiki.mjs", `${checkout}/plugin`),
      ),
      "dist/wiki.mjs from plugin",
    );
  });

  test("the reason for schemas/ names src/schemas/ and npm run build", async () => {
    const reason = denial(
      await hookGenerated(hookInput("Edit", "schemas/doc.json")),
      "schemas",
    );
    assert.match(reason, /`src\/schemas\/`/);
    assert.match(reason, /`npm run build`/);
  });

  test("the reason for plugin/dist/ names the bundles' entry points and npm run build", async () => {
    const reason = denial(
      await hookGenerated(hookInput("Write", "plugin/dist/wiki.mjs")),
      "plugin/dist",
    );
    assert.match(reason, /`scripts\/bundles\.ts`/);
    assert.match(reason, /`npm run build`/);
  });

  test("lets every other file through, silently", async () => {
    for (const path of [
      "src/schemas/doc.ts",
      "schemas",
      "schemas.json",
      "schemasx/doc.json",
      "plugin/dist",
      "plugin/distx/wiki.mjs",
      "plugin/skills/ask/SKILL.md",
      "plugin/LICENSE",
      "docs/schemas/doc.json",
      "src/plugin/dist/a.ts",
      "/elsewhere/schemas/doc.json",
      `${checkout}/../schemas/doc.json`,
      `${checkout}-other/schemas/doc.json`,
    ])
      assertSilent(await hookGenerated(hookInput("Edit", path)), path);
  });

  test("lets the edit through, silently, on input it can't read", async () => {
    for (const stdin of [
      undefined,
      "",
      "schemas/doc.json",
      "null",
      '"schemas/doc.json"',
      "[]",
      "{}",
      '{"tool_input":null}',
      '{"tool_input":"schemas/doc.json"}',
      '{"tool_input":{}}',
      '{"tool_input":{"file_path":""}}',
      '{"tool_input":{"file_path":["schemas/doc.json"]}}',
    ])
      assertSilent(await hookGenerated(stdin), String(stdin));
  });

  test("with no cwd in the input, resolves a relative path against the repo", async () => {
    denial(
      await hookGenerated('{"tool_input":{"file_path":"schemas/doc.json"}}'),
      "no cwd",
    );
    denial(
      await hookGenerated(
        '{"cwd":7,"tool_input":{"file_path":"schemas/doc.json"}}',
      ),
      "a cwd that isn't a string",
    );
  });

  test("takes no arguments after its mode", async () => {
    const result = await runCheck({
      args: ["hook", "generated", "--skip"],
      repoRoot: checkout,
      steps: [],
    });
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /check hook generated/);
  });

  test("its script reads stdin for hook push, hook generated and hook review only", () => {
    assert.equal(hookReadsStdin(["hook", "push"]), true);
    assert.equal(hookReadsStdin(["hook", "generated"]), true);
    assert.equal(hookReadsStdin(["hook", "review"]), true);
    for (const args of [
      [],
      ["hook"],
      ["hook", "stop"],
      ["push"],
      ["generated"],
      ["nonsense", "generated"],
    ])
      assert.equal(hookReadsStdin(args), false, args.join(" "));
  });

  test("the usage text covers it", async () => {
    const result = await runCheck({
      args: ["nonsense"],
      repoRoot: checkout,
      steps: [],
    });
    assert.match(result.stderr, /^ {7}check hook generated$/m);
    assert.match(result.stderr, /^check hook generated: /m);
  });
});

describe("check hook generated's wiring", () => {
  const pattern = /\bhook generated\b/;
  const command =
    'cd "$CLAUDE_PROJECT_DIR" && node scripts/check.ts hook generated || exit 1';

  test("the repo's settings run it before Edit and Write on each folder, four handlers in all", async () => {
    const wired = await hooksRunning(".claude/settings.json", pattern);
    assert.deepEqual(
      wired.map(({ event, hook }) => ({
        event,
        if: hook.if,
        type: hook.type,
        command: hook.command,
      })),
      [
        "Edit(schemas/**)",
        "Write(schemas/**)",
        "Edit(plugin/dist/**)",
        "Write(plugin/dist/**)",
      ].map((condition) => ({
        event: "PreToolUse",
        if: condition,
        type: "command",
        command,
      })),
    );
    for (const { matcher } of wired) assert.equal(matcher, "Edit|Write");
  });

  test("the shipped plugin doesn't run it", async () => {
    assert.deepEqual(
      await hooksRunning("plugin/hooks/hooks.json", pattern),
      [],
    );
    assert.doesNotMatch(
      await readFile(
        join(repoRoot, "plugin/.claude-plugin/plugin.json"),
        "utf8",
      ),
      /\bhook generated\b/,
    );
  });

  test("the settings' command refuses the edit in a checkout with no node_modules", async () => {
    const cwd = await makeTempFolder("generated");
    await mkdir(join(cwd, "scripts"));
    await cp(
      join(repoRoot, "scripts", "check.ts"),
      join(cwd, "scripts", "check.ts"),
    );
    await cp(join(repoRoot, "src", "check"), join(cwd, "src", "check"), {
      recursive: true,
    });
    denial(
      await runAsSettingsRun(
        pattern,
        cwd,
        hookInput("Edit", "schemas/doc.json", cwd),
      ),
      "schemas/doc.json",
    );
    assert.deepEqual(
      await runAsSettingsRun(
        pattern,
        cwd,
        hookInput("Edit", "src/schemas/doc.ts", cwd),
      ),
      { exitCode: 0, stdout: "", stderr: "" },
    );
  });

  test("the settings' command lets the edit through when the guard crashes or its mode is missing", async () => {
    const cwd = await makeTempFolder("generated");
    await mkdir(join(cwd, "scripts"));
    for (const script of ["throw new Error('crash');", "process.exit(2);"]) {
      await writeFile(join(cwd, "scripts", "check.ts"), script);
      const result = await runAsSettingsRun(
        pattern,
        cwd,
        hookInput("Edit", "schemas/doc.json", cwd),
      );
      assert.equal(result.exitCode, 1, script);
      assert.equal(result.stdout, "", script);
    }
  });
});

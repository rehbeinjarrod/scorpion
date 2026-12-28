import assert from "node:assert/strict";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type CheckOutput, runCheck } from "../src/check/cli.ts";
import {
  assertSilent,
  type HookResult,
  hooksRunning,
  runAsSettingsRun,
} from "./helpers/hook-guard.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

function skillCall(skill: string): string {
  return JSON.stringify({
    session_id: "test",
    cwd: repoRoot,
    hook_event_name: "PostToolUse",
    tool_name: "Skill",
    tool_input: { skill, args: "main" },
    tool_response: { success: true, commandName: skill },
  });
}

function typedCommand(name: string): string {
  return JSON.stringify({
    session_id: "test",
    cwd: repoRoot,
    hook_event_name: "UserPromptExpansion",
    expansion_type: "slash_command",
    command_name: name,
    command_args: "main",
    command_source: "plugin",
    prompt: `/${name} main`,
  });
}

async function hookReview(stdin?: string): Promise<CheckOutput> {
  return runCheck({
    args: ["hook", "review"],
    repoRoot,
    steps: [],
    ...(stdin === undefined ? {} : { stdin }),
  });
}

function reminder(result: HookResult, event: string, message: string): string {
  assert.equal(result.exitCode, 0, message);
  assert.equal(result.stderr, "", message);
  assert.notEqual(result.stdout, "", `no reminder: ${message}`);
  const { hookSpecificOutput, ...rest } = JSON.parse(result.stdout);
  assert.deepEqual(rest, {}, message);
  const { hookEventName, additionalContext, ...others } = hookSpecificOutput;
  assert.equal(hookEventName, event, message);
  assert.deepEqual(others, {}, message);
  return additionalContext;
}

const codeReviews = [
  "code-review",
  "mattpocock-skills:code-review",
  "another-plugin:code-review",
];

const otherSkills = [
  "finish-build",
  "spec-review",
  "security-review",
  "code-reviewer",
  "my-code-review",
  "code-review:other",
  "mattpocock-skills:implement",
  "mattpocock-skills:my-code-review",
  "",
];

describe("check hook review", () => {
  test("reminds the agent to call finish-build when code-review is called through the Skill tool", async () => {
    for (const skill of codeReviews)
      assert.match(
        reminder(await hookReview(skillCall(skill)), "PostToolUse", skill),
        /once you have acted on this review, call the `finish-build` skill/,
      );
  });

  test("gives the same reminder when the code-review command is typed", async () => {
    const called = reminder(
      await hookReview(skillCall("code-review")),
      "PostToolUse",
      "called",
    );
    for (const name of codeReviews)
      assert.equal(
        reminder(
          await hookReview(typedCommand(name)),
          "UserPromptExpansion",
          name,
        ),
        called,
      );
  });

  test("the reminder says it applies only when building a ticket", async () => {
    const text = reminder(
      await hookReview(skillCall("code-review")),
      "PostToolUse",
      "called",
    );
    assert.match(text, /^If you are building a ticket, /);
    assert.match(text, /For any other review, ignore this reminder\.$/);
  });

  test("is silent on every other skill, command, tool and event", async () => {
    for (const name of otherSkills) {
      assertSilent(await hookReview(skillCall(name)), `called ${name}`);
      assertSilent(await hookReview(typedCommand(name)), `typed ${name}`);
    }
    for (const change of [
      { tool_name: "Bash" },
      { hook_event_name: "PreToolUse" },
      { hook_event_name: "UserPromptExpansion" },
    ])
      assertSilent(
        await hookReview(
          JSON.stringify({
            ...JSON.parse(skillCall("code-review")),
            ...change,
          }),
        ),
        JSON.stringify(change),
      );
    assertSilent(
      await hookReview(
        JSON.stringify({
          ...JSON.parse(typedCommand("code-review")),
          hook_event_name: "UserPromptSubmit",
        }),
      ),
      "UserPromptSubmit",
    );
  });

  test("is silent, and blocks nothing, on input it can't read", async () => {
    const called = '"hook_event_name":"PostToolUse","tool_name":"Skill"';
    const typed = '"hook_event_name":"UserPromptExpansion"';
    for (const stdin of [
      undefined,
      "",
      "code-review",
      "null",
      '"code-review"',
      "[]",
      "{}",
      `{${called}}`,
      `{${called},"tool_input":null}`,
      `{${called},"tool_input":"code-review"}`,
      `{${called},"tool_input":{}}`,
      `{${called},"tool_input":{"skill":["code-review"]}}`,
      `{${typed}}`,
      `{${typed},"command_name":null}`,
      `{${typed},"command_name":["code-review"]}`,
    ])
      assertSilent(await hookReview(stdin), String(stdin));
  });

  test("is a mode of hook alone, and takes no arguments after it", async () => {
    for (const args of [
      ["hook", "review", "--skip"],
      ["nonsense", "review"],
    ]) {
      const result = await runCheck({ args, repoRoot, steps: [] });
      assert.equal(result.exitCode, 2, args.join(" "));
    }
  });

  test("check's usage describes the reminder", async () => {
    const { stdout } = await runCheck({
      args: ["--help"],
      repoRoot,
      steps: [],
    });
    assert.match(stdout, /^ {7}check hook review$/m);
    const usage = stdout.replace(/\s+/g, " ");
    assert.match(
      usage,
      /check hook review: the repo's Claude Code hook for the code-review skill, on PostToolUse for a Skill tool call and on UserPromptExpansion for the typed command\./,
    );
    assert.match(
      usage,
      /reminds an agent building a ticket to call finish-build once it has acted on the review\./,
    );
  });
});

describe("check hook review's wiring", () => {
  const pattern = /\bhook review\b/;
  const command =
    'cd "$CLAUDE_PROJECT_DIR" && node scripts/check.ts hook review || exit 1';

  test("the repo's settings run hook review after every Skill call and on every typed command", async () => {
    assert.deepEqual(await hooksRunning(".claude/settings.json", pattern), [
      {
        event: "PostToolUse",
        matcher: "Skill",
        hook: { type: "command", command },
      },
      {
        event: "UserPromptExpansion",
        matcher: undefined,
        hook: { type: "command", command },
      },
    ]);
  });

  test("the shipped plugin doesn't run hook review", async () => {
    assert.deepEqual(
      await hooksRunning("plugin/hooks/hooks.json", pattern),
      [],
    );
    assert.doesNotMatch(
      await readFile(
        join(repoRoot, "plugin/.claude-plugin/plugin.json"),
        "utf8",
      ),
      pattern,
    );
  });

  test("the settings' command gives the reminder in a checkout with no node_modules", async () => {
    const cwd = await makeTempFolder("review");
    await mkdir(join(cwd, "scripts"));
    await cp(
      join(repoRoot, "scripts", "check.ts"),
      join(cwd, "scripts", "check.ts"),
    );
    await cp(join(repoRoot, "src", "check"), join(cwd, "src", "check"), {
      recursive: true,
    });
    reminder(
      await runAsSettingsRun(pattern, cwd, typedCommand("code-review")),
      "UserPromptExpansion",
      "typed",
    );
    assertSilent(
      await runAsSettingsRun(pattern, cwd, typedCommand("spec-review")),
      "another command",
    );
  });

  test("the settings' command blocks nothing when hook review crashes or its mode is missing", async () => {
    const cwd = await makeTempFolder("review");
    await mkdir(join(cwd, "scripts"));
    for (const script of ["throw new Error('crash');", "process.exit(2);"]) {
      await writeFile(join(cwd, "scripts", "check.ts"), script);
      const result = await runAsSettingsRun(
        pattern,
        cwd,
        typedCommand("code-review"),
      );
      assert.equal(result.exitCode, 1, script);
      assert.equal(result.stdout, "", script);
    }
  });
});

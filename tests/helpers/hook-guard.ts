import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanEnv } from "./git.ts";

const repoRoot = fileURLToPath(new URL("../..", import.meta.url));

export type HookResult = { exitCode: number; stdout: string; stderr: string };

type Hook = { type: string; command: string; if?: string };

export function denial(result: HookResult, message: string): string {
  assert.equal(result.exitCode, 0, message);
  assert.equal(result.stderr, "", message);
  assert.notEqual(result.stdout, "", `allowed: ${message}`);
  const { hookSpecificOutput: output } = JSON.parse(result.stdout);
  assert.equal(output.hookEventName, "PreToolUse");
  assert.equal(output.permissionDecision, "deny");
  return output.permissionDecisionReason;
}

export function assertSilent(result: HookResult, message: string): void {
  assert.deepEqual(result, { exitCode: 0, stdout: "", stderr: "" }, message);
}

export async function hooksRunning(path: string, pattern: RegExp) {
  const settings = JSON.parse(await readFile(join(repoRoot, path), "utf8")) as {
    hooks: Record<string, { matcher?: string; hooks: Hook[] }[]>;
  };
  return Object.entries(settings.hooks).flatMap(([event, groups]) =>
    groups.flatMap(({ matcher, hooks }) =>
      hooks
        .filter((hook) => pattern.test(hook.command))
        .map((hook) => ({ event, matcher, hook })),
    ),
  );
}

export async function runAsSettingsRun(
  pattern: RegExp,
  cwd: string,
  stdin: string,
): Promise<HookResult> {
  const [wired] = await hooksRunning(".claude/settings.json", pattern);
  assert.ok(wired, `the settings run no hook matching ${pattern}`);
  const child = spawnSync("/bin/sh", ["-c", wired.hook.command], {
    env: cleanEnv({ CLAUDE_PROJECT_DIR: cwd }),
    encoding: "utf8",
    input: stdin,
  });
  return {
    exitCode: child.status ?? -1,
    stdout: child.stdout,
    stderr: child.stderr,
  };
}

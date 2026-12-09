import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type CheckOutput, runCheck, type Step } from "../src/check/cli.ts";
import { cleanEnv } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/** A failing step: the guard runs none, so it never shows in a result. */
const red: Step = { name: "red", command: "no-such-command", args: [] };

async function hookPush(stdin?: string): Promise<CheckOutput> {
  return runCheck({
    args: ["hook", "push"],
    cwd: process.cwd(),
    steps: [red],
    ...(stdin === undefined ? {} : { stdin }),
  });
}

/** The JSON Claude Code gives a PreToolUse hook for a Bash command. */
function hookInput(command: string): string {
  return JSON.stringify({
    session_id: "test",
    hook_event_name: "PreToolUse",
    tool_name: "Bash",
    tool_input: { command, description: "Run a command" },
  });
}

async function guard(command: string): Promise<CheckOutput> {
  return hookPush(hookInput(command));
}

/** Asserts the guard refuses the command, and returns its reason. */
async function refused(command: string): Promise<string> {
  return denial(await guard(command), command);
}

/** Asserts the result is the hook's deny JSON, and returns its reason. */
function denial(
  result: { exitCode: number | null; stdout: string; stderr: string },
  command: string,
): string {
  assert.equal(result.exitCode, 0, command);
  assert.equal(result.stderr, "", command);
  assert.notEqual(result.stdout, "", `allowed: ${command}`);
  const { hookSpecificOutput: output } = JSON.parse(result.stdout);
  assert.equal(output.hookEventName, "PreToolUse");
  assert.equal(output.permissionDecision, "deny");
  return output.permissionDecisionReason;
}

async function allowed(command: string): Promise<void> {
  assertSilent(await guard(command), command);
}

function assertSilent(result: CheckOutput, message: string): void {
  assert.deepEqual(result, { exitCode: 0, stdout: "", stderr: "" }, message);
}

describe("check hook push", () => {
  test("refuses a push with --no-verify in any position", async () => {
    for (const command of [
      "git push --no-verify",
      "git push --no-verify origin HEAD",
      "git push -u origin HEAD --no-verify",
    ])
      await refused(command);
  });

  test("allows a plain push, silently", async () => {
    for (const command of ["git push", "git push -u origin HEAD"])
      await allowed(command);
  });

  test("refuses the abbreviations git accepts, --no-verif and --no-veri", async () => {
    for (const flag of ["--no-verif", "--no-veri"]) {
      await refused(`git push ${flag}`);
      await refused(`git push origin HEAD ${flag}`);
    }
  });

  test("refuses git -c core.hooksPath=… push, whatever the case of the setting's name", async () => {
    for (const command of [
      "git -c core.hooksPath=/dev/null push",
      "git -c core.hookspath= push origin HEAD",
      "git -c CORE.HOOKSPATH=/tmp push",
      "git -c user.name=x -c 'core.hooksPath=/dev/null' push",
      "git -c core.hooksPath=/dev/null -c user.name=x push",
      `git -c "core.hooksPath=\${dir}" push`,
    ])
      await refused(command);
  });

  test("sees a push behind git's global options, a wrapper or an absolute path", async () => {
    for (const command of [
      "git -C . push --no-verify",
      "git --no-pager push --no-verify",
      `git "--git-dir=\${dir}" push --no-verify`,
      "git --git-dir .git --work-tree=. --no-pager push --no-verify",
      "git --work-tree . --namespace a push --no-verify",
      "git --attr-source HEAD --config-env a.b=C push --no-verify",
      "git --super-prefix a/ push --no-verify",
      "timeout 30 git push --no-verify",
      "GIT_TRACE=1 nice -n 5 git push --no-verify",
      "sudo -u git git push --no-verify",
      "/usr/bin/git push --no-verify",
      "timeout 30 /usr/bin/git -C . -c core.hooksPath=/dev/null push",
    ])
      await refused(command);
  });

  test("sees a push inside a compound command", async () => {
    for (const command of [
      "cd . && git push --no-verify",
      "git add .; git push --no-verify; echo done",
      "git push --no-verify||true",
      "git fetch\ngit push --no-verify\ngit status",
      "git push --no-verify 2>&1 | tail -5",
      "git push 2>&1 --no-verify",
      "git push >push.log --no-verify",
      "git push &>push.log --no-verify",
      "git 2>push.log push --no-verify",
      "git 10>push.log push --no-verify",
      "git push 2> >(tee push.log) --no-verify",
      "git push --no-verify&",
      "(cd . && git push --no-verify)",
      "if true; then git push --no-verify; fi",
      "{ git push --no-verify; }",
      "out=$(git push --no-verify)",
      'echo "result: $(git push --no-verify 2>&1)"',
      "echo `git push --no-verify`",
      "echo `echo \\`git push --no-verify\\``",
      'echo `git push "--no-verify\\$(:)"`',
      'echo "result: `git push --no-verify`"',
      "cat <(git push --no-verify)",
    ])
      await refused(command);
  });

  test("reads words as the shell does, through quotes and line continuations", async () => {
    for (const command of [
      "git push '--no-verify'",
      'git push "--no-verify"',
      "git push --no-\\\nverify",
      "git push \\--no-verify",
      "git push \\\n  --no-verify",
      "git push $'--no-verify'",
      '"git" push --no"-verify"',
      "git push --no-verify$(:)",
      'git push "--no-verify$(:)"',
      "git push --no-verify`:`",
    ])
      await refused(command);
  });

  test("sees a push after text that could hide it", async () => {
    for (const command of [
      "# don't stop here\ngit push --no-verify",
      "echo it\\'s; git push --no-verify",
      "echo $'it\\'s'; git push --no-verify",
      "echo $'\\'quoted\\''; git push --no-verify",
      "echo `grep \\' a.txt`; git push --no-verify",
      'echo "`date`"; git push --no-verify',
      "cat <<EOF\nisn't it\nEOF\ngit push --no-verify",
      "cat <<EOF\nisn't it\nEOF\necho done\ngit push --no-verify",
      "cat <<  EOF\nisn't it\nEOF\ngit push --no-verify",
      "cat <<-EOF\n\t\tisn't it\n\t\tEOF\ngit push --no-verify",
      "(cat <<EOF\nisn't it\nEOF\n); git push --no-verify",
      "cat <(cat <<EOF\nisn't it\nEOF\n); git push --no-verify",
      "cat <<-'EOF' > a.txt && git push --no-verify\n\tbody\n\tEOF",
      "cat <<A <<'B'\na\nA\nb\nB\ngit push --no-verify",
      "cat 3<<EOF\nisn't it\nEOF\ngit push --no-verify",
      "cat <<$'it\\'s'\nisn't\nit's\ngit push --no-verify",
      "echo \u00a0\f\ngit push --no-verify",
      `m="\${msg//"'"/}"; git push --no-verify`,
      `m="\${msg//'"'/}"; git push --no-verify`,
      `m="\${msg:-'}"'}"; git push --no-verify`,
      `m="\${msg-'}"'}"; git push --no-verify`,
      `m="\${msgs[10]:-'}"'}"; git push --no-verify`,
      `m=\${msg:-'{}'}; git push --no-verify`,
      `m=\${a:-\${b} # c}; git push --no-verify`,
      `m=\${msg#'}'}; git push --no-verify`,
      `m="\${a:-\${b%\\"}}"; git push --no-verify`,
      `m="\${a:-$(git push --no-verify)}"`,
      `m="\${a:-'$(git push --no-verify)'}"`,
      `m="\${msg:-'$(git push --no-verify)'}"`,
      `m="\${msgs[10]:-'$(git push --no-verify)'}"`,
      `a=b; m="\${!a:-'$(git push --no-verify)'}"`,
      `m="\${a='$(git push --no-verify)'}"`,
      `m="\${@:+'$(git push --no-verify)'}"`,
      `m="\${a[0]:-'\`git push --no-verify\`'}"`,
      `m="\${a:-'\${b:-$(git push --no-verify)}'}"`,
      `m="\${a:-'"$(git push --no-verify)"'}"`,
      `m="\${a[$(git push --no-verify)]}"`,
      "cat <<<word\ngit push --no-verify",
      "echo $((1<<2))\ngit push --no-verify",
      "((x = 1<<2))\ngit push --no-verify",
      'git commit -m "$(cat <<\'EOF\'\nIt\'s "done" (mostly\nEOF\n)" && git push --no-verify',
    ])
      await refused(command);
  });

  test("allows git push -n, which is a dry run that still runs the hook", async () => {
    await allowed("git push -n");
    await allowed("git push -n origin HEAD");
  });

  test("allows other commands, silently", async () => {
    for (const command of [
      "",
      "ls -la",
      "git status",
      "git",
      "git --version",
      "git commit --no-verify -m wip",
      "git -c core.hooksPath=/dev/null commit -m wip",
      "git -c core.pager=cat push",
      "git push; git commit --no-verify -m wip",
      "git push\ngit commit --no-verify -m wip",
      "git push # never with --no-verify",
      "git push origin -- --no-verify",
      "git stash push --no-verify",
      "git config core.hooksPath .githooks && git push",
      "grep -rn -- --no-verify docs",
    ])
      await allowed(command);
  });

  test("allows the flag in a quoted commit message, a PR body or a heredoc body", async () => {
    for (const command of [
      'git commit -m "Refuse git push --no-verify" && git push',
      "git commit -m 'Refuse: git push --no-verify; git push --no-verify'",
      'git commit -m "Refuse \\`git push --no-verify\\`" && git push',
      "gh pr create --title Guard --body 'Refuses\n\ngit push --no-verify\n'",
      `m=\${msg:-'$(git push --no-verify)'}; git push`,
      `m="\${msg#'$(git push --no-verify)'}"; git push`,
      `m="\${msg#'$(git push --no-verify)'}"; n="\${a:-b}"; git push`,
      "cat > notes.md <<'EOF'\ngit push --no-verify\nEOF\ngit push",
      "cat <<-EOF\n\tgit push --no-verify\n\tEOF\ngit push",
      "cat <<EOF\n\tEOF\ngit push --no-verify\nEOF\ngit push",
      'git commit -F - <<"END OF"\ngit push --no-verify\nEND OF\n',
      "git commit -m \"$(cat <<'EOF'\nDon't run\ngit push --no-verify\n\nit's \"refused\" :)\nEOF\n)\" && git push",
    ])
      await allowed(command);
  });

  test("the reason says to fix what check reports and push normally", async () => {
    for (const command of [
      "git push --no-verify",
      "git -c core.hooksPath=/dev/null push",
    ]) {
      const reason = await refused(command);
      assert.match(reason, /fix what `npm run check` reports/i);
      assert.match(reason, /push normally/);
    }
  });

  test("lets the command through, silently, on input it can't read", async () => {
    for (const stdin of [
      undefined,
      "",
      "git push --no-verify",
      "null",
      '"git push --no-verify"',
      "[]",
      "{}",
      '{"tool_input":null}',
      '{"tool_input":"git push --no-verify"}',
      '{"tool_input":{}}',
      '{"tool_input":{"command":["git push --no-verify"]}}',
    ])
      assertSilent(await hookPush(stdin), String(stdin));
  });

  test("lets a command with an unclosed quote, substitution or heredoc through without failing", async () => {
    for (const command of [
      "echo 'open",
      'echo "open',
      "echo $(open",
      "echo `open",
      "echo $'open",
      "echo ${open",
      'echo "${open',
      "cat <<EOF\nopen",
      "cat <<",
      "echo )",
      "echo \\",
    ])
      await allowed(command);
  });
});

describe("check hook push's wiring", () => {
  type Hook = { type: string; command: string };

  /** The hooks in a hooks file that run the guard, with their event and matcher. */
  async function guardHooks(path: string) {
    const settings = JSON.parse(
      await readFile(join(repoRoot, path), "utf8"),
    ) as { hooks: Record<string, { matcher?: string; hooks: Hook[] }[]> };
    return Object.entries(settings.hooks).flatMap(([event, groups]) =>
      groups.flatMap(({ matcher, hooks }) =>
        hooks
          .filter((hook) => /\bhook push\b/.test(hook.command))
          .map((hook) => ({ event, matcher, hook })),
      ),
    );
  }

  /** Runs the settings' own command in `cwd`, as Claude Code would. */
  async function runWired(cwd: string, command: string) {
    const [wired] = await guardHooks(".claude/settings.json");
    assert.ok(wired, "the settings don't run hook push");
    const child = spawnSync("/bin/sh", ["-c", wired.hook.command], {
      env: cleanEnv({ CLAUDE_PROJECT_DIR: cwd }),
      encoding: "utf8",
      input: hookInput(command),
    });
    return {
      exitCode: child.status,
      stdout: child.stdout,
      stderr: child.stderr,
    };
  }

  test("the repo's settings run hook push before every Bash command, with no if and no onFailure", async () => {
    assert.deepEqual(await guardHooks(".claude/settings.json"), [
      {
        event: "PreToolUse",
        matcher: "Bash",
        hook: {
          type: "command",
          command:
            'cd "$CLAUDE_PROJECT_DIR" && node scripts/check.ts hook push || exit 1',
        },
      },
    ]);
  });

  test("the shipped plugin doesn't run hook push", async () => {
    assert.deepEqual(await guardHooks("plugin/hooks/hooks.json"), []);
    // A plugin's manifest can hold hooks too.
    assert.doesNotMatch(
      await readFile(
        join(repoRoot, "plugin/.claude-plugin/plugin.json"),
        "utf8",
      ),
      /\bhook push\b/,
    );
  });

  test("the settings' command refuses the push in a checkout with no node_modules", async () => {
    const cwd = await makeTempFolder("push");
    await mkdir(join(cwd, "scripts"));
    await cp(
      join(repoRoot, "scripts", "check.ts"),
      join(cwd, "scripts", "check.ts"),
    );
    await cp(join(repoRoot, "src", "check"), join(cwd, "src", "check"), {
      recursive: true,
    });
    denial(await runWired(cwd, "git push --no-verify"), "git push --no-verify");
    assert.deepEqual(await runWired(cwd, "git push"), {
      exitCode: 0,
      stdout: "",
      stderr: "",
    });
  });

  test("the settings' command lets the command through when the guard crashes or its mode is missing", async () => {
    // Claude Code blocks on exit 2, which `check` gives for an unknown mode, as
    // on a branch older than the guard. Any other failure lets the command run.
    const cwd = await makeTempFolder("push");
    await mkdir(join(cwd, "scripts"));
    for (const script of ["throw new Error('crash');", "process.exit(2);"]) {
      await writeFile(join(cwd, "scripts", "check.ts"), script);
      const result = await runWired(cwd, "ls");
      assert.equal(result.exitCode, 1, script);
      assert.equal(result.stdout, "", script);
    }
  });
});

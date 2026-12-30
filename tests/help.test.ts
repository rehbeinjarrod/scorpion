import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { globSync, readFileSync } from "node:fs";
import { mkdir, readdir, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { hookReadsStdin, runCheck } from "../src/check/cli.ts";
import { runDocs } from "../src/docs/cli.ts";
import { runEvals } from "../src/evals/cli.ts";
import { runHistory } from "../src/history/cli.ts";
import { runMutate } from "../src/mutate/cli.ts";
import { runSpecs } from "../src/specs/cli.ts";
import { runTemp } from "../src/temp/cli.ts";
import { runTestRun } from "../src/test-run/cli.ts";
import { runWiki } from "../src/wiki/cli.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const noGit = { PATH: "/nonexistent" };

type Output = { exitCode: number; stdout: string; stderr: string };

type Sandbox = { root: string; temp: string };

type Command = {
  name: string;
  run: (args: string[], sandbox: Sandbox) => Promise<Output>;
  helpArgs: string[][];
  unknownArgs: string[][];
};

const commands: Command[] = [
  {
    name: "check",
    run: (args, { root }) =>
      runCheck({
        args,
        repoRoot: root,
        steps: [
          {
            name: "writes a file",
            command: process.execPath,
            args: ["-e", "require('node:fs').writeFileSync('ran', '')"],
          },
        ],
        stdin: '{"tool_name":"Bash","tool_input":{"command":"git push"}}',
      }),
    helpArgs: [
      ["--help"],
      ["hook", "stop", "--help"],
      ["hook", "push", "--help"],
      ["hook", "generated", "--help"],
      ["hook", "review", "--help"],
    ],
    unknownArgs: [["nonsense"], ["--bogus"], ["hook", "stop", "--bogus"]],
  },
  {
    name: "docs",
    run: (args, { root }) => runDocs({ args, repoRoot: root, childEnv: noGit }),
    helpArgs: [["--help"], ["check", "--help"]],
    unknownArgs: [["nonsense"], ["check", "--bogus"]],
  },
  {
    name: "evals",
    run: (args, { root }) => runEvals({ args, repoRoot: root }),
    helpArgs: [
      ["--help"],
      ["check", "--help"],
      ["stale", "--help"],
      ["scaffold", "--help"],
      ["fake-gh", "--help"],
      ["run", "--help"],
      ["run", "--all", "--help"],
    ],
    unknownArgs: [
      ["nonsense"],
      ["check", "--bogus"],
      ["stale", "--bogus"],
      ["scaffold", "--bogus"],
      ["fake-gh", "--bogus"],
      ["run", "--bogus"],
      ["run"],
    ],
  },
  {
    name: "history",
    run: (args, { root }) =>
      runHistory({ args, repoRoot: root, childEnv: noGit }),
    helpArgs: [
      ["--help"],
      ["check", "--help"],
      ["check", "--base", "x", "--help"],
    ],
    unknownArgs: [["nonsense"], ["check", "--base", "x", "--bogus"]],
  },
  {
    name: "mutate",
    run: (args, { root, temp }) =>
      runMutate({ args, repoRoot: root, tempFolder: temp, childEnv: noGit }),
    helpArgs: [["--help"], ["--base", "origin/main", "--help"]],
    unknownArgs: [["--bogus"], ["nonsense"]],
  },
  {
    name: "specs",
    run: (args, { root, temp }) =>
      runSpecs({ args, repoRoot: root, tempFolder: temp, childEnv: noGit }),
    helpArgs: [
      ["--help"],
      ["check", "--help"],
      ["pinned", "--help"],
      ["closure", "--base", "x", "--help"],
    ],
    unknownArgs: [
      ["nonsense"],
      ["check", "--bogus"],
      ["pinned", "--bogus"],
      ["closure", "--bogus"],
    ],
  },
  {
    name: "temp",
    run: (args, { temp }) =>
      runTemp({
        args,
        tempFolder: temp,
        homeFolder: temp,
        now: new Date("2100-01-01"),
      }),
    helpArgs: [["--help"], ["sweep", "--help"]],
    unknownArgs: [["nonsense"], ["sweep", "--bogus"]],
  },
  {
    name: "test-run",
    run: (args, { root, temp }) =>
      runTestRun({
        args,
        cwd: root,
        tempFolder: temp,
        childEnv: noGit,
        output: { stdout: 1, stderr: 2 },
      }),
    helpArgs: [["--help"], ["tests/**/*.test.ts", "--help"]],
    unknownArgs: [[]],
  },
  {
    name: "wiki",
    run: (args, { root }) =>
      runWiki({ args, cwd: root, stdin: '{"tool_name":"Edit"}' }),
    helpArgs: [
      ["--help"],
      ["lint", "--help"],
      ["lint", "--fix", "--help"],
      ["move", "page.md", "archives", "--apply", "--help"],
      ["review", "--help"],
      ["hook", "guard", "--help"],
    ],
    unknownArgs: [["nonsense"], ["lint", "--bogus"], ["review", "--bogus"]],
  },
];

async function makeSandbox(name: string): Promise<Sandbox> {
  const root = await makeTempFolder(`help-${name}`);
  const temp = await makeTempFolder(`help-${name}-temp`);
  await writeFile(join(root, "page.md"), "# A page\n");
  await mkdir(join(root, "docs/research"), { recursive: true });
  for (const name of ["scorpion-left-behind", ".scorpion-evals-left-behind"]) {
    const old = join(temp, name);
    await mkdir(old);
    await utimes(old, new Date("2000-01-01"), new Date("2000-01-01"));
  }
  return { root, temp };
}

async function contents({ root, temp }: Sandbox) {
  const list = async (folder: string) =>
    (await readdir(folder, { recursive: true })).sort();
  return { root: await list(root), temp: await list(temp) };
}

function runScriptWithStdinOpen(
  script: string,
  args: string[],
  cwd: string,
): Promise<{ code: number | null; stdout: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--no-warnings", join(repoRoot, script), ...args],
      { cwd, stdio: ["pipe", "pipe", "pipe"] },
    );
    let stdout = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout }));
  });
}

describe("--help", () => {
  test("every command prints its usage and exits 0, alone and after a subcommand", async () => {
    for (const command of commands) {
      const sandbox = await makeSandbox(command.name);
      const refusal = (await command.run(command.unknownArgs[0] ?? [], sandbox))
        .stderr;
      const usage = refusal.slice(refusal.indexOf("Usage: "));
      assert.match(usage, /^Usage: /, command.name);
      for (const args of command.helpArgs) {
        assert.deepEqual(
          await command.run(args, sandbox),
          { exitCode: 0, stdout: usage, stderr: "" },
          `${command.name} ${args.join(" ")}`,
        );
      }
    }
  });

  test("--help runs no step, makes no clone and changes no file", async () => {
    for (const command of commands) {
      const sandbox = await makeSandbox(command.name);
      const before = await contents(sandbox);
      for (const args of command.helpArgs) await command.run(args, sandbox);
      assert.deepEqual(await contents(sandbox), before, command.name);
    }
  });

  test("an unknown command or option is still a usage error with exit 2", async () => {
    for (const command of commands) {
      const sandbox = await makeSandbox(command.name);
      for (const args of command.unknownArgs) {
        const result = await command.run(args, sandbox);
        const named = `${command.name} ${args.join(" ")}`;
        assert.equal(result.exitCode, 2, named);
        assert.equal(result.stdout, "", named);
        assert.match(result.stderr, /^Usage: /m, named);
      }
    }
  });

  test("covers every command a script in scripts/ runs", () => {
    const run = globSync("scripts/*.ts", { cwd: repoRoot }).flatMap((path) => {
      const cli = /"\.\.\/src\/([\w-]+)\/cli\.ts"/.exec(
        readFileSync(join(repoRoot, path), "utf8"),
      );
      return cli?.[1] === undefined ? [] : [cli[1]];
    });
    assert.deepEqual(
      run.sort(),
      commands.map((command) => command.name).sort(),
    );
  });

  test("usage holds the detail the root AGENTS.md commands table leaves out", async () => {
    const detail: Record<string, RegExp[]> = {
      check: [
        /CI runs it too, and so does \.githooks\/pre-push, which aborts a push while it fails\./,
      ],
      docs: [/a file git tracks, staged ones included,/],
      evals: [
        /A key ending in " \*", such as "pr create \*", fakes every command line that opens with those words\. One faked word for word wins, then the longest opening\./,
      ],
      history: [
        /Not a step of check: CI runs it with --base origin\/main on every PR\./,
      ],
      mutate: [
        /and says so when no such line is in scope\./,
        /Not a step of check: the weekly workflow runs it with --all\./,
      ],
      specs: [
        /uncommitted and untracked ones included, but not ignored ones,/,
        /Not a step of check: the weekly workflow runs it with --all\./,
        /CI runs it with --base origin\/main on a PR from a close-spec- branch\./,
        /With --base, finds the rows touched since HEAD's merge base with <ref>, uncommitted and untracked work included,/,
        /allows a waiver only on an eval-only row with no eval case, with a reason and the URL of an issue in the repo of the ledger's spec/,
        /judge, the touched rows left to judge, those that name no tests included\./,
        /in a Markdown file, the innermost blocks it overlaps, each a paragraph, a table row, a fenced block, a list item with the items nested under it, a heading, or any other block whole,/,
      ],
    };
    for (const [name, patterns] of Object.entries(detail)) {
      const command = commands.find((c) => c.name === name);
      assert.ok(command, name);
      const sandbox = await makeSandbox(name);
      const { stdout } = await command.run(["--help"], sandbox);
      const usage = stdout.replace(/\s+/g, " ");
      for (const pattern of patterns) assert.match(usage, pattern, name);
    }
  });

  test("check's usage says when the Stop hook is silent, what it records and what it does at its limit", async () => {
    const { stdout } = await runCheck({
      args: ["--help"],
      repoRoot,
      steps: [],
    });
    const usage = stdout.replace(/\s+/g, " ");
    for (const pattern of [
      /When every step passes on a clean tree, records the commit in the checkout's own git folder, for check hook stop alone to read\. There is one record: the next pass replaces it, and a red run on the same clean commit removes it\./,
      /check hook stop: the repo's Claude Code Stop hook\. Silent when the tree is clean and not ahead of its upstream, or of origin\/main with no upstream, and when it is clean and at the commit check last recorded as passing\./,
      /runs the same steps, records the result as check does, and blocks when any failed\./,
      /It stops its own run after \d+ seconds, ends the steps it started, records no pass, and blocks naming the steps that hadn't finished\./,
      /It ends a step with SIGTERM, so npm test removes its temporary folder, and kills what is still running \d+ seconds later\./,
    ])
      assert.match(usage, pattern);
  });

  test("check's script reads no stdin for a hook given --help", () => {
    for (const mode of ["push", "generated", "review"])
      assert.equal(hookReadsStdin(["hook", mode, "--help"]), false, mode);
  });

  test("the hook scripts print their usage on --help without waiting for stdin or looking for a research wiki", {
    timeout: 60_000,
  }, async () => {
    const cwd = await makeTempFolder("help-script");
    for (const [script, mode] of [
      ["scripts/check.ts", "push"],
      ["scripts/check.ts", "generated"],
      ["scripts/check.ts", "review"],
      ["scripts/wiki.ts", "guard"],
    ] as const) {
      const args = ["hook", mode, "--help"];
      const result = await runScriptWithStdinOpen(script, args, cwd);
      assert.equal(result.code, 0, script);
      assert.match(result.stdout, /^Usage: /, script);
    }
  });
});

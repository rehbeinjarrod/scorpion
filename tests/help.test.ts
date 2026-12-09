import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdir, readdir, utimes, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { hookReadsStdin, runCheck } from "../src/check/cli.ts";
import { runDocs } from "../src/docs/cli.ts";
import { runHistory } from "../src/history/cli.ts";
import { runMutate } from "../src/mutate/cli.ts";
import { runSpecs } from "../src/specs/cli.ts";
import { runTemp } from "../src/temp/cli.ts";
import { runWiki } from "../src/wiki/cli.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

type Output = { exitCode: number; stdout: string; stderr: string };

type Sandbox = { root: string; temp: string };

type Command = {
  name: string;
  run: (args: string[], sandbox: Sandbox) => Promise<Output>;
  helps: string[][];
  unknown: string[][];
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
    helps: [
      ["--help"],
      ["hook", "stop", "--help"],
      ["hook", "push", "--help"],
      ["hook", "generated", "--help"],
    ],
    unknown: [["nonsense"], ["--bogus"], ["hook", "stop", "--bogus"]],
  },
  {
    name: "docs",
    run: (args, { root }) => runDocs({ args, repoRoot: root }),
    helps: [["--help"], ["check", "--help"]],
    unknown: [["nonsense"], ["check", "--bogus"]],
  },
  {
    name: "history",
    run: (args, { root }) => runHistory({ args, repoRoot: root }),
    helps: [
      ["--help"],
      ["check", "--help"],
      ["check", "--base", "x", "--help"],
    ],
    unknown: [["nonsense"], ["check", "--base", "x", "--bogus"]],
  },
  {
    name: "mutate",
    run: (args, { root, temp }) =>
      runMutate({ args, repoRoot: root, tempFolder: temp }),
    helps: [["--help"], ["--base", "origin/main", "--help"]],
    unknown: [["--bogus"], ["nonsense"]],
  },
  {
    name: "specs",
    run: (args, { root, temp }) =>
      runSpecs({ args, repoRoot: root, tempFolder: temp }),
    helps: [
      ["--help"],
      ["check", "--help"],
      ["pinned", "--help"],
      ["closure", "--base", "x", "--help"],
    ],
    unknown: [["nonsense"], ["check", "--bogus"], ["pinned", "--bogus"]],
  },
  {
    name: "temp",
    run: (args, { temp }) =>
      runTemp({ args, tempFolder: temp, now: new Date("2100-01-01") }),
    helps: [["--help"], ["sweep", "--help"]],
    unknown: [["nonsense"], ["sweep", "--bogus"]],
  },
  {
    name: "wiki",
    run: (args, { root }) =>
      runWiki({ args, cwd: root, stdin: '{"tool_name":"Edit"}' }),
    helps: [
      ["--help"],
      ["lint", "--help"],
      ["lint", "--fix", "--help"],
      ["move", "page.md", "archives", "--apply", "--help"],
      ["review", "--help"],
      ["hook", "guard", "--help"],
    ],
    unknown: [["nonsense"], ["lint", "--bogus"], ["review", "--bogus"]],
  },
];

async function makeSandbox(name: string): Promise<Sandbox> {
  const root = await makeTempFolder(`help-${name}`);
  const temp = await makeTempFolder(`help-${name}-temp`);
  await writeFile(join(root, "page.md"), "# A page\n");
  await mkdir(join(root, "docs/research"), { recursive: true });
  const old = join(temp, "scorpion-left-behind");
  await mkdir(old);
  await utimes(old, new Date("2000-01-01"), new Date("2000-01-01"));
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
      const refusal = (await command.run(["nonsense"], sandbox)).stderr;
      const usage = refusal.slice(refusal.indexOf("Usage: "));
      assert.match(usage, /^Usage: /, command.name);
      for (const args of command.helps) {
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
      for (const args of command.helps) await command.run(args, sandbox);
      assert.deepEqual(await contents(sandbox), before, command.name);
    }
  });

  test("an unknown command or option is still a usage error with exit 2", async () => {
    for (const command of commands) {
      const sandbox = await makeSandbox(command.name);
      for (const args of command.unknown) {
        const result = await command.run(args, sandbox);
        const named = `${command.name} ${args.join(" ")}`;
        assert.equal(result.exitCode, 2, named);
        assert.equal(result.stdout, "", named);
        assert.match(result.stderr, /^Usage: /m, named);
      }
    }
  });

  test("check's script reads no stdin for a hook given --help", () => {
    for (const mode of ["push", "generated"])
      assert.equal(hookReadsStdin(["hook", mode, "--help"]), false, mode);
  });

  test("the hook scripts print their usage on --help without waiting for stdin or looking for a research wiki", {
    timeout: 60_000,
  }, async () => {
    const cwd = await makeTempFolder("help-script");
    for (const [script, mode] of [
      ["scripts/check.ts", "push"],
      ["scripts/check.ts", "generated"],
      ["scripts/wiki.ts", "guard"],
    ] as const) {
      const args = ["hook", mode, "--help"];
      const result = await runScriptWithStdinOpen(script, args, cwd);
      assert.equal(result.code, 0, script);
      assert.match(result.stdout, /^Usage: /, script);
    }
  });
});

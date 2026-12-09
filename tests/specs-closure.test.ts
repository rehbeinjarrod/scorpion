import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import type { Finding } from "../src/specs/check.ts";
import { runSpecs } from "../src/specs/cli.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

async function writeFiles(cwd: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(cwd, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

/**
 * A temporary git repo whose `main` holds one commit of `base`, checked out
 * on a `close-spec-1` branch that commits `changes` on top, after `main`
 * moved on with `mainLater` so the merge base is not `main`'s tip.
 */
async function closureRepo(
  changes: Record<string, string>,
  mainLater: Record<string, string> = { "src/later.ts": "later\n" },
): Promise<string> {
  const cwd = await makeTempFolder("closure");
  git(cwd, "init", "--quiet", "--initial-branch=main");
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "user.email", "test@example.com");
  git(cwd, "config", "commit.gpgsign", "false");
  await writeFiles(cwd, {
    "docs/requirements/thing.md": "requirement\n",
    "docs/specs/AGENTS.md": "rules\n",
    "src/thing.ts": "thing\n",
  });
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "-m", "base");
  git(cwd, "switch", "--quiet", "-c", "close-spec-1");
  await writeFiles(cwd, changes);
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "--allow-empty", "-m", "Close spec #1");
  git(cwd, "switch", "--quiet", "main");
  await writeFiles(cwd, mainLater);
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "-m", "main moves on");
  git(cwd, "switch", "--quiet", "close-spec-1");
  return cwd;
}

async function closure(cwd: string, ...args: string[]) {
  const result = await runSpecs({
    args: ["closure", ...args],
    cwd,
    env: cleanEnv(),
  });
  const findings: Finding[] =
    result.stdout === "" ? [] : JSON.parse(result.stdout).findings;
  return { ...result, findings };
}

const landing = {
  "docs/specs/thing.md": "spec\n",
  "docs/specs/thing.ledger.json": "{}\n",
  "docs/architecture/decisions/0009-thing.md": "adr\n",
};

describe("specs closure", () => {
  test("passes a closure branch changing only specs and ADRs", async () => {
    const cwd = await closureRepo(landing);
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("reports a changed requirement, a research-wiki file and a source file", async () => {
    const cwd = await closureRepo({
      ...landing,
      "docs/architecture/AGENTS.md": "rules\n",
      "docs/requirements/thing.md": "changed\n",
      "docs/research/wiki/page.md": "page\n",
      "src/thing.ts": "changed\n",
    });
    const result = await closure(cwd, "--base", "main");
    assert.equal(result.exitCode, 1);
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [
        ["closure-path", "docs/architecture/AGENTS.md"],
        ["closure-path", "docs/requirements/thing.md"],
        ["closure-path", "docs/research/wiki/page.md"],
        ["closure-path", "src/thing.ts"],
      ],
    );
    assert.equal(
      result.findings[3]?.message,
      "A closure may change only docs/specs/ and docs/architecture/decisions/; this branch changes src/thing.ts since its merge base with main.",
    );
  });

  test("diffs against the merge base, so changes main made since are not the branch's", async () => {
    const cwd = await closureRepo(landing, { "src/thing.ts": "on main\n" });
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(result.findings, []);
  });

  test("reports a file moved into an allowed folder from outside", async () => {
    const cwd = await closureRepo({});
    git(cwd, "mv", "src/thing.ts", "docs/specs/thing.ts");
    git(cwd, "commit", "--quiet", "-m", "move");
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(
      result.findings.map((f) => f.file),
      ["src/thing.ts"],
    );
  });

  test("a folder whose name only starts like an allowed one is not allowed", async () => {
    const cwd = await closureRepo({ "docs/specs-old/x.md": "x\n" });
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(
      result.findings.map((f) => f.file),
      ["docs/specs-old/x.md"],
    );
  });

  test("exits 2 with usage when --base is missing", async () => {
    const cwd = await closureRepo(landing);
    const result = await closure(cwd);
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /--base/);
  });

  test("exits 2 naming the ref when git cannot find a merge base", async () => {
    const cwd = await closureRepo(landing);
    const result = await closure(cwd, "--base", "origin/nope");
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /origin\/nope/);
  });

  test("exits 2 saying why when git can't be started", async () => {
    const cwd = await closureRepo(landing);
    const result = await runSpecs({
      args: ["closure", "--base", "main"],
      cwd,
      env: { PATH: await makeTempFolder("no-git") },
    });
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /ENOENT/);
  });
});

describe("CI closure step", () => {
  test("runs specs closure against origin/main only on a close-spec- branch, with full history", async () => {
    const workflow = parse(
      await readFile(join(repoRoot, ".github", "workflows", "ci.yml"), "utf8"),
    );
    const steps = workflow.jobs.check.steps as {
      uses?: string;
      if?: string;
      run?: string;
      with?: Record<string, unknown>;
    }[];
    const checkout = steps.find((s) => s.uses?.startsWith("actions/checkout"));
    assert.equal(checkout?.with?.["fetch-depth"], 0);
    const step = steps.find((s) => s.run?.includes("specs -- closure"));
    assert.ok(step, "CI has no specs closure step");
    assert.equal(step.run, "npm run specs -- closure --base origin/main");
    assert.equal(step.if, "startsWith(github.head_ref, 'close-spec-')");
    assert.equal(
      steps.at(-1),
      step,
      "the closure step is not the last step, after npm ci, check and build",
    );
  });
});

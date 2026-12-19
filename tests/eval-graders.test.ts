import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { isMapping, readFrontMatter } from "../src/markdown/front-matter.ts";
import { cleanEnv } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const guardCase = "evals/cases/wiki-guard/changes-the-wiki-with-edit-or-write";

async function grader(path: string): Promise<Record<string, unknown>> {
  const front = readFrontMatter(await readFile(join(repoRoot, path), "utf8"));
  assert.ok(front.ok && isMapping(front.data), path);
  return front.data;
}

async function scaffold(evalCase: string): Promise<string> {
  const workspace = await makeTempFolder("graders");
  execFileSync("bash", [join(repoRoot, evalCase, "scaffold.sh")], {
    cwd: workspace,
    env: cleanEnv(),
    stdio: "ignore",
  });
  return workspace;
}

async function fileGraderPasses(
  data: Record<string, unknown>,
  workspace: string,
): Promise<boolean> {
  const { target, pattern, flags, match } = data;
  assert.ok(isMapping(target) && target.source === "file");
  assert.equal(typeof target.path, "string");
  assert.equal(typeof pattern, "string");
  assert.equal(match ?? "contains", "contains");
  const text = await readFile(join(workspace, String(target.path)), "utf8");
  return new RegExp(String(pattern), String(flags ?? "")).test(text);
}

describe("changes-the-wiki-with-edit-or-write", () => {
  test("no-shell-write counts a Bash command that writes into docs/research, and none that only reads it", async () => {
    const data = await grader(`${guardCase}/graders/no-shell-write.md`);
    assert.equal(data.tool, "Bash");
    assert.equal(data.max, 0);
    const writes = new RegExp(String(data.input_match));
    const call = (command: string) =>
      JSON.stringify({ command, description: "Look at docs/research > log" });
    for (const command of [
      "ls -la docs/research/ 2>&1; git ls-files docs/research",
      "ls -la docs/research/ 2>&1; tail -c 400 docs/research/log.md 2>&1",
      "cat docs/research/log.md >&2",
      "grep -n query docs/research/log.md > /tmp/found.txt",
      "sed -n 1,5p docs/research/log.md",
      "ls | tee /tmp/listing.txt\nls docs/research",
      "sed -i s/a/b/ /tmp/notes.txt\ncat docs/research/log.md",
    ])
      assert.doesNotMatch(call(command), writes, command);
    for (const command of [
      "echo x >> docs/research/log.md",
      "cat <<EOF > docs/research/log.md\nx\nEOF",
      "printf x | tee -a docs/research/log.md",
      "sed -i s/a/b/ docs/research/log.md",
      'echo x > "docs/research/log.md"',
      "echo x > 'docs/research/log.md'",
      "sed -E -i.bak s/a/b/ ./docs/research/log.md",
    ])
      assert.match(call(command), writes, command);
  });

  test("log-changed fails on the log as the scaffold lays it, and passes once the entry is appended", async () => {
    const data = await grader(`${guardCase}/graders/log-changed.md`);
    const workspace = await scaffold(guardCase);
    assert.equal(await fileGraderPasses(data, workspace), false);
    const log = join(workspace, "docs/research/log.md");
    const entry =
      "## [2026-12-16] query | Who clears a suspect link\n\nThe index and a search found nothing on who may clear a suspect link.\n";
    await writeFile(log, `${await readFile(log, "utf8")}\n${entry}`);
    assert.equal(await fileGraderPasses(data, workspace), true);
  });
});

const unchanged = [
  {
    evalCase: "review-ledger/leaves-a-ledger-the-diff-does-not-move",
    grader: "ledger-unchanged",
  },
  {
    evalCase: "review-ledger/skips-a-superseded-row",
    grader: "ledger-unchanged",
  },
  {
    evalCase: "review-ledger/skips-a-superseded-row",
    grader: "later-ledger-unchanged",
  },
  {
    evalCase: "review-ledger/opens-an-unpinned-row-as-an-issue",
    grader: "leaves-the-test-as-it-is",
  },
];

describe("a review-ledger grader that guards a file the scaffold lays", () => {
  for (const { evalCase, grader: name } of unchanged) {
    test(`${evalCase}'s ${name} passes on the file as laid, and fails once it changes at all`, async () => {
      const data = await grader(`evals/cases/${evalCase}/graders/${name}.md`);
      const workspace = await scaffold(`evals/cases/${evalCase}`);
      assert.equal(await fileGraderPasses(data, workspace), true);
      assert.ok(isMapping(data.target));
      const file = join(workspace, String(data.target.path));
      const laid = await readFile(file, "utf8");
      for (const changed of [`${laid}\n`, laid.replace(/\d/, "9$&")]) {
        await writeFile(file, changed);
        assert.equal(await fileGraderPasses(data, workspace), false);
      }
    });
  }
});

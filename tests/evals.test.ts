import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runEvals } from "../src/evals/cli.ts";
import { workspaceFiles } from "../src/evals/workspace.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const capture = "evals/cases/wiki-capture/report";
const answer = "evals/cases/wiki-query/answer";
const trigger = "evals/cases/wiki-query/starts-on-a-question";
const canary = "evals/cases/canary/bash-works";
const allCases = [canary, capture, trigger, answer].sort();

const specLedger = JSON.stringify({
  issue: "https://github.com/rehbeinjarrod/scorpion/issues/99",
  rows: [],
});

function skill(name: string, description: string, body = "Do it.\n"): string {
  return `---\nname: ${name}\ndescription: ${description}\n---\n\n${body}`;
}

function settings(wikiCommand: string, otherCommand: string): string {
  const hook = (command: string) => ({
    hooks: [{ type: "command", command }],
  });
  return JSON.stringify({
    hooks: {
      PostToolUse: [hook(wikiCommand)],
      Stop: [hook(otherCommand)],
    },
  });
}

const wikiHook = 'cd "$CLAUDE_PROJECT_DIR" && node scripts/wiki.ts hook lint';
const stopHook = 'cd "$CLAUDE_PROJECT_DIR" && node scripts/check.ts hook stop';

function ledger(
  cases: Record<string, unknown>,
  pins: { model?: string; judgeModel?: string } = {},
): string {
  return `${JSON.stringify(
    {
      model: pins.model ?? "claude-sonnet-5-5",
      judgeModel: pins.judgeModel ?? "claude-haiku-5-5",
      cases,
    },
    null,
    2,
  )}\n`;
}

function packageJson(cliVersion: string): string {
  return JSON.stringify({
    devDependencies: { "@anthropic-ai/claude-code": cliVersion },
  });
}

const baseFiles: Record<string, string> = {
  "package.json": packageJson("2.1.337"),
  "package-lock.json": '{"lockfileVersion": 3}\n',
  "node_modules/yaml/index.js": "export {};\n",
  "src/wiki/lint.ts": "export const lint = 1;\n",
  "scripts/wiki.ts": "lint();\n",
  "docs/research/AGENTS.md": "# Research wiki\n",
  "docs/templates/docs/wiki-page.md": "---\ntype: wiki-page\n---\n",
  "docs/templates/docs/research-report.md": "# Report\n",
  "docs/templates/docs/research-clipping-clipper.json": "{}\n",
  "evals/fixtures/wiki/index.md": "# Index\n",
  ".claude/settings.json": settings(wikiHook, stopHook),
  ".claude/skills/wiki-capture/SKILL.md": skill(
    "wiki-capture",
    "Capture a source.",
  ),
  ".claude/skills/wiki-query/SKILL.md": skill("wiki-query", "Answer it."),
  "docs/specs/a-spec.ledger.json": specLedger,
  [`${capture}/case.yaml`]:
    'schema_version: "1.1"\ntags: [spec:a-spec, story:1b, wiki]\n',
  [`${capture}/graders/wrote.md`]: "---\ntype: file_exists\n---\n",
  [`${answer}/prompt.md`]:
    "---\ntags: [spec:a-spec, story:2]\n---\nWhat do we know?\n",
  [`${trigger}/case.yaml`]:
    'schema_version: "1.1"\ntags: [spec:a-spec, story:3, trigger]\n',
  [`${canary}/case.yaml`]: 'schema_version: "1.1"\ntags: [canary]\n',
  "evals/ledger.json": ledger(
    Object.fromEntries(allCases.map((path) => [path, null])),
  ),
  "README.md": "# A repo\n",
  ".gitignore": "node_modules/\n*.swp\n",
};

const env = cleanEnv();

async function write(root: string, files: Record<string, string>) {
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
}

async function makeRepo(
  files: Record<string, string | null> = {},
): Promise<string> {
  const root = await makeTempFolder("evals");
  git(root, "init", "--quiet");
  await write(root, baseFiles);
  for (const [path, text] of Object.entries(files)) {
    if (text === null) await rm(join(root, path), { recursive: true });
    else await write(root, { [path]: text });
  }
  return root;
}

type Stale = { case: string; hash: string };

async function stale(root: string): Promise<Stale[]> {
  const result = await runEvals({
    args: ["stale"],
    repoRoot: root,
    childEnv: env,
  });
  assert.equal(result.exitCode, 0, result.stderr);
  return JSON.parse(result.stdout).stale;
}

function entry(hash: string) {
  return {
    hash,
    model: "claude-sonnet-5-5",
    judgeModel: "claude-haiku-5-5",
    cliVersion: "2.1.337",
    runs: 3,
    score: 1,
    costUsd: 0.42,
    date: "2026-12-11",
    ranOn: "local",
  };
}

/** A repo whose ledger holds a current result for every case. */
async function makeRecordedRepo(): Promise<string> {
  const root = await makeRepo();
  const current = await stale(root);
  await write(root, {
    "evals/ledger.json": ledger(
      Object.fromEntries(current.map((c) => [c.case, entry(c.hash)])),
    ),
  });
  return root;
}

async function staleAfter(
  change: (root: string) => Promise<void>,
): Promise<string[]> {
  const root = await makeRecordedRepo();
  await change(root);
  return (await stale(root)).map((c) => c.case);
}

async function edit(root: string, path: string, from: string, to: string) {
  const text = await readFile(join(root, path), "utf8");
  assert.ok(text.includes(from), `${path} lacks ${from}`);
  await writeFile(join(root, path), text.replace(from, to));
}

describe("evals stale", () => {
  test("lists every case with no result yet, each with its current hash, and exits 0", async () => {
    const listed = await stale(await makeRepo());
    assert.deepEqual(
      listed.map((c) => c.case),
      allCases,
    );
    for (const { hash } of listed) assert.match(hash, /^[0-9a-f]{64}$/);
    assert.equal(new Set(listed.map((c) => c.hash)).size, allCases.length);
  });

  test("lists nothing once every case's recorded hash is current", async () => {
    assert.deepEqual(await stale(await makeRecordedRepo()), []);
  });

  test("lists a case whose recorded hash is old, and a case with no entry", async () => {
    const root = await makeRecordedRepo();
    const recorded = JSON.parse(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
    );
    recorded.cases[capture].hash = "0".repeat(64);
    delete recorded.cases[answer];
    await writeFile(join(root, "evals/ledger.json"), JSON.stringify(recorded));
    assert.deepEqual(
      (await stale(root)).map((c) => c.case),
      [capture, answer].sort(),
    );
  });

  test("a change to a case's own folder makes only that case stale", async () => {
    assert.deepEqual(
      await staleAfter((root) =>
        edit(root, `${capture}/graders/wrote.md`, "file_exists", "regex"),
      ),
      [capture],
    );
    assert.deepEqual(
      await staleAfter((root) =>
        write(root, { [`${answer}/history.jsonl`]: "{}\n" }),
      ),
      [answer],
    );
  });

  test("a change to a skill's folder makes only that skill's cases stale", async () => {
    assert.deepEqual(
      await staleAfter((root) =>
        edit(
          root,
          ".claude/skills/wiki-capture/SKILL.md",
          "Do it.",
          "Do it well.",
        ),
      ),
      [capture],
    );
    assert.deepEqual(
      await staleAfter((root) =>
        edit(root, ".claude/skills/wiki-query/SKILL.md", "Do it.", "Do."),
      ),
      [trigger, answer].sort(),
    );
    assert.deepEqual(
      await staleAfter((root) =>
        write(root, {
          ".claude/skills/wiki-capture/references/rules.md": "# Rules\n",
        }),
      ),
      [capture],
    );
  });

  test("a change to any skill's description also makes every trigger case stale", async () => {
    assert.deepEqual(
      await staleAfter((root) =>
        edit(
          root,
          ".claude/skills/wiki-capture/SKILL.md",
          "Capture a source.",
          "Capture any source.",
        ),
      ),
      [capture, trigger].sort(),
    );
    assert.deepEqual(
      await staleAfter((root) =>
        write(root, {
          ".claude/skills/pr/SKILL.md": skill("pr", "Open a PR."),
        }),
      ),
      [trigger],
    );
  });

  test("a change to any file the scaffold copies makes every case stale", async () => {
    const lockfile = "package-lock.json";
    assert.deepEqual(
      workspaceFiles.map((f) => f.path),
      [
        "docs/research/AGENTS.md",
        "docs/templates/docs/research-clipping-clipper.json",
        "docs/templates/docs/research-report.md",
        "docs/templates/docs/wiki-page.md",
        "evals/fixtures/wiki",
        "package.json",
        lockfile,
        "scripts",
        "src",
        "node_modules",
      ],
    );
    for (const { path, hashedAs } of workspaceFiles) {
      const hashed = hashedAs ?? path;
      const file =
        Object.keys(baseFiles).find(
          (name) => name === hashed || name.startsWith(`${hashed}/`),
        ) ?? assert.fail(`no file under ${hashed}`);
      assert.deepEqual(
        await staleAfter(async (root) =>
          write(root, {
            [file]: `${await readFile(join(root, file), "utf8")}\n`,
          }),
        ),
        allCases,
        path,
      );
      if (hashedAs !== undefined) assert.equal(hashedAs, lockfile, path);
    }
    assert.deepEqual(
      await staleAfter((root) =>
        write(root, { "scripts/new.ts": "export {};\n" }),
      ),
      allCases,
    );
  });

  test("a change to the pinned model, judge model or CLI version makes every case stale", async () => {
    for (const pins of [
      { model: "claude-opus-5-5" },
      { judgeModel: "claude-sonnet-5-5" },
    ]) {
      assert.deepEqual(
        await staleAfter(async (root) => {
          const recorded = JSON.parse(
            await readFile(join(root, "evals/ledger.json"), "utf8"),
          );
          await write(root, {
            "evals/ledger.json": ledger(recorded.cases, pins),
          });
        }),
        allCases,
        JSON.stringify(pins),
      );
    }
    assert.deepEqual(
      await staleAfter((root) =>
        write(root, { "package.json": packageJson("2.1.338") }),
      ),
      allCases,
    );
  });

  test("a change to the eval plugin's hooks makes every case stale", async () => {
    assert.deepEqual(
      await staleAfter((root) =>
        write(root, {
          ".claude/settings.json": settings(
            wikiHook.replace("hook lint", "hook summary"),
            stopHook,
          ),
        }),
      ),
      allCases,
    );
  });

  test("nothing else makes a case stale: a hook the eval plugin leaves out, other files, node_modules or a recorded result", async () => {
    for (const [name, change] of [
      [
        "a hook that isn't the wiki's",
        (root: string) =>
          write(root, {
            ".claude/settings.json": settings(
              wikiHook,
              stopHook.replace("stop", "push"),
            ),
          }),
      ],
      [
        "other files",
        (root: string) =>
          write(root, {
            "README.md": "# Changed\n",
            "tests/a.test.ts": "test();\n",
            "docs/specs/a-spec.md": "# A spec\n",
            "docs/research/raw/2026-12-11-a-report.md": "# Report\n",
            "node_modules/yaml/index.js": "export const x = 1;\n",
            "src/wiki/lint.ts.swp": "ignored\n",
          }),
      ],
      [
        "a recorded result",
        (root: string) =>
          edit(root, "evals/ledger.json", '"score": 1', '"score": 0.5'),
      ],
    ] as const) {
      assert.deepEqual(await staleAfter(change), [], name);
    }
  });

  test("exits 2 and says why when the ledger can't be read", async () => {
    const root = await makeRepo({ "evals/ledger.json": null });
    const result = await runEvals({
      args: ["stale"],
      repoRoot: root,
      childEnv: env,
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /evals\/ledger\.json/);
  });

  test("exits 2 and says why when git can't list the files", async () => {
    const root = await makeRepo();
    const result = await runEvals({
      args: ["stale"],
      repoRoot: root,
      childEnv: { PATH: "/nonexistent" },
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /git ls-files/);
  });
});

type CheckResult = {
  findings: { path: string; message: string }[];
  stale: Stale[];
};

async function check(root: string) {
  const result = await runEvals({
    args: ["check"],
    repoRoot: root,
    childEnv: env,
  });
  return { ...result, parsed: JSON.parse(result.stdout) as CheckResult };
}

describe("evals check", () => {
  test("passes a ledger with an entry for every case and none other, and lists stale cases without failing", async () => {
    const { exitCode, parsed } = await check(await makeRepo());
    assert.equal(exitCode, 0);
    assert.deepEqual(parsed.findings, []);
    assert.deepEqual(
      parsed.stale.map((c) => c.case),
      allCases,
    );
    const recorded = await check(await makeRecordedRepo());
    assert.deepEqual(recorded.parsed, { findings: [], stale: [] });
    assert.equal(recorded.exitCode, 0);
  });

  test("fails and names a missing entry, an orphan entry and each bad tag", async () => {
    const gone = "evals/cases/wiki-capture/gone";
    const { exitCode, parsed } = await check(
      await makeRepo({
        "evals/ledger.json": ledger({
          [canary]: null,
          [capture]: null,
          [trigger]: null,
          [gone]: null,
        }),
        [`${answer}/prompt.md`]:
          "---\ntags: [spec:no-such-spec, story:2]\n---\nWhat do we know?\n",
        [`${capture}/case.yaml`]:
          "tags: [spec:a-spec, spec:a-spec, story:one, story:1b]\n",
        [`${trigger}/case.yaml`]: "tags: [story:3, trigger]\n",
      }),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      {
        path: capture,
        message: "bad tag story:one: a story tag is story:<n><part>",
      },
      {
        path: capture,
        message: "has 2 spec: tags, but a case with story tags has exactly one",
      },
      {
        path: answer,
        message: "has no entry in evals/ledger.json",
      },
      {
        path: answer,
        message: "bad tag spec:no-such-spec: docs/specs has no such ledger",
      },
      {
        path: trigger,
        message: "has 0 spec: tags, but a case with story tags has exactly one",
      },
      {
        path: gone,
        message: "has an entry in evals/ledger.json, but is no eval case",
      },
    ]);
  });

  test("fails, naming the ledger, when it is missing or breaks its schema", async () => {
    for (const text of [
      null,
      "not json",
      ledger({ [canary]: { ...entry("abc"), score: 2 } }),
    ]) {
      const { exitCode, parsed } = await check(
        await makeRepo({ "evals/ledger.json": text }),
      );
      assert.equal(exitCode, 1, String(text));
      assert.equal(parsed.findings.length, 1, String(text));
      assert.equal(parsed.findings[0]?.path, "evals/ledger.json");
      assert.deepEqual(parsed.stale, []);
    }
  });

  test("fails, naming package.json, when it pins no claude CLI", async () => {
    const { exitCode, parsed } = await check(
      await makeRepo({ "package.json": "{}" }),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      {
        path: "package.json",
        message: "pins no @anthropic-ai/claude-code version",
      },
    ]);
  });

  test("fails, naming the file, on a case.yaml that isn't YAML", async () => {
    const { exitCode, parsed } = await check(
      await makeRepo({ [`${capture}/case.yaml`]: "tags: [unclosed\n" }),
    );
    assert.equal(exitCode, 1);
    assert.equal(parsed.findings[0]?.path, `${capture}/case.yaml`);
  });

  test("passes this repo", async () => {
    const { exitCode, parsed } = await check(repoRoot);
    assert.deepEqual(parsed.findings, []);
    assert.equal(exitCode, 0);
  });
});

describe("evals", () => {
  test("with no subcommand, or an unknown one or option, prints its usage and exits 2", async () => {
    const root = await makeRepo();
    for (const args of [
      [],
      ["nonsense"],
      ["check", "--bogus"],
      ["stale", "x"],
    ]) {
      const result = await runEvals({ args, repoRoot: root });
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /^Usage: evals/m);
    }
  });
});

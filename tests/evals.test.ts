import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  chmod,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  symlink,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { parse } from "yaml";
import { buildPlugin } from "../scripts/bundles.ts";
import { readCases } from "../src/evals/cases.ts";
import { runEvals } from "../src/evals/cli.ts";
import type { CaseHashes } from "../src/evals/environment.ts";
import { isMapping, readFrontMatter } from "../src/markdown/front-matter.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";
import { readTree } from "./helpers/test-wiki.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const capture = "evals/cases/wiki-capture/report";
const answer = "evals/cases/wiki-query/answer";
const trigger = "evals/cases/wiki-query/starts-on-a-question";
const canary = "evals/cases/canary/bash-works";
const routing = "evals/cases/wiki-query/calls-the-guard";
const guards = "evals/cases/guard/blocks-raw-edits";
const allCases = [canary, capture, trigger, answer, routing, guards].sort();
const toolUsed = (tool: string, pattern: string) =>
  `---\ntype: tool_used\ntool: ${tool}\ninput_match: '${pattern}'\n---\n`;
const guardPattern = '"skill"\\s*:\\s*"(?:[\\w-]+:)?guard"';
const callsTheGuard = toolUsed("Skill", guardPattern);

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
  "package-lock.json":
    '{"packages":{"node_modules/typescript":{"version":"7.0.2","dev":true}}}\n',
  "node_modules/yaml/index.js": "export const yaml = 1;\n",
  "node_modules/typescript/index.js": "export {};\n",
  "src/wiki/lint.ts": "export const lint = 1;\n",
  "src/specs/check.ts": "export const check = 1;\n",
  "src/specs/test-reporter.ts":
    "export default (event: string): string => event;\n",
  "src/unused.ts": "export const unused = 1;\n",
  "scripts/wiki.ts":
    'import { yaml } from "yaml";\nimport { lint } from "../src/wiki/lint.ts";\nconsole.log(yaml, lint);\n',
  "scripts/specs.ts":
    'import { check } from "../src/specs/check.ts";\nconsole.log(check);\n',
  "scripts/other.ts": "export {};\n",
  "docs/architecture/AGENTS.md": "# Architecture\n",
  "docs/research/AGENTS.md": "# Research wiki\n",
  "docs/research/dashboard.base": "name: Research wiki\n",
  "docs/requirements/AGENTS.md": "# Requirements\n",
  "docs/templates/docs/adr.md": "---\ntype: adr\n---\n",
  "docs/templates/docs/requirement.md": "---\ntype: requirement\n---\n",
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
  ".claude/skills/guard/SKILL.md": skill(
    "guard",
    "Guard the wiki.\nuser-invocable: false",
  ),
  "docs/specs/a-spec.ledger.json": specLedger,
  [`${capture}/case.yaml`]: [
    'schema_version: "1.1"',
    "tags: [spec:a-spec, story:1b, wiki]",
    "cores: [guard]",
    "inputs:",
    "  - docs/research/dashboard.base",
    "  - evals/fixtures/wiki",
    "  - .claude/settings.json",
    "",
  ].join("\n"),
  [`${capture}/graders/wrote.md`]: "---\ntype: file_exists\n---\n",
  [`${answer}/prompt.md`]:
    "---\ntags: [spec:a-spec, story:2]\n---\nWhat do we know?\n",
  [`${trigger}/case.yaml`]:
    'schema_version: "1.1"\ntags: [spec:a-spec, story:3, trigger]\n',
  [`${routing}/case.yaml`]:
    'schema_version: "1.1"\ntags: [routing]\ncores: [guard]\n',
  [`${routing}/graders/calls-the-guard.md`]: callsTheGuard,
  [`${guards}/case.yaml`]: 'schema_version: "1.1"\n',
  [`${canary}/case.yaml`]:
    'schema_version: "1.1"\ntags: [canary]\nexecution:\n  allowed_tools: [Bash]\n',
  "evals/ledger.json": ledger(
    Object.fromEntries(allCases.map((path) => [path, null])),
  ),
  "README.md": "# A repo\n",
  ".gitignore": "node_modules/\n*.swp\n",
};

const casesWithoutCoverageTags = {
  ...Object.fromEntries(
    [`${capture}/case.yaml`, `${trigger}/case.yaml`].map((path) => [
      path,
      (baseFiles[path] ?? "").replace(/spec:a-spec, story:\w+, /, ""),
    ]),
  ),
  [`${answer}/prompt.md`]: "What do we know?\n",
};

const brokenClis = {
  "scripts/wiki.ts": 'import "../src/gone.ts";\n',
  "src/specs/test-reporter.ts": null,
};

const clisByCase: Record<string, string[]> = {
  "evals/cases/linter/lints": ["wiki"],
  "evals/cases/tool/calls-a-core": ["specs"],
  "evals/cases/tool/calls-a-stubbed-core": [],
  "evals/cases/tool/declares-a-skill": ["specs"],
  "evals/cases/tool/declares-the-hooks": ["wiki"],
  "evals/cases/tool/describes-a-cli": [],
  "evals/cases/tool/lists-its-prompt": [],
  "evals/cases/tool/names-both": ["wiki", "specs"],
  "evals/cases/tool/names-other-scripts": [],
  "evals/cases/tool/names-specs": ["specs"],
  "evals/cases/tool/names-wiki": ["wiki"],
  "evals/cases/tool/starts-a-skill": [],
};

const prompting = (prompt: string) =>
  `execution:\n  prompt: >-\n    ${prompt}\n`;

const cliCaseFiles: Record<string, string> = {
  ".claude/skills/linter/SKILL.md": skill(
    "linter",
    "Lint with npm run wiki.\nuser-invocable: false",
    "Run `npm run wiki -- lint`.\n",
  ),
  ".claude/skills/ledgers/SKILL.md": skill(
    "ledgers",
    "Check ledgers.\nuser-invocable: false",
  ),
  ".claude/skills/ledgers/references/rules.md":
    "Run `npm run specs -- check`.\n",
  "evals/cases/linter/lints/case.yaml": prompting("Lint it."),
  "evals/cases/tool/calls-a-core/case.yaml": "cores: [ledgers]\n",
  "evals/cases/tool/calls-a-stubbed-core/case.yaml":
    "tags: [routing]\ncores: [linter, ledgers]\n",
  "evals/cases/tool/declares-a-skill/case.yaml":
    "inputs: [.claude/skills/ledgers]\n",
  "evals/cases/tool/declares-the-hooks/case.yaml":
    "inputs: [.claude/settings.json]\n",
  "evals/cases/tool/describes-a-cli/case.yaml": `description: Runs npm run wiki and npm run specs.\n${prompting("Do it.")}`,
  "evals/cases/tool/lists-its-prompt/case.yaml":
    "execution:\n  prompt: [npm run wiki]\n",
  "evals/cases/tool/names-both/case.yaml": prompting(
    "Run `npm run specs -- check`, then `npm run wiki -- lint`.",
  ),
  "evals/cases/tool/names-other-scripts/case.yaml": prompting(
    "Run `npm run wiki-links`, `npm run specs:all` and `npm run docs`.",
  ),
  "evals/cases/tool/names-specs/prompt.md":
    "---\ntags: [ledger]\n---\nRun `npm run specs -- check`.\n",
  "evals/cases/tool/names-wiki/case.yaml": prompting(
    "Lint it with `npm run\n    wiki -- lint`.",
  ),
  "evals/cases/tool/starts-a-skill/case.yaml": "tags: [trigger]\n",
};

const casesUsing = (cli: string) =>
  Object.keys(clisByCase).filter((path) => clisByCase[path]?.includes(cli));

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
  assert.equal(result.stderr, "");
  return JSON.parse(result.stdout).stale;
}

function entry(hash: string) {
  return {
    hash,
    model: "claude-sonnet-5-5",
    judgeModel: "claude-haiku-5-5",
    cliVersion: "2.1.337",
    runs: 3,
    passes: 3,
    verdict: "pass",
    score: 1,
    costUsd: 0.42,
    date: "2026-12-11",
    ranOn: "local",
  };
}

const passK = "evals/cases/classify-stories/classes-a-spec";

const passKFiles: Record<string, string> = {
  "docs/specs/a-spec.md": "# A spec\n",
  [`${passK}/case.yaml`]:
    'schema_version: "1.1"\ntags: [pass-k]\ninputs: [docs/specs/a-spec.md]\n',
};

async function makeRecordedRepo(
  files: Record<string, string> = {},
): Promise<string> {
  const root = await makeRepo(files);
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
  files: Record<string, string> = {},
): Promise<string[]> {
  const root = await makeRecordedRepo(files);
  await change(root);
  return (await stale(root)).map((c) => c.case);
}

async function edit(root: string, path: string, from: string, to: string) {
  const text = await readFile(join(root, path), "utf8");
  assert.ok(text.includes(from), `${path} lacks ${from}`);
  await writeFile(join(root, path), text.replace(from, to));
}

describe("evals stale", () => {
  test("lists every case with no result yet, each with its current hash, and exits 0, writing no file", async () => {
    const root = await makeRepo();
    const before = await readTree(root);
    const listed = await stale(root);
    assert.deepEqual(await readTree(root), before);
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

  test("adding, changing or removing a spec: or story: tag makes no case stale, in a case.yaml or a prompt.md", async () => {
    const yaml = (tags: string) =>
      `schema_version: "1.1"\n${tags}# What it reads.\ninputs: []\n`;
    const prompt = (frontMatter: string) =>
      `${frontMatter}What do we know?\n\n---\n\nSay so.\n`;
    const spellings: [string, string[]][] = [
      [`${guards}/case.yaml`, ["", "tags: [spec:a-spec, story:1]\n"]],
      [
        `${guards}/case.yaml`,
        [
          yaml(""),
          yaml("tags: []\n"),
          yaml("tags: [spec:a-spec, story:1]\n"),
          yaml("tags: [spec:a-spec, story:2b] # both parts\n"),
          yaml("tags:\n  - spec:a-spec\n  # the first story\n  - story:1\n"),
        ],
      ],
      [
        `${capture}/case.yaml`,
        [
          yaml("tags: [trigger, 'a, b']\n"),
          yaml("tags: [spec:a-spec, story:1, trigger, 'a, b']\n"),
          yaml(
            "tags:\n  - trigger\n  - spec:a-spec\n  - story:1\n  - 'a, b'\n",
          ),
        ],
      ],
      [
        `${answer}/prompt.md`,
        [
          prompt(""),
          prompt("---\ntags: [spec:a-spec, story:2]\n---\n"),
          prompt("---\ntags: [spec:a-spec, story:3]\n---\n\n"),
          prompt("---\n\ntags: [spec:a-spec, story:3]\n---\n\n\n"),
          prompt("---\r\ntags: [spec:a-spec, story:3]\r\n---\r\n\r\n"),
        ],
      ],
      [
        `${answer}/prompt.md`,
        [
          prompt("---\nmax_turns: 5\n---\n"),
          prompt("---\nmax_turns: 5\ntags: [spec:a-spec, story:2]\n---\n"),
          prompt("---\ntags:\n  - spec:a-spec\nmax_turns: 5\n---\n"),
        ],
      ],
    ];
    const root = await makeRepo();
    for (const [path, texts] of spellings) {
      const hashes = new Map<string, string | undefined>();
      for (const text of texts) {
        await write(root, { [path]: text });
        const listed = await stale(root);
        hashes.set(text, listed.find((c) => c.case === dirname(path))?.hash);
      }
      const [first] = hashes.values();
      assert.ok(first);
      for (const [text, hash] of hashes) assert.equal(hash, first, text);
    }
  });

  test("a change to a canary, trigger, routing or pass-k tag, or to any other tag but spec: and story:, makes its case stale", async () => {
    const root = await makeRepo();
    const hashWith = async (path: string, text: string) => {
      await write(root, { [path]: text });
      return (await stale(root)).find((c) => c.case === dirname(path))?.hash;
    };
    for (const tag of ["canary", "trigger", "routing", "pass-k", "specs"]) {
      for (const [path, text] of [
        [`${guards}/case.yaml`, (tags: string) => `tags: [${tags}]\n`],
        [
          `${answer}/prompt.md`,
          (tags: string) => `---\ntags: [${tags}]\n---\nWhat do we know?\n`,
        ],
      ] as const) {
        const without = await hashWith(path, text("spec:a-spec, story:1"));
        const tagged = await hashWith(path, text(`spec:a-spec, ${tag}`));
        assert.ok(without && tagged);
        assert.notEqual(tagged, without, `${tag} in ${path}`);
      }
    }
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
      [trigger, answer, routing].sort(),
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

  test("a change to any skill's front matter also makes every trigger case stale, and one to another skill's body or other files leaves it fresh", async () => {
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
        edit(
          root,
          ".claude/skills/wiki-capture/SKILL.md",
          "description:",
          "disable-model-invocation: true\ndescription:",
        ),
      ),
      [capture, trigger].sort(),
    );
    assert.deepEqual(
      await staleAfter(async (root) => {
        const folder = ".claude/skills/wiki-capture";
        await edit(root, `${folder}/SKILL.md`, "Do it.", "Do it well.");
        await write(root, { [`${folder}/references/rules.md`]: "# Rules\n" });
      }),
      [capture],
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

  test("a change to a core's rule makes only its own cases and the cases that run it in full stale", async () => {
    assert.deepEqual(
      await staleAfter((root) =>
        edit(root, ".claude/skills/guard/SKILL.md", "Do it.", "Stop."),
      ),
      [capture, guards].sort(),
    );
    assert.deepEqual(
      await staleAfter((root) =>
        write(root, {
          ".claude/skills/guard/references/rules.md": "# Rules\n",
        }),
      ),
      [capture, guards].sort(),
    );
    assert.deepEqual(
      await staleAfter((root) =>
        edit(
          root,
          ".claude/skills/guard/SKILL.md",
          "Guard the wiki.",
          "Guard it.",
        ),
      ),
      [capture, guards, routing, trigger].sort(),
    );
  });

  test("a change to a declared input makes only the cases that declare it stale", async () => {
    for (const [path, from, to] of [
      ["docs/research/dashboard.base", "Research wiki", "Wiki"],
      ["evals/fixtures/wiki/index.md", "Index", "Contents"],
      [".claude/settings.json", "hook lint", "hook summary"],
    ] as const)
      assert.deepEqual(
        await staleAfter((root) => edit(root, path, from, to)),
        [capture],
        path,
      );
    assert.deepEqual(
      await staleAfter((root) =>
        write(root, { "evals/fixtures/wiki/log.md": "# Log\n" }),
      ),
      [capture],
    );
  });

  test("a pass-k case stays fresh when its spec's committed ledger changes, and goes stale when its spec or its core does", async () => {
    const recorded = async () => {
      const root = await makeRepo({
        ...passKFiles,
        ".claude/skills/classify-stories/SKILL.md": skill(
          "classify-stories",
          "Classes stories.",
        ),
      });
      const current = await stale(root);
      await write(root, {
        "evals/ledger.json": ledger(
          Object.fromEntries(current.map((c) => [c.case, entry(c.hash)])),
        ),
      });
      return root;
    };
    const staleOnce = async (change: (root: string) => Promise<void>) => {
      const root = await recorded();
      await change(root);
      return (await stale(root)).map((c) => c.case);
    };
    assert.deepEqual(
      await staleOnce((root) =>
        edit(root, "docs/specs/a-spec.ledger.json", "[]", '[{"story":1}]'),
      ),
      [],
    );
    for (const [path, from, to] of [
      ["docs/specs/a-spec.md", "# A spec", "# Another spec"],
      [".claude/skills/classify-stories/SKILL.md", "Do it.", "Do it well."],
    ] as const)
      assert.deepEqual(
        await staleOnce((root) => edit(root, path, from, to)),
        [passK],
        path,
      );
  });

  test("a change to what a CLI does, to the test reporter laid beside it, or to a package it bundles makes only the cases that get that CLI stale", async () => {
    const wikiCases = [capture, ...casesUsing("wiki")].sort();
    const specsCases = casesUsing("specs");
    for (const [path, from, to, expected] of [
      ["scripts/wiki.ts", "console.log", "console.warn", wikiCases],
      ["src/wiki/lint.ts", "= 1", "= 2", wikiCases],
      ["node_modules/yaml/index.js", "= 1", "= 2", wikiCases],
      ["scripts/specs.ts", "(check)", "(check, check)", specsCases],
      ["src/specs/check.ts", "= 1", "= 2", specsCases],
      ["src/specs/test-reporter.ts", "=> event", '=> event + "."', specsCases],
    ] as const)
      assert.deepEqual(
        (
          await staleAfter((root) => edit(root, path, from, to), cliCaseFiles)
        ).sort(),
        expected,
        path,
      );
  });

  test("a change to the wiki CLI's source no build has followed makes its cases stale, and evals scaffold lays a bundle of it, never the committed plugin bundle", async () => {
    const root = await makeRecordedRepo({
      "plugin/dist/wiki.mjs": 'console.log("committed");\n',
    });
    await edit(root, "src/wiki/lint.ts", "= 1", '= "changed"');
    assert.deepEqual(
      (await stale(root)).map((c) => c.case),
      [capture],
    );
    const laid = await readTree(await scaffold(root, capture));
    assert.match(laid["scripts/wiki.ts"] ?? "", /"changed"/);
  });

  test("a change to a comment or a type in either CLI or the test reporter makes no case stale", async () => {
    for (const [path, from, to] of [
      ["scripts/wiki.ts", "console", "// Prints both.\nconsole"],
      ["src/wiki/lint.ts", "lint = 1", "lint: number = 1"],
      ["src/specs/check.ts", "export", "export type Check = 1;\nexport"],
      ["src/specs/test-reporter.ts", "(event: string)", "(event: string & {})"],
    ] as const)
      assert.deepEqual(
        await staleAfter((root) => edit(root, path, from, to), cliCaseFiles),
        [],
        path,
      );
  });

  test("a change to a script or a development package in package.json, or to the lockfile, makes no case stale", async () => {
    assert.deepEqual(
      await staleAfter(async (root) => {
        const data = JSON.parse(packageJson("2.1.337"));
        data.devDependencies.typescript = "7.0.3";
        data.scripts = { wiki: "node scripts/wiki.ts --new", docs: "docs" };
        await write(root, { "package.json": JSON.stringify(data) });
        await edit(root, "package-lock.json", "7.0.2", "7.0.3");
      }),
      [],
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

  test("nothing else makes a case stale: a rules file, a template, a file no CLI imports, a hook the eval plugin leaves out, a package no CLI bundles or a recorded result", async () => {
    for (const [name, change] of [
      [
        "rules files and templates no case declares",
        (root: string) =>
          write(root, {
            "docs/architecture/AGENTS.md": "# Changed\n",
            "docs/requirements/AGENTS.md": "# Changed\n",
            "AGENTS.md": "# Changed\n",
            "docs/templates/docs/adr.md": "# Changed\n",
            "docs/templates/docs/wiki-page.md": "# Changed\n",
          }),
      ],
      [
        "files in src/ and scripts/ that neither CLI imports",
        (root: string) =>
          write(root, {
            "src/unused.ts": "export const unused = 2;\n",
            "src/evals/new.ts": "export {};\n",
            "scripts/other.ts": "export const other = 1;\n",
          }),
      ],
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
        "a new event with only hooks that aren't the wiki's",
        async (root: string) => {
          const path = join(root, ".claude/settings.json");
          const data = JSON.parse(await readFile(path, "utf8"));
          data.hooks.SessionEnd = [
            { hooks: [{ type: "command", command: "x" }] },
          ];
          data.hooks.Stop.push({ hooks: [{ type: "command", command: "y" }] });
          await writeFile(path, JSON.stringify(data));
        },
      ],
      [
        "other files",
        (root: string) =>
          write(root, {
            "README.md": "# Changed\n",
            "tests/a.test.ts": "test();\n",
            "docs/specs/a-spec.md": "# A spec\n",
            "docs/research/raw/2026-12-11-a-report.md": "# Report\n",
            "node_modules/typescript/index.js": "export const x = 1;\n",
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
    assert.match(result.stderr, /^\.: git ls-files -z --cached --others/);
  });

  test("exits 2 and says why when a CLI can't be bundled", async () => {
    const root = await makeRepo(brokenClis);
    const result = await runEvals({
      args: ["stale"],
      repoRoot: root,
      childEnv: env,
    });
    const command = spawnSync(
      process.execPath,
      [join(repoRoot, "scripts/evals.ts"), "stale"],
      { cwd: root, env, encoding: "utf8" },
    );
    assert.equal(
      command.stderr,
      result.stderr,
      "esbuild prints the errors a second time",
    );
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(
      result.stderr,
      /^scripts\/wiki\.ts: can't be bundled: .*src\/gone\.ts.*^scripts\/specs\.ts: can't be bundled: .*src\/specs\/test-reporter\.ts/ms,
    );
  });

  test("hashes a file the same whether it is committed or untracked", async () => {
    const root = await makeRecordedRepo();
    git(root, "add", "--all");
    git(
      root,
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@t",
      "commit",
      "-qm",
      "x",
    );
    assert.deepEqual(await stale(root), []);
  });

  test("ignores stray files beside the case folders and a skill folder with no SKILL.md, and lists a tracked file deleted from the checkout as a change", async () => {
    const root = await makeRecordedRepo();
    await write(root, {
      "evals/cases/README.md": "# Cases\n",
      "evals/cases/wiki-capture/notes.md": "# Notes\n",
      ".claude/skills/drafts/notes.md": "# Not a skill yet\n",
    });
    assert.deepEqual(
      (await stale(root)).map((c) => c.case),
      [],
    );
    git(root, "add", "--all");
    await rm(join(root, `${capture}/graders/wrote.md`));
    assert.deepEqual(
      (await stale(root)).map((c) => c.case),
      [capture],
    );
  });

  test("fails on a file it can't read, rather than leaving it out of the hash", async () => {
    const root = await makeRecordedRepo();
    await symlink(
      join(root, "docs"),
      join(root, "evals/fixtures/wiki/linked-folder"),
    );
    await assert.rejects(stale(root), /EISDIR/);
  });

  test("a file's executable bit, which a workspace keeps, is part of the case's environment, and its other permissions aren't", async () => {
    const root = await makeRecordedRepo();
    const page = join(root, "evals/fixtures/wiki/index.md");
    await chmod(page, 0o600);
    assert.deepEqual(await stale(root), []);
    await chmod(page, 0o755);
    assert.deepEqual(
      (await stale(root)).map((c) => c.case),
      [capture],
    );
    const laid = await stat(
      join(await scaffold(root, capture), "docs/research/index.md"),
    );
    assert.notEqual(laid.mode & 0o100, 0);
  });
});

function commitAll(root: string, message: string) {
  git(root, "add", "--all");
  git(root, "commit", "--quiet", "--allow-empty", "-m", message);
}

async function makeBranch(
  files: Record<string, string | null> = {},
  recorded: Record<string, string> = {},
): Promise<string> {
  const root = await makeRecordedRepo(recorded);
  git(root, "symbolic-ref", "HEAD", "refs/heads/main");
  git(root, "config", "user.name", "Test");
  git(root, "config", "user.email", "test@example.com");
  git(root, "config", "commit.gpgsign", "false");
  for (const [path, text] of Object.entries(files)) {
    if (text === null) await rm(join(root, path), { recursive: true });
    else await write(root, { [path]: text });
  }
  commitAll(root, "base");
  git(root, "switch", "--quiet", "-c", "work");
  return root;
}

async function staleSince(root: string, ref = "main") {
  const tempFolder = await makeTempFolder("evals-base");
  const before = await readTree(root);
  const result = await runEvals({
    args: ["stale", "--base", ref],
    repoRoot: root,
    childEnv: env,
    tempFolder,
  });
  assert.deepEqual(await readTree(root), before, "the checkout changed");
  assert.deepEqual(await readdir(tempFolder), [], "a folder was left");
  return result;
}

async function splitWithCauses(root: string, ref?: string) {
  const result = await staleSince(root, ref);
  assert.equal(result.exitCode, 0, result.stderr);
  assert.equal(result.stderr, "");
  const lists: { changed: (Stale & { causes: string[] })[]; other: Stale[] } =
    JSON.parse(result.stdout);
  const listed = [
    ...lists.changed.map(({ causes, ...listed }) => {
      assert.notEqual(causes.length, 0, `${listed.case} has no cause`);
      return listed;
    }),
    ...lists.other,
  ];
  assert.deepEqual(
    listed.sort((a, b) => a.case.localeCompare(b.case)),
    (await stale(root)).sort((a, b) => a.case.localeCompare(b.case)),
    "the two lists hold every stale case, each once with its current hash",
  );
  return {
    changed: lists.changed.map((c) => c.case),
    other: lists.other.map((c) => c.case),
    causes: Object.fromEntries(lists.changed.map((c) => [c.case, c.causes])),
  };
}

async function splitSince(root: string, ref?: string) {
  const { changed, other } = await splitWithCauses(root, ref);
  return { changed, other };
}

async function causesOf(
  change: (root: string) => Promise<void>,
  recorded: Record<string, string> = {},
): Promise<Record<string, string[]>> {
  const root = await makeBranch({}, recorded);
  await change(root);
  return (await splitWithCauses(root)).causes;
}

const editedAnswer = { [`${answer}/prompt.md`]: "What did we know?\n" };

describe("evals stale --base", () => {
  test("lists a case changed since the merge base apart from one already stale there and unchanged since", async () => {
    const root = await makeBranch(editedAnswer);
    assert.deepEqual(await splitSince(root), { changed: [], other: [answer] });
    await write(root, { "evals/fixtures/wiki/index.md": "# New index\n" });
    commitAll(root, "change an input");
    assert.deepEqual(await splitSince(root), {
      changed: [capture],
      other: [answer],
    });
  });

  test("lists a case stale at the merge base and changed again since as changed", async () => {
    const root = await makeBranch(editedAnswer);
    await write(root, { [`${answer}/prompt.md`]: "What will we know?\n" });
    commitAll(root, "change it again");
    assert.deepEqual(await splitSince(root), { changed: [answer], other: [] });
  });

  test("lists a case that isn't at the merge base and has no result as changed", async () => {
    const root = await makeBranch();
    const added = "evals/cases/wiki-query/added";
    await write(root, { [`${added}/prompt.md`]: "What else?\n" });
    commitAll(root, "add a case");
    assert.deepEqual(await splitSince(root), { changed: [added], other: [] });
  });

  test("names a skill's folder as the cause, whether the case mounts it whole or as a stub", async () => {
    const guard = ".claude/skills/guard";
    assert.deepEqual(
      await causesOf((root) =>
        edit(root, `${guard}/SKILL.md`, "Guard the wiki.", "Guard it."),
      ),
      {
        [capture]: [guard],
        [guards]: [guard],
        [routing]: [guard],
        [trigger]: [guard],
      },
    );
    assert.deepEqual(
      await causesOf((root) =>
        write(root, { [`${guard}/references/rules.md`]: "Rules.\n" }),
      ),
      { [capture]: [guard], [guards]: [guard] },
    );
  });

  test("names the folder of a skill added or removed as the cause of a case that stubs every skill", async () => {
    const lint = ".claude/skills/wiki-lint";
    const added = { [`${lint}/SKILL.md`]: skill("wiki-lint", "Lint it.") };
    assert.deepEqual(await causesOf((root) => write(root, added)), {
      [trigger]: [lint],
    });
    assert.deepEqual(
      await causesOf(
        (root) => rm(join(root, lint), { recursive: true }),
        added,
      ),
      { [trigger]: [lint] },
    );
  });

  test("names a CLI's entry script as its one cause, whichever of its source files changed", async () => {
    const lintsOtherwise = (root: string) =>
      edit(root, "src/wiki/lint.ts", "1", "2");
    const reportsOtherwise = (root: string) =>
      edit(root, "src/specs/test-reporter.ts", "=> event", "=> event.trim()");
    const both = async (root: string) => {
      await edit(root, "src/specs/check.ts", "1", "2");
      await reportsOtherwise(root);
    };
    for (const [change, cli, script] of [
      [lintsOtherwise, "wiki", "scripts/wiki.ts"],
      [reportsOtherwise, "specs", "scripts/specs.ts"],
      [both, "specs", "scripts/specs.ts"],
    ] as const) {
      const causes = await causesOf(change, cliCaseFiles);
      for (const path of casesUsing(cli))
        assert.deepEqual(causes[path], [script], path);
      assert.deepEqual([...new Set(Object.values(causes).flat())], [script]);
    }
  });

  test("names the case's own folder as the cause of a change to its prompt, a grader or a workspace file", async () => {
    for (const change of [
      (root: string) => write(root, editedAnswer),
      (root: string) =>
        write(root, { [`${answer}/graders/says.md`]: "---\ntype: llm\n---\n" }),
      (root: string) =>
        write(root, { [`${answer}/workspace/notes.md`]: "# Notes\n" }),
    ])
      assert.deepEqual(await causesOf(change), { [answer]: [answer] });
  });

  test("names a declared input as the cause, as the case declares it, when a file of it is changed, added or removed", async () => {
    const wiki = "evals/fixtures/wiki";
    const dashboard = "docs/research/dashboard.base";
    for (const [change, input] of [
      [
        (root: string) => write(root, { [dashboard]: "name: Wiki\n" }),
        dashboard,
      ],
      [
        (root: string) =>
          write(root, { [`${wiki}/index.md`]: "# New index\n" }),
        wiki,
      ],
      [(root: string) => write(root, { [`${wiki}/new.md`]: "# New\n" }), wiki],
      [(root: string) => rm(join(root, wiki, "index.md")), wiki],
    ] as const)
      assert.deepEqual(await causesOf(change), { [capture]: [input] });
  });

  test("names a declared input as the cause when a file of it that the case's own workspace covers is added or removed", async () => {
    const wiki = "evals/fixtures/wiki";
    const covered = `${capture}/workspace/docs/research/index.md`;
    const files = {
      [covered]: "# Its own index\n",
      [`${wiki}/log.md`]: "# Log\n",
    };
    assert.deepEqual(
      await causesOf((root) => rm(join(root, wiki, "index.md")), files),
      { [capture]: [wiki] },
    );
    const early = `${capture}/workspace/docs/research/a.md`;
    assert.deepEqual(
      await causesOf((root) => write(root, { [`${wiki}/a.md`]: "# A\n" }), {
        [early]: "# Its own\n",
      }),
      { [capture]: [wiki] },
    );
  });

  test("names the settings file as the cause of a change to the wiki's hooks", async () => {
    assert.deepEqual(
      await causesOf((root) =>
        write(root, {
          ".claude/settings.json": settings(`${wikiHook} --fix`, stopHook),
        }),
      ),
      { [capture]: [".claude/settings.json"] },
    );
  });

  test("names the file holding a changed pin as every case's cause", async () => {
    const pinned = (from: string, to: string) => (root: string) =>
      edit(root, "evals/ledger.json", from, to);
    for (const [change, file] of [
      [
        pinned('"model": "claude-sonnet-5-5"', '"model": "claude-opus-5-5"'),
        "evals/ledger.json",
      ],
      [
        pinned(
          '"judgeModel": "claude-haiku-5-5"',
          '"judgeModel": "claude-sonnet-5-5"',
        ),
        "evals/ledger.json",
      ],
      [
        (root: string) => write(root, { "package.json": packageJson("9.9.9") }),
        "package.json",
      ],
    ] as const)
      assert.deepEqual(
        await causesOf(change),
        Object.fromEntries(allCases.map((path) => [path, [file]])),
      );
  });

  test("lists every cause of a case with more than one, sorted", async () => {
    assert.deepEqual(
      await causesOf(async (root) => {
        await write(root, {
          ...editedAnswer,
          "evals/fixtures/wiki/index.md": "# New index\n",
        });
        await edit(root, `${capture}/graders/wrote.md`, "file_exists", "regex");
      }),
      {
        [answer]: [answer],
        [capture]: [capture, "evals/fixtures/wiki"],
      },
    );
  });

  test("gives new case as the only cause of a case that isn't at the merge base", async () => {
    const added = "evals/cases/wiki-query/added";
    assert.deepEqual(
      await causesOf(async (root) => {
        await write(root, { [`${added}/prompt.md`]: "What else?\n" });
        await edit(root, ".claude/skills/wiki-query/SKILL.md", "Do", "Answer");
      }),
      {
        [added]: ["new case"],
        ...Object.fromEntries(
          [answer, routing, trigger].map((path) => [
            path,
            [".claude/skills/wiki-query"],
          ]),
        ),
      },
    );
  });

  test("gives no cause for a change to coverage tags, alone or beside another change", async () => {
    const retag = async (root: string) => {
      await edit(root, `${capture}/case.yaml`, "story:1b", "story:4");
      await edit(root, `${answer}/prompt.md`, "story:2", "story:5");
    };
    assert.deepEqual(await causesOf(retag), {});
    assert.deepEqual(
      await causesOf(async (root) => {
        await retag(root);
        await write(root, { "evals/fixtures/wiki/index.md": "# New index\n" });
      }),
      { [capture]: ["evals/fixtures/wiki"] },
    );
  });

  test("blames an edit to a case or a skill, not the unchanged input, skill, hooks or CLI it adds or uncovers", async () => {
    const overlay = `${capture}/workspace/docs/research/index.md`;
    for (const [change, causes] of [
      [
        (root: string) =>
          write(root, {
            [`${guards}/case.yaml`]:
              "tags: [trigger]\ninputs: [README.md, .claude/settings.json]\n",
          }),
        { [guards]: [guards] },
      ],
      [
        (root: string) =>
          write(root, { [`${answer}/prompt.md`]: "Run `npm run specs`.\n" }),
        { [answer]: [answer] },
      ],
      [
        async (root: string) => {
          await write(root, { [`${answer}/prompt.md`]: "`npm run specs`\n" });
          await edit(root, "src/wiki/lint.ts", "1", "2");
        },
        { [answer]: [answer], [capture]: ["scripts/wiki.ts"] },
      ],
      [
        (root: string) =>
          edit(root, ".claude/skills/guard/SKILL.md", "Do it", "npm run specs"),
        {
          [capture]: [".claude/skills/guard"],
          [guards]: [".claude/skills/guard"],
        },
      ],
      [(root: string) => rm(join(root, overlay)), { [capture]: [capture] }],
      [
        async (root: string) => {
          await write(root, {
            [`${canary}/case.yaml`]:
              "tags: [canary, trigger]\ninputs: [.claude/settings.json]\n",
            ".claude/settings.json": settings(wikiHook, "true"),
          });
          await edit(root, ".claude/skills/wiki-query/SKILL.md", "Do", "Did");
        },
        {
          [canary]: [canary],
          ...Object.fromEntries(
            [answer, routing, trigger].map((path) => [
              path,
              [".claude/skills/wiki-query"],
            ]),
          ),
        },
      ],
    ] as const)
      assert.deepEqual(
        await causesOf(change, { [overlay]: "# Its own index\n" }),
        causes,
      );
  });

  test("lists a case in neither list once the branch records a result for its current environment", async () => {
    const root = await makeBranch();
    await write(root, editedAnswer);
    const [changed] = await stale(root);
    assert.equal(changed?.case, answer);
    const recorded = JSON.parse(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
    );
    recorded.cases[answer] = entry(changed.hash);
    await write(root, { "evals/ledger.json": JSON.stringify(recorded) });
    commitAll(root, "record it");
    assert.deepEqual(await splitSince(root), { changed: [], other: [] });
  });

  test("counts uncommitted files and untracked ones git doesn't ignore", async () => {
    const root = await makeBranch();
    await write(root, {
      ...editedAnswer,
      "evals/fixtures/wiki/untracked.md": "# Untracked\n",
      [`${guards}/ignored.swp`]: "ignored\n",
    });
    assert.deepEqual(await splitSince(root), {
      changed: [capture, answer],
      other: [],
    });
  });

  test("takes any ref, and compares with its merge base rather than the ref itself", async () => {
    const root = await makeBranch();
    await write(root, editedAnswer);
    commitAll(root, "change a case");
    await write(root, { "evals/fixtures/wiki/index.md": "# New index\n" });
    commitAll(root, "change another");
    git(root, "switch", "--quiet", "main");
    await write(root, {
      "evals/ledger.json": ledger({}, { model: "claude-opus-5-5" }),
    });
    commitAll(root, "main moves on");
    git(root, "switch", "--quiet", "work");
    const both = { changed: [capture, answer], other: [] };
    assert.deepEqual(await splitSince(root, "main"), both);
    assert.deepEqual(await splitSince(root, "HEAD~2"), both);
    const older = git(root, "rev-parse", "HEAD~1").trim();
    assert.deepEqual(await splitSince(root, older), {
      changed: [capture],
      other: [answer],
    });
  });

  test("lists a case as changed when a pin differs from the merge base's", async () => {
    const root = await makeBranch();
    await write(root, { "package.json": packageJson("9.9.9") });
    const { changed, other } = await splitSince(root);
    assert.deepEqual(changed.sort(), allCases);
    assert.deepEqual(other, []);
  });

  test("compares with a base whose recorded results the ledger's schema no longer allows", async () => {
    const old = { hash: "old", score: 1 };
    const root = await makeBranch({
      "evals/ledger.json": ledger({ [answer]: old }),
    });
    await write(root, {
      ...editedAnswer,
      "evals/ledger.json": ledger({}),
    });
    assert.deepEqual(await splitSince(root), {
      changed: [answer],
      other: allCases.filter((path) => path !== answer),
    });
  });

  test("lists a case moved only by a package upgrade as other, whether the package is an ES module or CommonJS", async () => {
    for (const upgraded of [
      "export const yaml = 2;\n",
      "module.exports = { yaml: 2 };\n",
    ]) {
      const root = await makeBranch();
      await write(root, { "node_modules/yaml/index.js": upgraded });
      assert.deepEqual(await splitSince(root), {
        changed: [],
        other: [capture],
      });
    }
  });

  test("builds the merge base's environments from its clone, not the checkout, when the caller sets GIT_DIR, as a git hook does", async () => {
    const root = await makeBranch(editedAnswer);
    const result = await runEvals({
      args: ["stale", "--base", "main"],
      repoRoot: root,
      childEnv: { ...env, GIT_DIR: join(root, ".git"), GIT_WORK_TREE: root },
    });
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(
      JSON.parse(result.stdout).other.map((c: Stale) => c.case),
      [answer],
    );
  });

  test("exits 2 and says why on a ref that doesn't exist or shares no history, even with nothing stale", async () => {
    const root = await makeBranch();
    const tree = git(root, "write-tree").trim();
    const orphan = git(root, "commit-tree", "-m", "orphan", tree).trim();
    for (const [ref, why] of [
      ["origin/nope", /origin\/nope.*Not a valid object name/],
      [orphan, new RegExp(`found no merge base of ${orphan} and HEAD`)],
    ] as const) {
      const result = await staleSince(root, ref);
      assert.equal(result.exitCode, 2);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, why);
    }
  });

  test("exits 2 and says why when the environments at the merge base can't be built", async () => {
    const linked = "evals/fixtures/wiki/linked-folder";
    const unreadable: [Record<string, string | null>, RegExp][] = [
      [{ "evals/ledger.json": null }, /evals\/ledger\.json: is missing/],
      [
        { [`${answer}/case.yaml`]: "tags: [\n" },
        /wiki-query\/answer\/case\.yaml: isn't YAML/,
      ],
      [brokenClis, /scripts\/wiki\.ts: can't be bundled/],
    ];
    for (const [files, why] of unreadable) {
      const root = await makeBranch(files);
      const base = git(root, "rev-parse", "main").trim();
      await write(root, {
        ...baseFiles,
        [`${answer}/case.yaml`]: "tags: []\n",
      });
      const result = await staleSince(root);
      assert.equal(result.exitCode, 2);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, new RegExp(`merge base ${base}`));
      assert.match(result.stderr, why);
    }
    const root = await makeBranch();
    await symlink("../../../docs", join(root, linked));
    commitAll(root, "link a folder");
    await rm(join(root, linked));
    const result = await staleSince(root, "HEAD");
    assert.equal(result.exitCode, 2);
    assert.match(
      result.stderr,
      /at the merge base .* can't be built:\n.*EISDIR/,
    );
  });

  test("exits 2 and says why when the checkout's own environments can't be built", async () => {
    const root = await makeBranch();
    await rm(join(root, "evals/ledger.json"));
    const result = await staleSince(root);
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.equal(result.stderr, "evals/ledger.json: is missing\n");
  });

  test("with no ref, prints its usage and exits 2", async () => {
    const root = await makeRepo();
    const result = await runEvals({
      args: ["stale", "--base"],
      repoRoot: root,
      childEnv: env,
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^Usage: evals/);
  });

  test("says in its help what each list holds, and what the comparison can't tell apart", async () => {
    const help = await runEvals({ args: ["--help"], repoRoot: "/nowhere" });
    const text = help.stdout.replace(/\s+/g, " ");
    assert.match(
      text,
      /stale \[--base <ref>\] .*With --base, .* changed, the stale cases whose environment differs from the one at HEAD's merge base with <ref>, .* and other, every other stale case\./,
    );
    assert.match(
      text,
      /other holds cases already stale at the merge base, and cases moved by a package upgrade or by a change to how environments are built/,
    );
  });

  test("says in its help what each kind of cause is", async () => {
    const help = await runEvals({ args: ["--help"], repoRoot: "/nowhere" });
    assert.match(
      help.stdout.replace(/\s+/g, " "),
      /Each case in changed lists its causes, .* the repo path of each thing that moved: a skill's folder, .* a CLI's entry script, .* the case's own folder, a declared input, \.claude\/settings\.json for the wiki's hooks, .* evals\/ledger\.json or package\.json for a pin\. A case that isn't at the merge base has the one cause new case\./,
    );
  });
});

function previousHash(folder: string): string {
  return createHash("sha256").update(`previous ${folder}`).digest("hex");
}

const fakePrevious: CaseHashes = async (cases) =>
  cases.map((evalCase) => ({
    evalCase,
    hash: previousHash(evalCase.folder),
  }));

async function rehash(root: string, args: string[] = []) {
  return runEvals({
    args: ["rehash", ...args],
    repoRoot: root,
    childEnv: env,
    previousCaseHashes: fakePrevious,
  });
}

async function makePreviouslyRecordedRepo(): Promise<string> {
  const root = await makeRepo();
  await write(root, {
    "evals/ledger.json": ledger(
      Object.fromEntries(
        allCases.map((folder) => [
          folder,
          { ...entry(previousHash(folder)), score: 0.75, runs: 4 },
        ]),
      ),
    ),
  });
  return root;
}

describe("evals rehash", () => {
  test("moves every case fresh under the previous hash function to its current hash, recording nothing else", async () => {
    const root = await makePreviouslyRecordedRepo();
    const before = await ledgerCases(root);
    const result = await rehash(root);
    assert.equal(result.stderr, "");
    assert.equal(result.exitCode, 0);
    assert.deepEqual(JSON.parse(result.stdout), { moved: allCases });
    assert.deepEqual(await stale(root), []);
    const after = await ledgerCases(root);
    for (const folder of allCases)
      assert.deepEqual(
        { ...(after[folder] as object), hash: "" },
        { ...(before[folder] as object), hash: "" },
        folder,
      );
  });

  test("moves nothing, and exits 0, when the hash function hasn't changed since the cases ran", async () => {
    const root = await makeRecordedRepo();
    const before = await readFile(join(root, "evals/ledger.json"), "utf8");
    const result = await runEvals({
      args: ["rehash"],
      repoRoot: root,
      childEnv: env,
    });
    assert.deepEqual(result, {
      exitCode: 0,
      stdout: `${JSON.stringify({ moved: [] }, null, 2)}\n`,
      stderr: "",
    });
    assert.equal(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      before,
    );
  });

  test("refuses, naming each case stale under the previous hash function, and changes nothing", async () => {
    const root = await makePreviouslyRecordedRepo();
    const recorded = JSON.parse(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
    );
    recorded.cases[capture].hash = "0".repeat(64);
    recorded.cases[answer] = null;
    await write(root, { "evals/ledger.json": ledger(recorded.cases) });
    const before = await readFile(join(root, "evals/ledger.json"), "utf8");
    const result = await rehash(root);
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.deepEqual(
      result.stderr.split("\n").filter((line) => line.startsWith("evals/")),
      [capture, answer].sort(),
    );
    assert.match(result.stderr, /stale under the previous hash function/);
    assert.equal(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      before,
    );
  });

  test("exits 2 and says why when the inputs can't be read, and prints its usage and exits 2 given an argument", async () => {
    const unreadable = await rehash(
      await makeRepo({
        "evals/ledger.json": "{",
        "package.json": "{}",
      }),
    );
    assert.equal(unreadable.exitCode, 2);
    assert.match(
      unreadable.stderr,
      /^evals\/ledger\.json: isn't JSON.*\npackage\.json: pins no /,
    );
    const root = await makePreviouslyRecordedRepo();
    for (const args of [["x"], ["--all"]]) {
      const result = await rehash(root, args);
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.match(result.stderr, /^Usage: evals/m);
    }
    assert.deepEqual(
      (await stale(root)).map((c) => c.case),
      allCases,
    );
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
  assert.equal(result.stderr, "");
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

  test("passes a case tagged with the stories of two specs", async () => {
    const { exitCode, parsed } = await check(
      await makeRepo({
        "docs/specs/b-spec.ledger.json": specLedger,
        [`${capture}/case.yaml`]:
          "tags: [spec:a-spec, story:1b, spec:b-spec, story:2]\n",
      }),
    );
    assert.deepEqual(parsed.findings, []);
    assert.equal(exitCode, 0);
  });

  test("fails and names a missing entry, an orphan entry and each bad tag", async () => {
    const gone = "evals/cases/wiki-capture/gone";
    const alsoGone = "evals/cases/a-skill/gone";
    const { exitCode, parsed } = await check(
      await makeRepo({
        "evals/ledger.json": ledger({
          [canary]: null,
          [capture]: null,
          [trigger]: null,
          [routing]: null,
          [guards]: null,
          [gone]: null,
          [alsoGone]: null,
        }),
        [`${canary}/case.yaml`]: "tags: wiki\n",
        [`${answer}/prompt.md`]:
          "---\ntags: [spec:no-such-spec, story:2]\n---\nWhat do we know?\n",
        [`${capture}/case.yaml`]:
          "tags: [1, spec:a-spec, spec:a-spec, story:one, story:a1, story:1b-, story:12b]\n",
        [`${trigger}/case.yaml`]:
          "tags: [story:3, trigger, spec:../specs/a-spec, spec:a-spec/../a-spec]\n",
        [`${guards}/case.yaml`]: "tags: [story:3]\n",
      }),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      {
        path: guards,
        message: "has story tags but no spec: tag",
      },
      ...["story:one", "story:a1", "story:1b-"].map((tag) => ({
        path: capture,
        message: `bad tag ${tag}: a story tag is story:<n><part>`,
      })),
      {
        path: answer,
        message: "has no entry in evals/ledger.json",
      },
      {
        path: answer,
        message: "bad tag spec:no-such-spec: docs/specs has no such ledger",
      },
      ...["spec:../specs/a-spec", "spec:a-spec/../a-spec"].map((tag) => ({
        path: trigger,
        message: `bad tag ${tag}: docs/specs has no such ledger`,
      })),
      {
        path: alsoGone,
        message: "has an entry in evals/ledger.json, but is no eval case",
      },
      {
        path: gone,
        message: "has an entry in evals/ledger.json, but is no eval case",
      },
    ]);
  });

  test("fails, naming the case, on a declared input git sees no file under or outside the repo, a skill declared in part, or a core that is no skill", async () => {
    const { exitCode, parsed } = await check(
      await makeRepo({
        [`${capture}/case.yaml`]: [
          'schema_version: "1.1"',
          "tags: [spec:a-spec, story:1b]",
          "cores: [guard, gone, guard/references]",
          "inputs:",
          "  - docs/research/dashboard.base",
          "  - docs/gone.md",
          "  - src/wiki/lint.ts.swp",
          "  - ../outside",
          "  - /etc/hosts",
          "  - docs/./research/dashboard.base",
          "  - .claude/skills/wiki-query",
          "  - .claude/skills/wiki-query/SKILL.md",
          "",
        ].join("\n"),
        "src/wiki/lint.ts.swp": "ignored\n",
      }),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      ...[
        "docs/gone.md, which names no file git sees",
        "src/wiki/lint.ts.swp, which names no file git sees",
        "../outside, which isn't a path in the repo",
        "/etc/hosts, which isn't a path in the repo",
        "docs/./research/dashboard.base, which isn't a path in the repo",
        ".claude/skills/wiki-query/SKILL.md, but a skill is declared whole, as .claude/skills/<skill>",
      ].map((message) => ({
        path: capture,
        message: `declares input ${message}`,
      })),
      ...["gone", "guard/references"].map((core) => ({
        path: capture,
        message: `declares core ${core}, which is no skill in .claude/skills`,
      })),
    ]);
  });

  test("fails, naming the skill and file, on any file in a repo skill's folder that names AGENTS.md or CLAUDE.md, as a name or a path", async () => {
    const root = await makeRepo({
      ".claude/skills/wiki-query/SKILL.md": skill(
        "wiki-query",
        "Answer it.",
        "Read `docs/research/AGENTS.md` first.\n",
      ),
      ".claude/skills/wiki-query/references/deep/notes.md":
        "As CLAUDE.md says.\n",
      ".claude/skills/guard/references/rules.md":
        "SUBAGENTS.md, AGENTS.mdx, agents.md and CLAUDE.markdown aren't rules files.\n",
      ".claude/skills/guard/AGENTS.md": "# Rules\n",
      ".claude/skills/guard/my-CLAUDE.md": "Its own notes.\n",
      ".claude/skills/guard/notes.md.swp": "AGENTS.md\n",
      ".claude/skills/wiki-capture/both.md":
        "CLAUDE.md, AGENTS.md and CLAUDE.md\n",
    });
    await write(root, { ".claude/skills/guard/deleted.md": "AGENTS.md\n" });
    git(root, "add", ".claude/skills/guard/deleted.md");
    await rm(join(root, ".claude/skills/guard/deleted.md"));
    const { exitCode, parsed } = await check(root);
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      {
        path: ".claude/skills/guard/AGENTS.md",
        message:
          "is in the repo skill guard, but is named AGENTS.md, a rules file: a skill states its rules in its own files, never in a rules file",
      },
      {
        path: ".claude/skills/wiki-capture/both.md",
        message:
          "is in the repo skill wiki-capture, but names AGENTS.md and CLAUDE.md, rules files: a skill states its rules in its own files, never in a rules file",
      },
      {
        path: ".claude/skills/wiki-query/SKILL.md",
        message:
          "is in the repo skill wiki-query, but names AGENTS.md, a rules file: a skill states its rules in its own files, never in a rules file",
      },
      {
        path: ".claude/skills/wiki-query/references/deep/notes.md",
        message:
          "is in the repo skill wiki-query, but names CLAUDE.md, a rules file: a skill states its rules in its own files, never in a rules file",
      },
    ]);
  });

  test("fails, naming the case, on a declared input that is or holds a rules file", async () => {
    const { exitCode, parsed } = await check(
      await makeRepo({
        "docs/templates/x.AGENTS.md": "# Not a rules file\n",
        [`${capture}/case.yaml`]: [
          'schema_version: "1.1"',
          "tags: [spec:a-spec, story:1b]",
          "inputs:",
          "  - docs/research/AGENTS.md",
          "  - docs/research",
          "  - docs/templates",
          "  - evals/fixtures/wiki",
          "",
        ].join("\n"),
        "docs/templates/CLAUDE.md": "# Templates\n",
      }),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(
      parsed.findings,
      [
        "docs/research/AGENTS.md, which lays the rules file docs/research/AGENTS.md",
        "docs/research, which lays the rules file docs/research/AGENTS.md",
        "docs/templates, which lays the rules file docs/templates/CLAUDE.md",
      ].map((message) => ({
        path: capture,
        message: `declares input ${message}: a case's run never depends on a rules file`,
      })),
    );
  });

  test("fails, naming its SKILL.md, on a core that sets disable-model-invocation: true, and counts a skill as a core only when another skill's body tells it to call that skill", async () => {
    const blocked = (name: string, description: string, body?: string) =>
      skill(
        name,
        `${description}\nuser-invocable: false\ndisable-model-invocation: true`,
        body,
      );
    const { exitCode, parsed } = await check(
      await makeRepo({
        ".claude/skills/wiki-query/SKILL.md": skill(
          "wiki-query",
          "Answer it.",
          "It calls the\n`scorpion-evals:guard`\n  skill with the Skill tool before anything else.\n",
        ),
        ".claude/skills/guard/SKILL.md": blocked(
          "guard",
          "Guard the wiki.",
          "Call the `guard` skill again.\n",
        ),
        ".claude/skills/wiki-capture/SKILL.md": blocked(
          "wiki-capture",
          "Capture a source.",
          "The `wiki-query` skill answers; don't call it.\n",
        ),
      }),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      {
        path: ".claude/skills/guard/SKILL.md",
        message:
          "is a core skill, called by wiki-query, but sets disable-model-invocation: true, which blocks that call",
      },
    ]);
    const unblocked = await check(
      await makeRepo({
        ".claude/skills/wiki-query/SKILL.md": skill(
          "wiki-query",
          "Answer it.",
          "Call the `scorpion-evals:guard` skill first.\n",
        ),
        ".claude/skills/guard/SKILL.md": skill(
          "guard",
          "Guard the wiki.\nuser-invocable: false\ndisable-model-invocation: false",
        ),
      }),
    );
    assert.deepEqual(unblocked.parsed.findings, []);
  });

  test("fails, naming its SKILL.md, on a core that doesn't set user-invocable: false, and passes a skill no other skill calls without it", async () => {
    const caller = skill(
      "wiki-query",
      "Answer it.",
      "Call the `guard` skill, then call the `filing` skill.\n",
    );
    const { exitCode, parsed } = await check(
      await makeRepo({
        ".claude/skills/wiki-query/SKILL.md": caller,
        ".claude/skills/wiki-capture/SKILL.md": skill(
          "wiki-capture",
          "Capture a source.",
          "Call the `guard` skill first.\n",
        ),
        ".claude/skills/guard/SKILL.md": skill("guard", "Guard the wiki."),
        ".claude/skills/filing/SKILL.md": skill(
          "filing",
          "File a page.\nuser-invocable: true",
        ),
      }),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(
      parsed.findings,
      [
        ["filing", "wiki-query"],
        ["guard", "wiki-capture, wiki-query"],
      ].map(([name, callers]) => ({
        path: `.claude/skills/${name}/SKILL.md`,
        message: `is a core skill, called by ${callers}, but doesn't set user-invocable: false, so it shows in the operator's menu`,
      })),
    );
    const hidden = await check(
      await makeRepo({
        ".claude/skills/wiki-query/SKILL.md": caller,
        ".claude/skills/guard/SKILL.md": skill(
          "guard",
          "Guard the wiki.\nuser-invocable: false",
        ),
        ".claude/skills/filing/SKILL.md": skill(
          "filing",
          "File a page.\nuser-invocable: false",
        ),
      }),
    );
    assert.deepEqual(hidden.parsed.findings, []);
  });

  test("fails, naming the case, on a routing case that grades a call to a core it doesn't declare, or whose Skill grader's input_match can't be read", async () => {
    const grader = (pattern: string) => toolUsed("Skill", pattern);
    const calls = skill(
      "wiki-query",
      "Answer it.",
      "Call the `guard` skill, then call the `wiki-capture` skill.\n",
    );
    const undeclared = "evals/cases/wiki-query/calls-capture";
    const { exitCode, parsed } = await check(
      await makeRepo({
        ".claude/skills/wiki-query/SKILL.md": calls,
        ".claude/skills/wiki-capture/SKILL.md": skill(
          "wiki-capture",
          "Capture a source.\nuser-invocable: false",
        ),
        [`${routing}/case.yaml`]:
          'schema_version: "1.1"\ntags: [routing]\ncores: [wiki-capture]\n',
        [`${routing}/graders/calls-the-guard.md`]: grader(guardPattern),
        [`${routing}/graders/calls-capture.md`]: grader(
          '"skill"\\s*:\\s*"(?:[\\w-]+:)?wiki-capture"',
        ),
        [`${undeclared}/case.yaml`]: 'schema_version: "1.1"\ntags: [routing]\n',
        [`${undeclared}/graders/namespaced.md`]: grader(
          '"skill": "scorpion-evals:wiki-capture"',
        ),
        [`${undeclared}/graders/any-skill.md`]:
          "---\ntype: tool_used\ntool: Skill\n---\n",
        [`${undeclared}/graders/not-a-core.md`]: grader("wiki-query"),
        [`${undeclared}/graders/unreadable.md`]: grader("(guard"),
        [`${guards}/graders/calls-the-guard.md`]: grader("guard"),
        "evals/ledger.json": ledger(
          Object.fromEntries(
            [...allCases, undeclared].map((path) => [path, null]),
          ),
        ),
      }),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      {
        path: `${undeclared}/graders/unreadable.md`,
        message:
          "has an input_match that can't be read as a regular expression, so the core it grades can't be checked: Invalid regular expression: /(guard/: Unterminated group",
      },
      {
        path: undeclared,
        message:
          "is a routing case grading a call to the core wiki-capture, but doesn't declare it in cores:",
      },
      {
        path: routing,
        message:
          "is a routing case grading a call to the core guard, but doesn't declare it in cores:",
      },
    ]);
  });

  test("fails, naming the case, on a routing case with no tool_used grader on Skill grading a call to a core it declares", async () => {
    const otherTool = "evals/cases/wiki-query/calls-the-guard-by-bash";
    const otherCore = "evals/cases/wiki-query/calls-another-skill";
    const { exitCode, parsed } = await check(
      await makeRepo({
        [`${routing}/case.yaml`]:
          'schema_version: "1.1"\ntags: [routing]\ncores: [guard, wiki-capture]\n',
        [`${otherTool}/case.yaml`]:
          'schema_version: "1.1"\ntags: [routing]\ncores: [guard]\n',
        [`${otherTool}/graders/calls-the-guard.md`]: toolUsed(
          "Bash",
          guardPattern,
        ),
        [`${otherCore}/case.yaml`]:
          'schema_version: "1.1"\ntags: [routing]\ncores: [guard]\n',
        [`${otherCore}/graders/calls-capture.md`]: toolUsed(
          "Skill",
          '"skill"\\s*:\\s*"(?:[\\w-]+:)?wiki-capture"',
        ),
        [`${otherCore}/graders/any-skill.md`]:
          "---\ntype: tool_used\ntool: Skill\n---\n",
        "evals/ledger.json": ledger(
          Object.fromEntries(
            [...allCases, otherTool, otherCore].map((path) => [path, null]),
          ),
        ),
      }),
    );
    assert.equal(exitCode, 1);
    const ungraded = (core: string) =>
      `is a routing case declaring the core ${core}, but no tool_used grader on Skill grades a call to it`;
    assert.deepEqual(parsed.findings, [
      { path: otherCore, message: ungraded("guard") },
      { path: routing, message: ungraded("wiki-capture") },
      { path: otherTool, message: ungraded("guard") },
    ]);
  });

  test("fails, naming the file, on inputs or cores that aren't a list of strings, or declared in a prompt.md's front matter", async () => {
    for (const [path, text, message] of [
      [
        `${capture}/case.yaml`,
        "inputs: docs\n",
        "inputs: isn't a list of repo paths",
      ],
      [
        `${capture}/case.yaml`,
        "inputs: [1]\n",
        "inputs: isn't a list of repo paths",
      ],
      [
        `${capture}/case.yaml`,
        "cores: [{a: 1}]\n",
        "cores: isn't a list of skill names",
      ],
      [
        `${answer}/prompt.md`,
        "---\ninputs: [docs]\n---\nWhat?\n",
        "declares inputs: in its front matter, but a case declares them in its case.yaml",
      ],
      [
        `${answer}/prompt.md`,
        "---\ncores: [guard]\n---\nWhat?\n",
        "declares cores: in its front matter, but a case declares them in its case.yaml",
      ],
    ] as const) {
      const { exitCode, parsed } = await check(
        await makeRepo({ [path]: text }),
      );
      assert.equal(exitCode, 1, text);
      assert.deepEqual(parsed.findings, [{ path, message }], text);
    }
  });

  test("fails, naming the entry, on a verdict that disagrees with its passing runs and runs, or more passing runs than runs", async () => {
    const root = await makeRecordedRepo();
    const recorded = await ledgerCases(root);
    const at = (evalCase: string, change: Record<string, unknown>) => ({
      ...(recorded[evalCase] as Record<string, unknown>),
      ...change,
    });
    await write(root, {
      "evals/ledger.json": ledger({
        ...recorded,
        [canary]: at(canary, { runs: 1, passes: 1 }),
        [capture]: at(capture, { passes: 2 }),
        [answer]: at(answer, { passes: 0, verdict: "fail" }),
        [trigger]: at(trigger, { runs: 5, passes: 4 }),
        [routing]: at(routing, { runs: 5, passes: 3, verdict: "pass" }),
        [guards]: at(guards, { passes: 4 }),
      }),
    });
    const { exitCode, parsed } = await check(root);
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      {
        path: guards,
        message:
          "has 4 passing runs in evals/ledger.json, more than its 3 runs",
      },
      {
        path: capture,
        message:
          "has a verdict of pass in evals/ledger.json, but 2 passing runs of 3 is fail",
      },
      {
        path: routing,
        message:
          "has a verdict of pass in evals/ledger.json, but 3 passing runs of 5 is fail",
      },
    ]);
  });

  test("fails, naming the entry, on a pass-k entry with no agreement, another entry with one, and a pass-k verdict that disagrees with its agreement, whatever its passing runs", async () => {
    const other = `${passK}-too`;
    const root = await makeRepo({
      ...passKFiles,
      [`${other}/case.yaml`]: passKFiles[`${passK}/case.yaml`] ?? "",
    });
    const hashes = new Map((await stale(root)).map((c) => [c.case, c.hash]));
    const at = (evalCase: string, change: Record<string, unknown>) => ({
      ...entry(hashes.get(evalCase) ?? ""),
      ...change,
    });
    await write(root, {
      "evals/ledger.json": ledger({
        ...Object.fromEntries(
          [...hashes.keys()].map((evalCase) => [evalCase, at(evalCase, {})]),
        ),
        [passK]: at(passK, { runs: 5, passes: 1, agreement: 0.85 }),
        [other]: at(other, { runs: 5, passes: 5, verdict: "fail" }),
        [capture]: at(capture, { agreement: 1 }),
      }),
    });
    const { exitCode, parsed } = await check(root);
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      {
        path: passK,
        message:
          "has a verdict of pass in evals/ledger.json, but a story agreement of 0.85 is fail, since a pass-k case passes at 0.9 or more",
      },
      {
        path: other,
        message:
          "is a pass-k case, but its entry in evals/ledger.json has no agreement",
      },
      {
        path: capture,
        message:
          "has an agreement in evals/ledger.json, but only a pass-k case has one",
      },
    ]);
  });

  test("passes a pass-k entry whose verdict follows its agreement, at the 0.9 mark and above, whatever its passing runs", async () => {
    for (const [agreement, verdict] of [
      [0.9, "pass"],
      [1, "pass"],
      [0.89, "fail"],
    ] as const) {
      const root = await makeRepo(passKFiles);
      const hashes = await stale(root);
      await write(root, {
        "evals/ledger.json": ledger(
          Object.fromEntries(
            hashes.map((c) => [
              c.case,
              c.case === passK
                ? { ...entry(c.hash), runs: 5, passes: 0, verdict, agreement }
                : entry(c.hash),
            ]),
          ),
        ),
      });
      const { exitCode, parsed } = await check(root);
      assert.deepEqual(parsed.findings, [], String(agreement));
      assert.equal(exitCode, 0);
    }
  });

  test("fails, naming the case, on a pass-k entry whose runs isn't 5, and a pass-k case declaring other than one landed spec", async () => {
    const none = `${passK}-of-nothing`;
    const two = `${passK}-of-two`;
    const root = await makeRepo({
      ...passKFiles,
      "docs/specs/b-spec.md": "# B spec\n",
      [`${none}/case.yaml`]: 'schema_version: "1.1"\ntags: [pass-k]\n',
      [`${two}/case.yaml`]:
        'schema_version: "1.1"\ntags: [pass-k]\ninputs: [docs/specs/a-spec.md, docs/specs/b-spec.md]\n',
      "evals/fixtures/docs/specs/c-spec.md": "# C spec\n",
      "docs/specs/a-spec.md.txt": "A spec\n",
      [`${passK}/case.yaml`]:
        'schema_version: "1.1"\ntags: [pass-k]\ninputs: [docs/specs/a-spec.md, evals/fixtures/docs/specs/c-spec.md, docs/specs/a-spec.md.txt, README.md]\n',
    });
    const hashes = await stale(root);
    await write(root, {
      "evals/ledger.json": ledger(
        Object.fromEntries(
          hashes.map((c) => [
            c.case,
            c.case === passK
              ? { ...entry(c.hash), agreement: 1 }
              : c.case.startsWith(passK)
                ? null
                : entry(c.hash),
          ]),
        ),
      ),
    });
    const { exitCode, parsed } = await check(root);
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      {
        path: none,
        message:
          "is a pass-k case declaring 0 landed specs in inputs:, but a pass-k case classes exactly one, docs/specs/<slug>.md",
      },
      {
        path: two,
        message:
          "is a pass-k case declaring 2 landed specs in inputs:, but a pass-k case classes exactly one, docs/specs/<slug>.md",
      },
      {
        path: passK,
        message: "has 3 runs in evals/ledger.json, but a pass-k case makes 5",
      },
    ]);
  });

  test("fails, naming the entry, on a case but the canary whose runs is neither 3 nor 5", async () => {
    const root = await makeRecordedRepo();
    const recorded = await ledgerCases(root);
    const ran = (evalCase: string, runs: number, passes: number) => ({
      ...(recorded[evalCase] as Record<string, unknown>),
      runs,
      passes,
      verdict: passes * 5 >= runs * 4 ? "pass" : "fail",
    });
    await write(root, {
      "evals/ledger.json": ledger({
        ...recorded,
        [canary]: ran(canary, 1, 1),
        [capture]: ran(capture, 1, 1),
        [answer]: ran(answer, 4, 4),
        [trigger]: ran(trigger, 5, 4),
        [routing]: ran(routing, 2, 0),
        [guards]: ran(guards, 6, 6),
      }),
    });
    const { exitCode, parsed } = await check(root);
    assert.equal(exitCode, 1);
    assert.deepEqual(parsed.findings, [
      {
        path: guards,
        message:
          "has 6 runs in evals/ledger.json, but a verdict comes only from 3 or 5 runs",
      },
      {
        path: capture,
        message:
          "has 1 runs in evals/ledger.json, but a verdict comes only from 3 or 5 runs",
      },
      {
        path: answer,
        message:
          "has 4 runs in evals/ledger.json, but a verdict comes only from 3 or 5 runs",
      },
      {
        path: routing,
        message:
          "has 2 runs in evals/ledger.json, but a verdict comes only from 3 or 5 runs",
      },
    ]);
  });

  test("fails, naming the entry, when an entry has no passing runs or no verdict", async () => {
    const { passes: _passes, ...noPasses } = entry("a".repeat(64));
    const { verdict: _verdict, ...noVerdict } = entry("b".repeat(64));
    const { exitCode, parsed } = await check(
      await makeRepo({
        "evals/ledger.json": ledger({
          [canary]: noPasses,
          [capture]: noVerdict,
          [answer]: { ...entry("c".repeat(64)), verdict: "flaky" },
        }),
      }),
    );
    assert.equal(exitCode, 1);
    assert.equal(parsed.findings.length, 1);
    assert.equal(parsed.findings[0]?.path, "evals/ledger.json");
    const message = parsed.findings[0]?.message ?? "";
    assert.match(message, /cases\.evals\/cases\/canary\/bash-works\.passes: /);
    assert.match(
      message,
      /cases\.evals\/cases\/wiki-capture\/report\.verdict: /,
    );
    assert.match(message, /cases\.evals\/cases\/wiki-query\/answer\.verdict: /);
  });

  test("fails, naming the ledger, when it is missing or breaks its schema", async () => {
    for (const [text, message] of [
      [null, /^is missing$/],
      ["not json", /^isn't JSON: \S/],
      [
        ledger({ [canary]: { ...entry("abc"), score: 2 } }),
        /^breaks its schema: cases\.evals\/cases\/canary\/bash-works\.hash: Must be a SHA-256 hex digest; cases\.evals\/cases\/canary\/bash-works\.score: \S/,
      ],
    ] as const) {
      const { exitCode, parsed } = await check(
        await makeRepo({ "evals/ledger.json": text }),
      );
      assert.equal(exitCode, 1, String(text));
      assert.equal(parsed.findings.length, 1, String(text));
      assert.equal(parsed.findings[0]?.path, "evals/ledger.json");
      assert.match(parsed.findings[0]?.message ?? "", message);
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
    assert.equal(parsed.findings.length, 1);
    assert.equal(parsed.findings[0]?.path, `${capture}/case.yaml`);
    assert.match(parsed.findings[0]?.message ?? "", /^isn't YAML: \S/);
  });

  test("fails, naming the file, on a prompt.md whose front matter isn't YAML, and reads one with none as untagged", async () => {
    const bad = await check(
      await makeRepo({ [`${answer}/prompt.md`]: "---\ntags: [x\n---\nAsk.\n" }),
    );
    assert.equal(bad.exitCode, 1);
    assert.deepEqual(
      bad.parsed.findings.map((f) => f.path),
      [`${answer}/prompt.md`],
    );
    assert.match(
      bad.parsed.findings[0]?.message ?? "",
      /^Front matter is not valid YAML: /,
    );
    const none = await check(
      await makeRepo({ [`${answer}/prompt.md`]: "Ask.\n" }),
    );
    assert.deepEqual(none.parsed.findings, []);
    assert.equal(none.exitCode, 0);
  });

  test("fails, naming the file, on a grader whose front matter isn't YAML or is missing, and reads only .md files as graders", async () => {
    const badYaml = `${capture}/graders/bad-yaml.md`;
    const noFrontMatter = `${capture}/graders/no-front-matter.md`;
    const { exitCode, parsed } = await check(
      await makeRepo({
        [`${capture}/graders/good.md`]:
          "---\ntype: regex\ntarget: last_message\npattern: 'a[\"'']b'\n---\n",
        [badYaml]:
          "---\ntype: regex\ntarget: last_message\npattern: 'a[\"']b'\n---\n",
        [noFrontMatter]: "Pass if it asks.\n",
        [`${capture}/graders/notes.txt`]: "Not a grader.\n",
      }),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(
      parsed.findings.map((f) => f.path),
      [badYaml, noFrontMatter],
    );
    assert.match(
      parsed.findings[0]?.message ?? "",
      /^Front matter is not valid YAML: \S/,
    );
    assert.equal(
      parsed.findings[1]?.message,
      "No front matter block at the top of the file",
    );
  });

  const cutShort =
    "holds `---` inside its front matter, but claude plugin eval ends front matter at the first `---` and drops or refuses the rest: take it out, or in a regex write it as -{3}";
  const closedWithDots =
    "closes its front matter with `...`, but claude plugin eval ends front matter only at a `---`: close it with `---`";
  const misreadFrontMatter: Record<string, [text: string, message: string]> = {
    "a-quoted-value": ["---\npattern: 'a---b'\n---\n", cutShort],
    "a-comment": ["---\ntype: regex # --- why\ntags: []\n---\n", cutShort],
    "a-block-value": ["---\npattern: |-\n  ---\n---\n", cutShort],
    "a-line-start": ["---\ntype: regex\n---x\ntags: []\n---\n", cutShort],
    "crlf-lines": ["---\r\npattern: 'a---b'\r\n---\r\n", cutShort],
    "dots-close": ["---\ntype: regex\n...\nBody.\n", closedWithDots],
    "dots-close-at-the-end": ["---\ntype: regex\n...", closedWithDots],
    "dots-close-after-a-bom": [
      "\uFEFF---\ntype: regex\n...\nBody.\n",
      closedWithDots,
    ],
    "dots-close-with-a-later-rule": [
      "---\ntype: regex\n... \nBody.\n\n---\n",
      closedWithDots,
    ],
  };

  test("fails, naming the grader, on front matter that holds --- before its closing line or closes with ..., which claude plugin eval cuts short or refuses", async () => {
    const graders = `${capture}/graders`;
    const { exitCode, parsed } = await check(
      await makeRepo(
        Object.fromEntries(
          Object.entries(misreadFrontMatter).map(([name, [text]]) => [
            `${graders}/${name}.md`,
            text,
          ]),
        ),
      ),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(
      Object.fromEntries(parsed.findings.map((f) => [f.path, f.message])),
      Object.fromEntries(
        Object.entries(misreadFrontMatter).map(([name, [, message]]) => [
          `${graders}/${name}.md`,
          message,
        ]),
      ),
    );
  });

  test("fails, naming the file, on a prompt.md whose front matter holds --- before its closing line or closes with ...", async () => {
    for (const [name, [text, message]] of Object.entries(misreadFrontMatter)) {
      const { exitCode, parsed } = await check(
        await makeRepo({ [`${answer}/prompt.md`]: text }),
      );
      assert.equal(exitCode, 1, name);
      assert.deepEqual(
        parsed.findings,
        [{ path: `${answer}/prompt.md`, message }],
        name,
      );
    }
  });

  test("passes front matter that writes --- as -{3}, or has --- only in the body, or CRLF line endings, in a grader and a prompt.md", async () => {
    const fine = [
      "---\ntype: regex\npattern: 'a-{3}b'\n---\n",
      "---\ntype: llm\n---\nOne --- two.\n\n---\n\n...\n",
      "---\r\ntype: llm\r\n---\r\nAsk.\r\n",
    ];
    for (const text of fine) {
      const { exitCode, parsed } = await check(
        await makeRepo({
          [`${capture}/graders/fine.md`]: text,
          [`${answer}/prompt.md`]: text,
        }),
      );
      assert.deepEqual(parsed.findings, [], text);
      assert.equal(exitCode, 0, text);
    }
    const { parsed } = await check(
      await makeRepo({
        [`${answer}/prompt.md`]: "Ask.\n\n---\nOne --- two.\n---\n",
      }),
    );
    assert.deepEqual(parsed.findings, []);
  });

  test("fails, naming the grader, on a regex grader on target: files whose fixed pattern matches a path the scaffold lays, which that target never lists", async () => {
    const onFiles = (pattern: string, match = "contains") =>
      `---\ntype: regex\ntarget: files\nflags: m\npattern: '${pattern}'\nmatch: ${match}\n---\n`;
    const graders = `${capture}/graders`;
    const { exitCode, parsed } = await check(
      await makeRepo({
        [`${capture}/workspace/notes/kept.md`]: "# Kept\n",
        [`${graders}/fixture-page.md`]: onFiles("docs/research/index\\.md$"),
        [`${graders}/declared-file.md`]: onFiles(
          "^docs/research/dashboard\\.base$",
          "not_contains",
        ),
        [`${graders}/overlay-file.md`]: onFiles("^notes/kept\\.md$", "count:0"),
        [`${graders}/a-cli.md`]: onFiles("^scripts/wiki\\.ts$"),
        [`${graders}/new-file.md`]: onFiles("docs/research/new\\.md$"),
        [`${graders}/new-page.md`]: onFiles(
          "docs/research/(?:areas|resources)/[^/\\n]+\\.md$",
        ),
        [`${graders}/any-index.md`]: onFiles("index\\.md$|new\\.md$"),
        [`${graders}/unreadable.md`]: onFiles("(index\\.md"),
        [`${graders}/not-a-regex.md`]: onFiles(
          "docs/research/index\\.md$",
        ).replace("type: regex", "type: llm"),
        [`${graders}/no-pattern.md`]:
          "---\ntype: regex\ntarget: files\npattern: [notes/kept]\n---\n",
        [`${graders}/file-contents.md`]:
          "---\ntype: regex\ntarget:\n  source: file\n  path: docs/research/index.md\npattern: 'Index'\n---\n",
        [`${guards}/graders/other-case.md`]: onFiles("notes/kept\\.md$"),
      }),
    );
    assert.equal(exitCode, 1);
    const finding = (grader: string, path: string) => ({
      path: `${graders}/${grader}.md`,
      message: `is a regex grader on target: files whose fixed pattern matches ${path}, a path the scaffold lays, but target: files lists only the paths a run creates, so it never lists ${path}: grade the file's contents with target: {source: file, path: ${path}}`,
    });
    assert.deepEqual(parsed.findings, [
      finding("a-cli", "scripts/wiki.ts"),
      finding("declared-file", "docs/research/dashboard.base"),
      finding("fixture-page", "docs/research/index.md"),
      finding("overlay-file", "notes/kept.md"),
    ]);
  });

  test("reads no settings file as no hooks, and fails on one it can't read", async () => {
    const none = await check(
      await makeRepo({
        ".claude/settings.json": null,
        [`${capture}/case.yaml`]: 'schema_version: "1.1"\n',
      }),
    );
    assert.deepEqual(none.parsed.findings, []);
    assert.equal(none.exitCode, 0);
    for (const [text, message] of [
      ["{", /^isn't JSON: \S/],
      ['{"hooks": "x"}', /^has unreadable hooks: \S/],
    ] as const) {
      const { exitCode, parsed } = await check(
        await makeRepo({ ".claude/settings.json": text }),
      );
      assert.equal(exitCode, 1, text);
      assert.deepEqual(
        parsed.findings.map((f) => f.path),
        [".claude/settings.json"],
        text,
      );
      assert.match(parsed.findings[0]?.message ?? "", message, text);
    }
  });

  test("fails, naming each CLI that can't be bundled and why", async () => {
    const result = await check(await makeRepo(brokenClis));
    assert.equal(result.exitCode, 1);
    const [wiki, specs, ...rest] = result.parsed.findings;
    assert.deepEqual(rest, []);
    assert.equal(wiki?.path, "scripts/wiki.ts");
    assert.match(wiki.message, /^can't be bundled: .*src\/gone\.ts/s);
    assert.equal(specs?.path, "scripts/specs.ts");
    assert.match(specs.message, /^can't be bundled: .*test-reporter\.ts/s);
  });

  test("fails, naming git's failure, when git can't list the files", async () => {
    const result = await runEvals({
      args: ["check"],
      repoRoot: await makeRepo(),
      childEnv: { PATH: "/nonexistent" },
    });
    assert.equal(result.exitCode, 1);
    assert.match(
      JSON.parse(result.stdout).findings[0].message,
      /^git ls-files -z --cached --others/,
    );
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

describe("the committed eval cases", () => {
  test("each case that mounts wiki-capture whole declares the source schema it points to, answers-from-the-code declares the wiki CLI's source, and none declares the test reporter", async () => {
    const capturing = ".claude/skills/wiki-capture";
    const schema = "src/schemas/wiki-source.ts";
    const skillFile = join(repoRoot, capturing, "SKILL.md");
    assert.ok((await readFile(skillFile, "utf8")).includes(schema));
    const cases = await readCases(repoRoot);
    const mounting = cases.filter(
      ({ skill, inputs, cores }) =>
        skill === "wiki-capture" ||
        inputs.includes(capturing) ||
        cores.includes("wiki-capture"),
    );
    assert.ok(mounting.length > 0);
    for (const { folder, inputs } of mounting)
      assert.ok(inputs.includes(schema), folder);
    const fromTheCode = cases.find(
      ({ folder }) => folder === "evals/cases/wiki-query/answers-from-the-code",
    );
    assert.ok(fromTheCode?.inputs.includes("src/wiki"));
    for (const { folder, inputs } of cases)
      assert.ok(!inputs.includes("src/specs/test-reporter.ts"), folder);
  });

  const trackedCaseFiles = () =>
    git(repoRoot, "ls-files", "-z", "evals/cases").split("\0").filter(Boolean);

  test("every case workspace's wiki pages carry objective, never goal", async () => {
    const pages = trackedCaseFiles().filter((file) =>
      /^evals\/cases\/[^/]+\/[^/]+\/workspace\/docs\/research\/.+\.md$/.test(
        file,
      ),
    );
    assert.ok(pages.some((page) => page.includes("/projects/")));
    for (const page of pages) {
      const text = await readFile(join(repoRoot, page), "utf8");
      assert.doesNotMatch(text, /^goal:/m, page);
      if (!page.includes("/projects/")) continue;
      const front = readFrontMatter(text);
      assert.ok(front.ok && isMapping(front.data), page);
      assert.ok("objective" in front.data, `${page} has no objective`);
    }
  });

  test("no grader, prompt, description or transcript speaks of a goal, sparing the PARA quote", async () => {
    const files = trackedCaseFiles().filter(
      (file) => !file.includes("/workspace/"),
    );
    assert.ok(files.some((file) => file.endsWith("/history.jsonl")));
    for (const file of files) {
      const text = await readFile(join(repoRoot, file), "utf8");
      assert.doesNotMatch(
        text.replaceAll("linked to a goal", ""),
        /\bgoals?\b/i,
        file,
      );
    }
  });
});

async function scaffold(root: string, evalCase: string): Promise<string> {
  const workspace = await makeTempFolder("eval-workspace");
  const result = await runEvals({
    args: ["scaffold", evalCase, workspace],
    repoRoot: root,
    childEnv: env,
  });
  assert.deepEqual(result, { exitCode: 0, stdout: "", stderr: "" });
  return workspace;
}

describe("evals scaffold", () => {
  test("lays exactly a case's set: a generated package.json, a bundle of each CLI it uses at its source's path, the test reporter beside specs, its declared inputs, the fixture wiki as docs/research, and no packages", async () => {
    const both = "evals/cases/tool/names-both";
    const root = await makeRepo(cliCaseFiles);
    const repo = await readTree(root);
    const laid = async (evalCase: string) => {
      const {
        "package.json": packageText,
        "node_modules/.scorpion-workspace": mark,
        ...rest
      } = await readTree(await scaffold(root, evalCase));
      assert.equal(mark, "");
      return { packageJson: JSON.parse(packageText ?? ""), rest };
    };
    assert.deepEqual(await laid(answer), {
      packageJson: { type: "module", scripts: {} },
      rest: {},
    });
    await write(root, {
      [`${trigger}/case.yaml`]: "inputs: [evals/fixtures/wiki/index.md]\n",
    });
    assert.deepEqual((await laid(trigger)).rest, {
      "docs/research/index.md": repo["evals/fixtures/wiki/index.md"],
    });
    const { "scripts/wiki.ts": wiki, ...declared } = (await laid(capture)).rest;
    assert.deepEqual(declared, {
      "docs/research/dashboard.base": repo["docs/research/dashboard.base"],
      "docs/research/index.md": repo["evals/fixtures/wiki/index.md"],
    });
    const { packageJson, rest } = await laid(both);
    assert.deepEqual(packageJson, {
      type: "module",
      scripts: {
        wiki: "node scripts/wiki.ts",
        specs: "node scripts/specs.ts",
      },
    });
    assert.deepEqual(Object.keys(rest).sort(), [
      "scripts/specs.ts",
      "scripts/test-reporter.ts",
      "scripts/wiki.ts",
    ]);
    assert.equal(wiki, rest["scripts/wiki.ts"]);
    for (const bundle of Object.values(rest))
      assert.doesNotMatch(bundle, /src\/|from ?"yaml"/);
  });

  test("gives a case each CLI whose npm command its prompt or a skill it mounts whole names, and the wiki CLI for the wiki's hooks, never one only a stub, a description or another script names", async () => {
    const root = await makeRepo(cliCaseFiles);
    for (const [evalCase, clis] of Object.entries(clisByCase)) {
      const laid = await readTree(await scaffold(root, evalCase));
      assert.deepEqual(
        Object.keys(JSON.parse(laid["package.json"] ?? "").scripts),
        clis,
        evalCase,
      );
      assert.deepEqual(
        Object.keys(laid)
          .filter((path) => path.startsWith("scripts/"))
          .sort(),
        [
          ...(clis.includes("specs")
            ? ["scripts/specs.ts", "scripts/test-reporter.ts"]
            : []),
          ...(clis.includes("wiki") ? ["scripts/wiki.ts"] : []),
        ],
        evalCase,
      );
    }
  });

  test("for a plain, routing, trigger, hooks and fake gh case, a change to a file laid whole in its workspace or plugin makes it stale, and a change to any other doesn't", async () => {
    const fakeGh = "evals/cases/guard/calls-gh";
    const folders = [...allCases, fakeGh];
    const root = await withFakeClaude(
      await makeRepo({
        ...casesWithoutCoverageTags,
        [`${fakeGh}/case.yaml`]:
          'schema_version: "1.1"\ninputs: [evals/fixtures/gh]\n',
        [`${fakeGh}/workspace/bin/gh.json`]: "{}\n",
        "evals/fixtures/gh/gh": "#!/usr/bin/env bash\n",
        ".claude/skills/wiki-capture/references/rules.md": "# Rules\n",
        ".claude/skills/guard/references/rules.md": "# Rules\n",
        "evals/ledger.json": ledger(
          Object.fromEntries(folders.map((path) => [path, null])),
        ),
      }),
      Object.fromEntries(folders.map((path) => [path, {}])),
    );
    const laidFrom = new Map<string, Set<string>>();
    for (const evalCase of [answer, routing, trigger, capture, fakeGh]) {
      const workspace = await readTree(await scaffold(root, evalCase));
      const plugin = await pluginOf(root, evalCase);
      const lays = (file: string, text: string) =>
        workspace[
          file
            .replace(`${evalCase}/workspace/`, "")
            .replace(/^evals\/fixtures\/wiki\//, "docs/research/")
            .replace(/^evals\/fixtures\/gh\//, "bin/")
        ] === text ||
        plugin[
          file
            .replace(/^\.claude\/skills\//, "skills/")
            .replace(/^evals\/cases\//, "evals/")
        ] === text;
      laidFrom.set(
        evalCase,
        new Set(
          Object.entries(await readTree(root))
            .filter(([file, text]) => lays(file, text))
            .map(([file]) => file),
        ),
      );
    }
    assert.ok(laidFrom.get(trigger)?.has(".claude/skills/wiki-query/SKILL.md"));
    assert.ok(!laidFrom.get(trigger)?.has(".claude/skills/guard/SKILL.md"));
    assert.ok(laidFrom.get(capture)?.has(".claude/skills/guard/SKILL.md"));
    assert.ok(laidFrom.get(fakeGh)?.has("evals/fixtures/gh/gh"));
    const before = new Map((await stale(root)).map((c) => [c.case, c.hash]));
    const files = Object.keys(await readTree(root)).filter(
      (file) =>
        !/^(\.git|node_modules|evals\/plugin|claude-)/.test(file) &&
        file !== "evals/ledger.json",
    );
    assert.ok(files.includes("docs/architecture/AGENTS.md"));
    for (const file of files) {
      const path = join(root, file);
      const text = await readFile(path, "utf8");
      await writeFile(path, `${text}\n`);
      const after = await stale(root);
      await writeFile(path, text);
      for (const [evalCase, laid] of laidFrom)
        assert.equal(
          after.find((c) => c.case === evalCase)?.hash !== before.get(evalCase),
          laid.has(file),
          `${file} for ${evalCase}`,
        );
    }
  });

  test("lays a case's overlay files over the base", async () => {
    const root = await makeRepo({
      [`${capture}/workspace/docs/research/index.md`]: "# Overlaid\n",
      [`${capture}/workspace/docs/research/raw/2026-12-11-new.md`]: "# New\n",
      [`${capture}/workspace/notes.txt`]: "at the root\n",
      [`${answer}/workspace/docs/research/log.md`]: "# Another case's\n",
    });
    assert.equal(
      (await readTree(await scaffold(root, answer)))["docs/research/log.md"],
      "# Another case's\n",
    );
    const laid = await readTree(await scaffold(root, capture));
    assert.equal(laid["docs/research/index.md"], "# Overlaid\n");
    assert.equal(laid["docs/research/raw/2026-12-11-new.md"], "# New\n");
    assert.equal(laid["notes.txt"], "at the root\n");
    assert.equal(laid["docs/research/log.md"], undefined);
    assert.equal(laid["docs/research/dashboard.base"], "name: Research wiki\n");
    assert.equal(
      Object.keys(laid).some((file) => file.includes("case.yaml")),
      false,
    );
  });

  const landedSpec = "docs/specs/link-checker-reports-broken-and-suspect-links";

  async function scaffoldHere(evalCase: string): Promise<string> {
    const workspace = await makeTempFolder("eval-workspace");
    const scaffolded = spawnSync(
      "bash",
      [join(repoRoot, evalCase, "scaffold.sh")],
      {
        cwd: workspace,
        env: cleanEnv({ HOME: await makeTempFolder("eval-home") }),
        encoding: "utf8",
      },
    );
    assert.equal(scaffolded.status, 0, scaffolded.stderr);
    assert.deepEqual(await readdir(join(workspace, "node_modules")), [
      ".scorpion-workspace",
    ]);
    return workspace;
  }

  function npmRun(workspace: string, ...args: string[]) {
    return spawnSync("npm", ["run", "--silent", ...args], {
      cwd: workspace,
      env: cleanEnv(),
      encoding: "utf8",
    });
  }

  test("gives a wiki on which npm run wiki -- lint passes with no packages installed, in this repo", async () => {
    const workspace = await scaffoldHere(canary);
    const lint = npmRun(workspace, "wiki", "--", "lint");
    assert.equal(lint.status, 0, `${lint.stdout}${lint.stderr}`);
    assert.deepEqual(JSON.parse(lint.stdout), { findings: [] });
    const laid = await readTree(join(workspace, "docs/research"));
    assert.ok(Object.keys(laid).some((file) => file.startsWith("raw/")));
    for (const folder of ["projects", "areas", "resources", "archives"])
      assert.ok(
        Object.keys(laid).some((file) => file.startsWith(`${folder}/`)),
        folder,
      );
  });

  test("lays the wiki bundle a fresh build of the plugin ships, byte for byte, in this repo", async () => {
    const workspace = await scaffoldHere(canary);
    const { files } = await buildPlugin();
    assert.equal(
      await readFile(join(workspace, "scripts/wiki.ts"), "utf8"),
      files.get("plugin/dist/wiki.mjs"),
    );
  });

  test("gives a workspace on which npm run specs -- check passes, and specs pinned runs the workspace's own tests, with no packages installed, in this repo", async () => {
    const workspace = await scaffoldHere(
      "evals/cases/review-ledger/opens-an-unpinned-row-as-an-issue",
    );
    const check = npmRun(workspace, "specs", "--", "check");
    assert.equal(check.status, 0, `${check.stdout}${check.stderr}`);
    assert.deepEqual(JSON.parse(check.stdout), { findings: [] });
    const pinned = npmRun(
      workspace,
      ...["specs", "--", "pinned", `${landedSpec}.ledger.json`],
    );
    assert.equal(pinned.status, 1, pinned.stderr);
    assert.deepEqual(
      JSON.parse(pinned.stdout).findings.map(
        ({ rule, property }: { rule: string; property: string }) => [
          rule,
          property,
        ],
      ),
      [
        ["mutation-uncaught", "rows.1.mutation.0"],
        ["test-catches-nothing", "rows.1.tests.0"],
      ],
      "only the test the case weakens catches nothing; the others ran",
    );
  });

  test("gives a workspace where a script that isn't laid fails with npm's Missing script error", async () => {
    const workspace = await scaffold(await makeRepo(), answer);
    const result = spawnSync("npm", ["run", "--loglevel=error", "evals"], {
      cwd: workspace,
      env: cleanEnv(),
      encoding: "utf8",
    });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /Missing script: "evals"/);
  });

  test("exits 2 and says why on a missing or unreadable case, or a workspace that isn't an empty folder", async () => {
    const root = await makeRepo({ [`${trigger}/case.yaml`]: "inputs: x\n" });
    const full = await makeTempFolder("eval-workspace");
    await writeFile(join(full, "here.txt"), "already\n");
    const empty = await makeTempFolder("eval-workspace");
    for (const [args, reason] of [
      [
        ["scaffold", "evals/cases/wiki-capture/typo", empty],
        /^evals\/cases\/wiki-capture\/typo: is no eval case/,
      ],
      [
        ["scaffold", trigger, empty],
        /^evals\/cases\/wiki-query\/starts-on-a-question\/case\.yaml: inputs: isn't a list/,
      ],
      [["scaffold", capture, full], /: isn't an empty folder$/m],
      [["scaffold", capture, "."], /^\.: isn't an empty folder$/m],
      [
        ["scaffold", capture, join(empty, "missing")],
        /: isn't an empty folder$/m,
      ],
      [
        ["scaffold", capture, join(full, "here.txt")],
        /: isn't an empty folder$/m,
      ],
    ] as const) {
      const result = await runEvals({
        args: [...args],
        repoRoot: root,
        childEnv: env,
      });
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "");
      assert.match(result.stderr, reason);
    }
    assert.deepEqual(await readTree(empty), {});
  });

  test("exits 2 and says why when git can't list the files", async () => {
    const workspace = await makeTempFolder("eval-workspace");
    const result = await runEvals({
      args: ["scaffold", capture, workspace],
      repoRoot: await makeRepo(),
      childEnv: { PATH: "/nonexistent" },
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^\.: git ls-files -z --cached --others/);
  });

  test("fails with the system's own error on a case file it can't read, rather than refusing the case", async () => {
    const root = await makeRepo({ [`${capture}/case.yaml`]: null });
    await mkdir(join(root, capture, "case.yaml"));
    await assert.rejects(
      runEvals({
        args: ["scaffold", capture, await makeTempFolder("evals-workspace")],
        repoRoot: root,
        childEnv: env,
      }),
      { code: "EISDIR" },
    );
  });

  test("exits 2 and says why when a CLI can't be bundled", async () => {
    const workspace = await makeTempFolder("eval-workspace");
    const result = await runEvals({
      args: ["scaffold", capture, workspace],
      repoRoot: await makeRepo(brokenClis),
      childEnv: env,
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /src\/gone\.ts/);
    assert.deepEqual(await readTree(workspace), {});
  });

  test("with a case outside evals/cases/<skill>/<case>, or no workspace, prints its usage and exits 2", async () => {
    const root = await makeRepo();
    for (const args of [
      ["scaffold"],
      ["scaffold", capture],
      ["scaffold", "evals/cases/wiki-capture", "/tmp/x"],
      ["scaffold", "src", "/tmp/x"],
      ["scaffold", `${capture}/../../../../src`, "/tmp/x"],
      ["scaffold", `${capture}/workspace`, "/tmp/x"],
      ["scaffold", capture, "/tmp/x", "extra"],
    ]) {
      const result = await runEvals({ args, repoRoot: root, childEnv: env });
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /^Usage: evals/m);
    }
  });
});

describe("evals fake-gh", () => {
  test("on a workspace evals scaffold laid the fake gh in, and its case made a git repo, adds a bare origin holding main and puts bin first on PATH through ~/.bashrc", async () => {
    const root = await makeRepo({
      "evals/fixtures/gh/gh": "#!/usr/bin/env bash\n",
      [`${capture}/case.yaml`]:
        'schema_version: "1.1"\ninputs: [evals/fixtures/gh]\n',
    });
    const home = await makeTempFolder("fake-gh-home");
    const workspace = join(home, "it's here");
    await mkdir(workspace);
    const scaffolded = await runEvals({
      args: ["scaffold", capture, workspace],
      repoRoot: root,
      childEnv: env,
    });
    assert.deepEqual(scaffolded, { exitCode: 0, stdout: "", stderr: "" });
    const laid = await readTree(workspace);
    assert.equal(laid["bin/gh"], "#!/usr/bin/env bash\n");
    assert.equal(laid["bin/.gitignore"], "*\n");
    const generated = await stat(join(workspace, "bin/.gitignore"));
    assert.equal(generated.mode & 0o111, 0);
    assert.equal(
      (await readTree(await scaffold(root, answer)))["bin/.gitignore"],
      undefined,
    );
    git(workspace, "init", "--quiet", "--initial-branch=main");
    git(workspace, "add", "-A");
    git(
      workspace,
      "-c",
      "user.name=Eval",
      "-c",
      "user.email=eval@example.invalid",
      "commit",
      "--quiet",
      "-m",
      "Start",
    );
    const result = await runEvals({
      args: ["fake-gh", workspace],
      repoRoot: root,
      childEnv: cleanEnv({ HOME: home }),
    });
    assert.deepEqual(result, { exitCode: 0, stdout: "", stderr: "" });
    const origin = join(workspace, "bin", "origin.git");
    assert.equal(git(workspace, "remote", "get-url", "origin").trim(), origin);
    assert.equal(
      git(origin, "rev-parse", "--is-bare-repository").trim(),
      "true",
    );
    assert.equal(
      git(origin, "rev-parse", "main"),
      git(workspace, "rev-parse", "main"),
    );
    assert.equal(
      git(workspace, "rev-parse", "--abbrev-ref", "main@{upstream}").trim(),
      "origin/main",
    );
    assert.equal(
      await readFile(join(home, ".bashrc"), "utf8"),
      `export PATH='${home}/it'\\''s here/bin':"$PATH"\n`,
    );
    const again = await runEvals({
      args: ["fake-gh", workspace],
      repoRoot: root,
      childEnv: cleanEnv({ HOME: home }),
    });
    assert.equal(again.exitCode, 2);
    assert.match(again.stderr, /: already has an origin remote$/m);
  });

  test("exits 2 and says why, changing nothing, on a workspace with no fake gh, or no main", async () => {
    const home = await makeTempFolder("fake-gh-home");
    const noFake = await makeTempFolder("eval-workspace");
    git(noFake, "init", "--quiet", "--initial-branch=main");
    const noMain = await makeTempFolder("eval-workspace");
    await write(noMain, { "bin/gh": "#!/usr/bin/env bash\n" });
    for (const [workspace, reason] of [
      [
        noFake,
        /: has no bin\/gh: its case doesn't declare evals\/fixtures\/gh/,
      ],
      [noMain, /^git rev-parse --verify --quiet main failed/],
    ] as const) {
      const before = await readTree(workspace);
      const result = await runEvals({
        args: ["fake-gh", workspace],
        repoRoot: await makeRepo(),
        childEnv: cleanEnv({ HOME: home }),
      });
      assert.equal(result.exitCode, 2, workspace);
      assert.equal(result.stdout, "");
      assert.match(result.stderr, reason);
      assert.deepEqual(await readTree(workspace), before);
    }
    assert.deepEqual(await readTree(home), {});
  });

  test("exits 2, changing nothing, on a workspace that already has an origin", async () => {
    const home = await makeTempFolder("fake-gh-home");
    const workspace = await makeTempFolder("eval-workspace");
    await write(workspace, { "bin/gh": "#!/usr/bin/env bash\n" });
    git(workspace, "init", "--quiet", "--initial-branch=main");
    git(workspace, "add", "-A");
    git(
      workspace,
      "-c",
      "user.name=Eval",
      "-c",
      "user.email=eval@example.invalid",
      "commit",
      "--quiet",
      "-m",
      "Start",
    );
    git(workspace, "remote", "add", "origin", "/elsewhere");
    const before = await readTree(workspace);
    const result = await runEvals({
      args: ["fake-gh", workspace],
      repoRoot: await makeRepo(),
      childEnv: cleanEnv({ HOME: home }),
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /: already has an origin remote$/m);
    assert.deepEqual(await readTree(workspace), before);
    assert.deepEqual(await readTree(home), {});
  });

  test("with no workspace, or more than one, prints its usage and exits 2", async () => {
    const root = await makeRepo();
    for (const args of [["fake-gh"], ["fake-gh", "/tmp/x", "extra"]]) {
      const result = await runEvals({ args, repoRoot: root, childEnv: env });
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /^Usage: evals/);
    }
  });
});

const evalPlugin = "evals/plugin";

async function pluginOf(root: string, evalCase: string) {
  const [, , skillName, name] = evalCase.split("/");
  const result = await run(root, [
    "--case",
    `${skillName}/${name}`,
    "--no-record",
  ]);
  assert.equal(result.exitCode, 0, result.stdout + result.stderr);
  const plugin = await readTree(join(root, evalPlugin));
  return Object.fromEntries(
    Object.entries(plugin).filter(
      ([file]) => !file.startsWith("evals/results/"),
    ),
  );
}

function pluginFiles(
  repo: Record<string, string>,
  skills: string[],
  evalCase: string,
): Record<string, string> {
  const kept = Object.entries(repo).filter(
    ([file]) =>
      !file.endsWith(".swp") &&
      (skills.some((skill) => file.startsWith(`.claude/skills/${skill}/`)) ||
        file.startsWith(`${evalCase}/`)),
  );
  return Object.fromEntries(
    kept.map(([file, text]) => [
      file.startsWith(".claude/")
        ? file.slice(".claude/".length)
        : `evals/${file.slice("evals/cases/".length)}`,
      text,
    ]),
  );
}

describe("the eval plugin", () => {
  test("holds a manifest, only the case it runs, its skill and the cores and skills it declares, and the wiki's hooks only when it declares them, as a valid plugin", async () => {
    const root = await makePluginRepo({
      ".claude/skills/wiki-capture/references/rules.md": "# Rules\n",
      ".claude/skills/wiki-capture/SKILL.md.swp": "ignored\n",
      ...casesWithoutCoverageTags,
      [`${trigger}/case.yaml`]:
        'schema_version: "1.1"\ninputs: [.claude/skills/wiki-capture]\n',
    });
    const repo = await readTree(root);
    for (const [evalCase, skills, hooks] of [
      [
        capture,
        ["guard", "wiki-capture"],
        { PostToolUse: [{ hooks: [{ type: "command", command: wikiHook }] }] },
      ],
      [answer, ["wiki-query"], {}],
      [trigger, ["wiki-capture", "wiki-query"], {}],
      [routing, ["wiki-query"], {}],
    ] as const) {
      const {
        ".claude-plugin/plugin.json": manifest,
        "hooks/hooks.json": hooksJson,
        ...rest
      } = await pluginOf(root, evalCase);
      const stubs = evalCase === routing ? ["skills/guard/SKILL.md"] : [];
      assert.deepEqual(
        Object.fromEntries(
          Object.entries(rest).filter(([file]) => !stubs.includes(file)),
        ),
        pluginFiles(repo, [...skills], evalCase),
        evalCase,
      );
      assert.match(JSON.parse(manifest ?? "{}").name, /^[a-z-]+$/);
      assert.deepEqual(JSON.parse(hooksJson ?? "{}"), { hooks }, evalCase);
      const validate = spawnSync(
        join(repoRoot, "node_modules/.bin/claude"),
        ["plugin", "validate", "--strict", join(root, evalPlugin)],
        { encoding: "utf8", env },
      );
      assert.equal(validate.status, 0, `${validate.stdout}${validate.stderr}`);
    }
  });

  test("lays a case without its spec: and story: tags, and otherwise as written", async () => {
    const root = await makePluginRepo({
      [`${capture}/case.yaml`]:
        'schema_version: "1.1" # as the CLI wants\ntags: [spec:a-spec, wiki, story:1b]\n\n# Reads nothing.\ninputs:   []\ndescription: >-\n  Covers story:1b\n  of spec:a-spec.\n',
      [`${capture}/prompt.md`]:
        "---\nmax_turns:   5\ntags:\n  - story:1b\n---\n\ntags: [story:1b]\n",
      [`${capture}/graders/wrote.md`]:
        "---\ntype: file_exists\ntags: [story:1b]\n---\n",
      [`${answer}/prompt.md`]:
        "---\ntags: [spec:a-spec, story:2]\n---\nWhat do we know?\n\n---\n\nSay so.\n",
    });
    const laid = await pluginOf(root, capture);
    assert.equal(
      laid["evals/wiki-capture/report/case.yaml"],
      'schema_version: "1.1" # as the CLI wants\ntags: [wiki]\n\n# Reads nothing.\ninputs:   []\ndescription: >-\n  Covers story:1b\n  of spec:a-spec.\n',
    );
    assert.equal(
      laid["evals/wiki-capture/report/prompt.md"],
      "---\nmax_turns:   5\n---\n\ntags: [story:1b]\n",
    );
    assert.equal(
      laid["evals/wiki-capture/report/graders/wrote.md"],
      "---\ntype: file_exists\ntags: [story:1b]\n---\n",
    );
    assert.equal(
      (await pluginOf(root, answer))["evals/wiki-query/answer/prompt.md"],
      "What do we know?\n\n---\n\nSay so.\n",
    );
  });

  test("lays only the stub of a core a routing case declares, even when it also declares the skill whole", async () => {
    const root = await makePluginRepo({
      ".claude/skills/guard/references/rules.md": "# Rules\n",
      [`${routing}/case.yaml`]:
        'schema_version: "1.1"\ntags: [routing]\ncores: [guard]\ninputs: [.claude/skills/guard]\n',
    });
    const plugin = await pluginOf(root, routing);
    assert.deepEqual(
      Object.keys(plugin).filter((file) => file.startsWith("skills/guard/")),
      ["skills/guard/SKILL.md"],
    );
    assert.equal(
      plugin["skills/guard/SKILL.md"],
      "---\nname: guard\ndescription: Guard the wiki.\nuser-invocable: false\n---\n\nReply `core called` and stop.\n",
    );
  });

  test("holds a trigger case's own skill and its declared cores and skills whole, and every other skill as a stub with its real front matter", async () => {
    const frontMatter =
      "---\nname: pr\ndescription: Open a PR.\ndisable-model-invocation: true\n---\n";
    const root = await makePluginRepo({
      ".claude/skills/guard/references/rules.md": "# Rules\n",
      ".claude/skills/write-adr/SKILL.md": skill("write-adr", "Write an ADR."),
      ".claude/skills/pr/SKILL.md": `${frontMatter}\n# Open a PR\n`,
      ".claude/skills/pr/references/body.md": "# Body\n",
      ".claude/skills/drafts/notes.md": "# Not a skill yet\n",
      ".claude/skills/drafts/old/SKILL.md": skill("old", "Not one either."),
      [`${trigger}/case.yaml`]:
        'schema_version: "1.1"\ntags: [trigger]\ncores: [guard]\ninputs: [.claude/skills/write-adr]\n',
    });
    const repo = await readTree(root);
    const plugin = await pluginOf(root, trigger);
    assert.deepEqual(
      Object.fromEntries(
        Object.entries(plugin).filter(([file]) => file.startsWith("skills/")),
      ),
      {
        ...Object.fromEntries(
          [
            "guard/SKILL.md",
            "guard/references/rules.md",
            "wiki-query/SKILL.md",
            "write-adr/SKILL.md",
          ].map((file) => [`skills/${file}`, repo[`.claude/skills/${file}`]]),
        ),
        "skills/pr/SKILL.md": `${frontMatter}\nReply \`core called\` and stop.\n`,
        "skills/wiki-capture/SKILL.md":
          "---\nname: wiki-capture\ndescription: Capture a source.\n---\n\nReply `core called` and stop.\n",
      },
    );
  });

  test("replaces an earlier case's plugin, keeping the results folder", async () => {
    const root = await makePluginRepo();
    const result = await run(root, [
      "--case",
      "wiki-capture/report",
      "--case",
      "wiki-query/answer",
      "--no-record",
    ]);
    assert.equal(result.exitCode, 0, result.stderr);
    const plugin = await readTree(join(root, evalPlugin));
    assert.deepEqual(
      Object.keys(plugin).filter(
        (file) =>
          !file.startsWith("evals/results/") &&
          /wiki-capture|guard|canary/.test(file),
      ),
      [],
    );
    assert.ok("skills/wiki-query/SKILL.md" in plugin);
    assert.ok(
      Object.keys(plugin).some((file) =>
        file.startsWith("evals/results/traces/wiki-capture/report/"),
      ),
    );
  });

  test("reads settings that aren't JSON as a finding naming them", async () => {
    const { parsed } = await check(
      await makeRepo({ ".claude/settings.json": "{" }),
    );
    assert.deepEqual(parsed.findings, [
      {
        path: ".claude/settings.json",
        message:
          "isn't JSON: Expected property name or '}' in JSON at position 1 (line 1 column 2)",
      },
    ]);
  });

  test("in this repo, holds every skill in .claude/skills for a trigger case, and the wiki's hook guard, hook lint and hook summary for a case that declares them, in git-ignored evals/plugin", async () => {
    const root = await makePluginRepo();
    const listed = git(repoRoot, "ls-files", "-z", ".claude")
      .split("\0")
      .filter(Boolean);
    for (const file of listed)
      await write(root, {
        [file]: await readFile(join(repoRoot, file), "utf8"),
      });
    await write(root, {
      [`${trigger}/case.yaml`]:
        'schema_version: "1.1"\ntags: [trigger]\ninputs: [.claude/settings.json]\n',
    });
    const plugin = await pluginOf(root, trigger);
    const skills = new Set(
      listed
        .filter((file) => file.startsWith(".claude/skills/"))
        .map((file) => file.split("/")[2]),
    );
    assert.ok(skills.has("wiki-capture"));
    for (const skill of skills)
      assert.ok(`skills/${skill}/SKILL.md` in plugin, skill);
    const commands: string[] = Object.values(
      JSON.parse(plugin["hooks/hooks.json"] ?? "{}").hooks as Record<
        string,
        { hooks: { command: string }[] }[]
      >,
    ).flatMap((groups) => groups.flatMap((g) => g.hooks.map((h) => h.command)));
    for (const mode of ["guard", "lint", "summary"])
      assert.ok(
        commands.some((c) => c.includes(`scripts/wiki.ts hook ${mode}`)),
        mode,
      );
    assert.deepEqual(
      commands.filter((c) => !c.includes("scripts/wiki.ts hook ")),
      [],
    );
    const ignored = spawnSync(
      "git",
      ["check-ignore", "--quiet", `${evalPlugin}/.claude-plugin/plugin.json`],
      { cwd: repoRoot, env },
    );
    assert.equal(ignored.status, 0);
  });
});

type Canned = {
  score?: number;
  scores?: number[];
  runs?: number;
  costUsd?: number;
  partial?: boolean;
  error?: string;
  skippedPaidGraders?: boolean;
  withoutError?: string;
  graders?: { name: string; passed: boolean; scored?: boolean }[][];
  withoutGraders?: { name: string; passed: boolean }[];
  second?: Canned;
  whileRunning?: string;
  entries?: unknown[];
  tracePaths?: (string | null)[];
};

function canned(name: string, result: Canned = {}): string {
  const length = result.entries?.length ?? result.runs ?? 3;
  const runs = Array.from({ length }, (_, i) => ({
    ...(result.entries && result.tracePaths?.[i] !== null
      ? {
          tracePath:
            result.tracePaths?.[i] ??
            `@TMPDIR@/claude-eval-k${i + 1}/out/trace.jsonl`,
        }
      : {}),
    score: result.scores?.[i] ?? result.score ?? 1,
    error: i === 0 ? (result.error ?? null) : null,
    ...(i === 0 && result.skippedPaidGraders
      ? { skippedPaidGraders: true }
      : {}),
    ...(result.graders ? { graders: result.graders[i] } : {}),
  }));
  return JSON.stringify({
    schemaVersion: 1,
    ...(result.partial ? { partial: true, partialReason: "cost_ceiling" } : {}),
    costUsd: result.costUsd ?? 0.5,
    claudeVersion: "2.1.337",
    cases: [
      {
        name,
        aggregates: { score: result.score ?? 1 },
        arms: {
          with: runs,
          without: [
            {
              score: 0,
              error: result.withoutError ?? null,
              graders: result.withoutGraders ?? [],
            },
          ],
        },
      },
    ],
  });
}

const fakeClaude = `#!/bin/sh
here=$(cd "$(dirname "$0")/../.." && pwd)
case_dir=$(dirname "$3")
name="$(basename "$(dirname "$case_dir")")__$(basename "$case_dir")"
result="$here/claude-results/$name.json"
previous=$(tail -n 1 "$here/claude-calls.log" 2>/dev/null | cut -d ' ' -f 3)
if [ "$previous" = "$3" ] && [ -e "$here/claude-results/$name.second.json" ]; then result="$here/claude-results/$name.second.json"; fi
printf '%s\\n' "$*" >> "$here/claude-calls.log"
printf '%s\\n' "$CHILD_ENV_MARK" >> "$here/claude-env.log"
printf '%s\\n' "$TMPDIR" >> "$here/claude-temp-folders.log"
printf '%s\\n' "$CLAUDE_CODE_OAUTH_TOKEN" >> "$here/claude-tokens.log"
find "$here/evals/plugin" ! -type l -perm /022 >> "$here/claude-writable.log"
(cd "$here/evals/plugin/evals" && find . -name case.yaml -o -name prompt.md | sort | tr '\\n' ' '; echo) >> "$here/claude-plugin-cases.log"
mkdir "$TMPDIR/claude-eval-1" && echo left > "$TMPDIR/claude-eval-1/behind.txt"
mkdir "$TMPDIR/claude-eval-1/out" && echo "trace of $name" > "$TMPDIR/claude-eval-1/out/trace.jsonl"
if [ -e "$here/claude-results/$name.stderr" ]; then cat "$here/claude-results/$name.stderr" >&2; fi
if [ -e "$here/claude-results/$name.seal" ]; then mkdir "$TMPDIR/claude-eval-1/sealed" && chmod 000 "$TMPDIR/claude-eval-1/sealed" && chmod 500 "$TMPDIR/claude-eval-1"; fi
if [ -e "$here/claude-results/$name.lock" ]; then chmod 555 "$(dirname "$TMPDIR")"; fi
if [ -e "\${result%.json}.sh" ]; then (cd "$here" && sh "\${result%.json}.sh"); fi
if [ -e "$here/claude-results/$name.uninstall" ]; then rm "$0"; fi
if [ -d "$here/claude-results/$name.runs" ]; then
  for kept in "$here/claude-results/$name.runs"/*; do
    k="$TMPDIR/claude-eval-$(basename "$kept")"
    mkdir -p "$k/out" "$k/sealed/home/cwd" && echo "trace of $name" > "$k/out/trace.jsonl"
    if [ -e "$kept/entries.json" ]; then cp "$kept/entries.json" "$k/sealed/home/cwd/"; fi
    chmod 000 "$k/sealed" && chmod 500 "$k"
  done
fi
sed "s#@TMPDIR@#$TMPDIR#g" "$result"
`;

const globalClaude = `#!/bin/sh
echo global >> "$GLOBAL_CLAUDE_LOG"
exit 1
`;

const runCases = [canary, capture, trigger, answer].sort();

const failedRun = [{ name: "wrote-the-page", passed: false }];

const failingRuns: Canned = {
  score: 0.5,
  graders: [failedRun, failedRun, failedRun],
};

async function layKept(root: string, evalCase: string, entries: unknown[]) {
  const [, , skillName, name] = evalCase.split("/");
  const runs = `claude-results/${skillName}__${name}.runs`;
  await rm(join(root, runs), { recursive: true, force: true });
  for (const [i, kept] of entries.entries()) {
    await mkdir(join(root, runs, `k${i + 1}`), { recursive: true });
    if (kept !== null)
      await write(root, {
        [`${runs}/k${i + 1}/entries.json`]:
          typeof kept === "string" ? kept : JSON.stringify(kept),
      });
  }
}

async function makeRunRepo(
  results: Record<string, Canned | string>,
  files: Record<string, string | null> = {},
): Promise<string> {
  const root = await makeRepo({
    [routing]: null,
    [guards]: null,
    "evals/ledger.json": ledger(
      Object.fromEntries(runCases.map((path) => [path, null])),
    ),
    ...files,
  });
  return withFakeClaude(root, results);
}

async function makePluginRepo(
  files: Record<string, string> = {},
): Promise<string> {
  return withFakeClaude(
    await makeRepo(files),
    Object.fromEntries(allCases.map((path) => [path, {}])),
  );
}

async function withFakeClaude(
  root: string,
  results: Record<string, Canned | string>,
): Promise<string> {
  await write(root, { "node_modules/.bin/claude": fakeClaude });
  await chmod(join(root, "node_modules/.bin/claude"), 0o755);
  const all: Record<string, Canned | string> = { [canary]: {}, ...results };
  for (const [evalCase, result] of Object.entries(all)) {
    const [, , skillName, name] = evalCase.split("/");
    await write(root, {
      [`claude-results/${skillName}__${name}.json`]:
        typeof result === "string" ? result : canned(name ?? "", result),
    });
    for (const [call, script] of typeof result === "string"
      ? []
      : [
          ["", result.whileRunning],
          [".second", result.second?.whileRunning],
        ])
      if (script !== undefined)
        await write(root, {
          [`claude-results/${skillName}__${name}${call}.sh`]: script,
        });
    if (typeof result !== "string" && result.entries)
      await layKept(root, evalCase, result.entries);
    if (typeof result !== "string" && result.second)
      await write(root, {
        [`claude-results/${skillName}__${name}.second.json`]: canned(
          name ?? "",
          { runs: 2, ...result.second },
        ),
      });
  }
  return root;
}

async function run(
  root: string,
  args: string[],
  extraEnv: NodeJS.ProcessEnv = {},
  tempFolder?: string,
) {
  const globalBin = await makeTempFolder("evals-global-bin");
  await writeFile(join(globalBin, "claude"), globalClaude);
  await chmod(join(globalBin, "claude"), 0o755);
  const result = await runEvals({
    args: ["run", ...args],
    repoRoot: root,
    childEnv: {
      ...cleanEnv({
        HOME: await makeTempFolder("evals-home"),
        PATH: `${globalBin}:${process.env.PATH}`,
        GLOBAL_CLAUDE_LOG: join(root, "global-calls.log"),
        GITHUB_ACTIONS: "",
        CHILD_ENV_MARK: "passed",
        CLAUDE_CODE_OAUTH_TOKEN: "env-token",
      }),
      ...extraEnv,
    },
    ...(tempFolder === undefined ? {} : { tempFolder }),
  });
  return result;
}

async function calls(root: string): Promise<string[]> {
  const log = await readFile(join(root, "claude-calls.log"), "utf8").catch(
    () => "",
  );
  return log.split("\n").filter(Boolean);
}

async function tempFoldersGiven(root: string): Promise<string[]> {
  const log = await readFile(join(root, "claude-temp-folders.log"), "utf8");
  return log.split("\n").filter(Boolean);
}

async function removeLeftInRealHome(root: string): Promise<void> {
  for (const folder of await tempFoldersGiven(root))
    if (folder.startsWith(join(homedir(), ".scorpion-evals-")))
      await rm(folder, { recursive: true, force: true });
}

async function ledgerCases(root: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(join(root, "evals/ledger.json"), "utf8"))
    .cases;
}

function localDate(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function hashOf(root: string, evalCase: string): Promise<string> {
  const found = (await stale(root)).find((c) => c.case === evalCase);
  assert.ok(found, evalCase);
  return found.hash;
}

function ranTarget(call: string): string {
  return call.split(" ")[2] ?? "";
}

function triggerTarget(root: string): string {
  const inPlugin = trigger.replace("evals/cases/", "evals/plugin/evals/");
  return join(root, inPlugin, "case.yaml");
}

describe("evals run", () => {
  test("runs the canary first, then the chosen case, with the pinned CLI and flags, and records both", async () => {
    const root = await makeRunRepo({ [capture]: { score: 1, costUsd: 0.75 } });
    const captureHash = await hashOf(root, capture);
    const canaryHash = await hashOf(root, canary);
    const result = await run(root, ["--case", "wiki-capture/*"]);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.match(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      /\}\n$/,
    );
    assert.equal(
      await readFile(join(root, "claude-env.log"), "utf8"),
      "passed\npassed\n",
    );
    const made = await calls(root);
    assert.deepEqual(made.map(ranTarget), [
      join(root, "evals/plugin/evals/canary/bash-works/case.yaml"),
      join(root, "evals/plugin/evals/wiki-capture/report/case.yaml"),
    ]);
    for (const call of made)
      assert.match(
        call,
        /^plugin eval \S+ --scaffold --trust-plugin --no-publish --model claude-sonnet-5-5 --judge-model claude-haiku-5-5 --max-cost-usd 10 --ablation none --keep-temp (--allow-tools .* )?--json$/,
      );
    assert.match(made[0] ?? "", / --allow-tools Bash --json$/);
    assert.equal(
      await readFile(join(root, "global-calls.log"), "utf8").catch(() => ""),
      "",
    );
    const cases = await ledgerCases(root);
    assert.deepEqual(cases[capture], {
      ...entry(captureHash),
      costUsd: 0.75,
      date: localDate(),
    });
    assert.deepEqual(cases[canary], {
      ...entry(canaryHash),
      costUsd: 0.5,
      date: localDate(),
    });
    assert.equal(cases[answer], null);
    assert.equal(cases[trigger], null);
    assert.deepEqual(JSON.parse(result.stdout), {
      recorded: [
        { case: canary, score: 1 },
        { case: capture, score: 1 },
      ],
      regressed: [],
      rerun: [],
    });
    assert.deepEqual(await stale(root).then((s) => s.map((c) => c.case)), [
      answer,
      trigger,
    ]);
  });

  test("runs the no-skill arm only with --no-skill-arm, alone or with any scope", async () => {
    for (const scope of [["--all"], ["--stale"], ["--case", "wiki-*/*"]]) {
      const root = await makeRunRepo({
        [capture]: {},
        [answer]: {},
        [trigger]: {},
      });
      const result = await run(root, [...scope, "--no-skill-arm"]);
      assert.equal(result.exitCode, 0, result.stderr);
      const made = await calls(root);
      assert.equal(made.length, 4, scope.join(" "));
      const twoArm = made.filter(
        (call) => ranTarget(call) !== triggerTarget(root),
      );
      assert.equal(twoArm.length, 3, scope.join(" "));
      for (const call of twoArm)
        assert.match(call, / --ablation with-without /, scope.join(" "));
    }
  });

  test("runs a trigger case with the plugin only, even with --no-skill-arm", async () => {
    const root = await makeRunRepo({ [trigger]: {} });
    const result = await run(root, [
      "--case",
      "wiki-query/starts-*",
      "--no-skill-arm",
    ]);
    assert.equal(result.exitCode, 0, result.stderr);
    const [, call] = await calls(root);
    assert.equal(ranTarget(call ?? ""), triggerTarget(root));
    assert.match(call ?? "", / --ablation none /);
  });

  test("grants each case only the gated tools its own allowed_tools lists", async () => {
    const root = await makeRunRepo(
      { [capture]: {}, [answer]: {}, [trigger]: {} },
      {
        [`${capture}/case.yaml`]:
          'schema_version: "1.1"\ntags: [spec:a-spec, story:1b]\nexecution:\n  allowed_tools: [Read, Skill, Write, "Bash(npm run wiki *)"]\n',
        [`${answer}/prompt.md`]:
          "---\ntags: [spec:a-spec, story:2]\nallowed_tools: [Read, Edit, WebFetch, WebSearch, Agent, SendMessage]\n---\nWhat do we know?\n",
        [`${trigger}/case.yaml`]:
          'schema_version: "1.1"\ntags: [spec:a-spec, story:3, trigger]\nexecution:\n  allowed_tools: Bash\n',
      },
    );
    const result = await run(root, ["--all"]);
    assert.equal(result.exitCode, 0, result.stderr);
    const made = await calls(root);
    const grant = (call: string | undefined) =>
      call?.match(/--allow-tools (.*) --json$/)?.[1];
    assert.equal(grant(made[1]), "Write Bash(npm run wiki *)");
    assert.equal(grant(made[2]), "Edit WebFetch WebSearch SendMessage");
    assert.equal(grant(made[3]), undefined);
  });

  test("--runs <n> --no-record runs the canary once, then each chosen case n times, prints each run's score and each case's mean, and leaves the ledger untouched", async () => {
    const root = await makeRunRepo({
      [canary]: { runs: 1 },
      [capture]: { runs: 4, scores: [1, 0.5, 0, 0.75], score: 0.9 },
      [answer]: { runs: 4, error: "usage limit" },
      [trigger]: {},
    });
    const before = await readFile(join(root, "evals/ledger.json"), "utf8");
    const result = await run(root, ["--all", "--runs", "4", "--no-record"]);
    assert.equal(result.exitCode, 1, result.stderr);
    assert.equal(result.stderr, "");
    const made = await calls(root);
    assert.equal(made.length, 4);
    assert.doesNotMatch(made[0] ?? "", /--runs/);
    for (const call of made.slice(1))
      assert.match(call, / --keep-temp --runs 4 /);
    assert.equal(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      before,
    );
    assert.deepEqual(JSON.parse(result.stdout), {
      measured: [
        { case: canary, scores: [1], mean: 1 },
        { case: capture, scores: [1, 0.5, 0, 0.75], mean: 0.5625 },
        { case: trigger, scores: [1, 1, 1], mean: 1 },
      ],
      rerun: [{ case: answer, reason: "a run ended on an error: usage limit" }],
    });
  });

  test("with --no-record, exits 0 when no case is listed to rerun, whatever the scores, and passes no --runs without one", async () => {
    const root = await makeRunRepo({
      [capture]: { scores: [0, 0, 0], score: 0 },
    });
    const before = await readFile(join(root, "evals/ledger.json"), "utf8");
    const result = await run(root, ["--case", "wiki-capture/*", "--no-record"]);
    assert.equal(result.exitCode, 0, result.stderr);
    for (const call of await calls(root)) assert.doesNotMatch(call, /--runs/);
    assert.deepEqual(JSON.parse(result.stdout).measured[1], {
      case: capture,
      scores: [0, 0, 0],
      mean: 0,
    });
    assert.equal(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      before,
    );
  });

  test("scales each case's cost ceiling by --runs, and leaves the canary's at 10", async () => {
    const root = await makeRunRepo({ [capture]: { runs: 12 } });
    const result = await run(root, [
      "--case",
      "wiki-capture/*",
      "--runs",
      "12",
      "--no-record",
    ]);
    assert.equal(result.exitCode, 0, result.stderr);
    const [canaryCall, captureCall] = await calls(root);
    assert.match(canaryCall ?? "", / --max-cost-usd 10 /);
    assert.match(captureCall ?? "", / --max-cost-usd 120 /);
    assert.match(captureCall ?? "", / --runs 12 /);
  });

  test("lists a case to rerun when a run of it has no score", async () => {
    const noScore = JSON.parse(canned("report", {}));
    noScore.cases[0].arms.with[1].score = null;
    const root = await makeRunRepo({ [capture]: JSON.stringify(noScore) });
    const result = await run(root, ["--case", "wiki-capture/*", "--no-record"]);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(JSON.parse(result.stdout).rerun, [
      { case: capture, reason: "a run has no score" },
    ]);
  });

  test("with --no-record, a canary that fails still exits 1 and runs nothing else", async () => {
    const root = await makeRunRepo({
      [canary]: { score: 0.5 },
      [capture]: {},
    });
    const before = await readFile(join(root, "evals/ledger.json"), "utf8");
    const result = await run(root, ["--all", "--runs", "3", "--no-record"]);
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /canary case .* failed/);
    assert.equal((await calls(root)).length, 1);
    assert.equal(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      before,
    );
  });

  test("prints its usage and exits 2 on a --runs that isn't a whole number above 0", async () => {
    const root = await makeRunRepo({});
    for (const args of [
      ["--all", "--runs", "0", "--no-record"],
      ["--all", "--runs", "1.5", "--no-record"],
      ["--all", "--runs", "two", "--no-record"],
      ["--all", "--runs", "-1", "--no-record"],
      ["--all", "--runs", "01", "--no-record"],
    ]) {
      const result = await run(root, args);
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.match(result.stderr, /^Usage: evals/, args.join(" "));
    }
    assert.deepEqual(await calls(root), []);
  });

  test("refuses --runs without --no-record, even --runs 1, so a recorded case always runs 3 or 5 times", async () => {
    const root = await makeRunRepo({ [capture]: { runs: 1 } });
    const before = await readFile(join(root, "evals/ledger.json"), "utf8");
    for (const args of [
      ["--case", "wiki-capture/*", "--runs", "1"],
      ["--all", "--runs", "3"],
      ["--stale", "--runs", "5"],
    ]) {
      const result = await run(root, args);
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.match(result.stderr, /^Usage: evals/, args.join(" "));
    }
    assert.deepEqual(await calls(root), []);
    assert.equal(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      before,
    );
  });

  test("runs nothing, not even the canary, when the scope picks no case", async () => {
    const root = await makeRunRepo({});
    const current = await stale(root);
    await write(root, {
      "evals/ledger.json": ledger(
        Object.fromEntries(current.map((c) => [c.case, entry(c.hash)])),
      ),
    });
    const before = await readFile(join(root, "evals/ledger.json"), "utf8");
    const result = await run(root, ["--stale"]);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      recorded: [],
      regressed: [],
      rerun: [],
    });
    assert.deepEqual(await calls(root), []);
    assert.equal(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      before,
    );
  });

  test("exits 2 and says why when the pinned CLI isn't installed", async () => {
    const root = await makeRunRepo({ [capture]: {} });
    await rm(join(root, "node_modules/.bin/claude"));
    const result = await run(root, ["--all"]);
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /node_modules\/\.bin\/claude/);
    assert.equal(
      await readFile(join(root, "global-calls.log"), "utf8").catch(() => ""),
      "",
    );
  });

  test("keeps what it recorded, and lists the rest to rerun, when the CLI can't start partway", async () => {
    const root = await makeRunRepo({ [capture]: {}, [answer]: {} });
    await write(root, { "claude-results/wiki-capture__report.uninstall": "" });
    const result = await run(root, ["--all"]);
    assert.equal(result.exitCode, 1);
    const cases = await ledgerCases(root);
    assert.notEqual(cases[canary], null);
    assert.notEqual(cases[capture], null);
    assert.equal(cases[answer], null);
    const out = JSON.parse(result.stdout);
    assert.deepEqual(
      out.rerun.map((r: { case: string }) => r.case),
      [answer, trigger],
    );
    assert.match(out.rerun[0].reason, /couldn't start/);
  });

  test("generates the eval plugin before each case, with only that case in its eval folder", async () => {
    const root = await makeRunRepo({ [capture]: {} });
    await write(root, {
      [`${evalPlugin}/evals/wiki-query/stale/case.yaml`]:
        "from an earlier run\n",
    });
    await run(root, ["--case", "wiki-capture/report"]);
    assert.deepEqual(
      (await readFile(join(root, "claude-plugin-cases.log"), "utf8")).split(
        "\n",
      ),
      [
        "./canary/bash-works/case.yaml ",
        "./wiki-capture/report/case.yaml ",
        "",
      ],
    );
    const plugin = await readTree(join(root, evalPlugin));
    assert.ok(".claude-plugin/plugin.json" in plugin);
    assert.ok("skills/wiki-capture/SKILL.md" in plugin);
    assert.ok("skills/guard/SKILL.md" in plugin);
  });

  test("gives a routing case a stub of each core it declares: the core's own front matter, and a body saying Reply `core called` and stop", async () => {
    const frontMatter =
      "---\nname: guard\ndescription: Guard the wiki.\nuser-invocable: false\n---\n";
    const root = await makeRunRepo(
      { [routing]: {} },
      {
        ".claude/skills/guard/SKILL.md": `${frontMatter}\n# Guard\n\nStop when there is no wiki.\n`,
        ".claude/skills/guard/references/rules.md": "# Rules\n",
        [`${routing}/case.yaml`]:
          'schema_version: "1.1"\ntags: [routing]\ncores: [guard]\n',
        [`${routing}/graders/calls-the-guard.md`]: callsTheGuard,
        "evals/ledger.json": ledger(
          Object.fromEntries(
            [...runCases, routing].map((path) => [path, null]),
          ),
        ),
      },
    );
    const result = await run(root, ["--case", "wiki-query/calls-the-guard"]);
    assert.equal(result.exitCode, 0, result.stderr);
    const plugin = await readTree(join(root, evalPlugin));
    assert.deepEqual(
      Object.entries(plugin).filter(([file]) =>
        file.startsWith("skills/guard/"),
      ),
      [
        [
          "skills/guard/SKILL.md",
          `${frontMatter}\nReply \`core called\` and stop.\n`,
        ],
      ],
    );
    assert.ok("skills/wiki-query/SKILL.md" in plugin);
  });

  test("records a case's passing runs and a verdict of fail at 0 of 3, beside the harness's score, lists it as regressed and exits 0", async () => {
    const judgedFailed = [
      { name: "wrote-the-page", passed: true },
      { name: "judged-the-summary", passed: false },
    ];
    const root = await makeRunRepo({
      [capture]: {
        score: 0.9,
        graders: [judgedFailed, judgedFailed, judgedFailed],
      },
    });
    const captureHash = await hashOf(root, capture);
    const result = await run(root, ["--case", "wiki-capture/report"]);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.equal(result.stderr, "");
    const cases = await ledgerCases(root);
    assert.deepEqual(cases[capture], {
      ...entry(captureHash),
      passes: 0,
      verdict: "fail",
      score: 0.9,
      costUsd: 0.5,
      date: localDate(),
    });
    assert.deepEqual(JSON.parse(result.stdout), {
      recorded: [
        { case: canary, score: 1 },
        { case: capture, score: 0.9 },
      ],
      regressed: [{ case: capture, passes: 0, runs: 3 }],
      rerun: [],
    });
    assert.deepEqual((await check(root)).parsed.findings, []);
    assert.equal((await calls(root)).length, 2);
  });

  test("counts a run whose only failed grader isn't scored as a passing run", async () => {
    const root = await makeRunRepo({
      [capture]: {
        score: 1,
        graders: [
          [{ name: "wrote-the-page", passed: true }],
          [
            { name: "wrote-the-page", passed: true },
            { name: "called-the-skill", passed: false, scored: false },
          ],
          [],
        ],
      },
    });
    const result = await run(root, ["--case", "wiki-capture/report"]);
    assert.equal(result.exitCode, 0, result.stderr);
    const { runs, passes, verdict } = (await ledgerCases(root))[
      capture
    ] as Record<string, unknown>;
    assert.deepEqual(
      { runs, passes, verdict },
      {
        runs: 3,
        passes: 3,
        verdict: "pass",
      },
    );
  });

  test("records a verdict of fail even when the harness's score is 1, and exits 0", async () => {
    const root = await makeRunRepo({
      [capture]: { ...failingRuns, score: 1 },
    });
    const result = await run(root, ["--case", "wiki-capture/report"]);
    assert.equal(result.exitCode, 0, result.stderr);
    const { passes, verdict } = (await ledgerCases(root))[capture] as Record<
      string,
      unknown
    >;
    assert.deepEqual({ passes, verdict }, { passes: 0, verdict: "fail" });
  });

  test("runs a case with 3 or 0 passing runs of 3 once, recording pass and fail", async () => {
    const root = await makeRunRepo({
      [capture]: {},
      [answer]: failingRuns,
      [trigger]: {},
    });
    const result = await run(root, ["--all"]);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(
      (await calls(root)).map(ranTarget).map(dirname),
      [canary, capture, answer, trigger].map((c) =>
        join(root, c.replace("evals/cases/", "evals/plugin/evals/")),
      ),
    );
    const cases = (await ledgerCases(root)) as Record<
      string,
      { runs: number; passes: number; verdict: string }
    >;
    const { runs, passes, verdict } = cases[answer] ?? {};
    assert.deepEqual(
      { runs, passes, verdict },
      {
        runs: 3,
        passes: 0,
        verdict: "fail",
      },
    );
    assert.equal(cases[capture]?.verdict, "pass");
  });

  test("runs a mixed case 2 more times with --runs 2 and the same flags, and records both calls, passing at 4 of 5 and failing at 2 of 5", async () => {
    const root = await makeRunRepo({
      [capture]: {
        scores: [1, 0.5, 1],
        score: 0.8,
        costUsd: 0.75,
        graders: [[], failedRun, []],
        second: { scores: [1, 1], score: 1, costUsd: 0.25 },
      },
      [answer]: {
        scores: [0, 1, 0],
        graders: [failedRun, [], failedRun],
        second: { scores: [0, 1], graders: [failedRun, []] },
      },
    });
    const captureHash = await hashOf(root, capture);
    const answerHash = await hashOf(root, answer);
    const result = await run(root, [
      "--case",
      "wiki-capture/report",
      "--case",
      "wiki-query/answer",
    ]);
    assert.equal(result.exitCode, 0, result.stderr);
    const [, captureFirst, captureSecond, answerFirst, answerSecond, ...rest] =
      await calls(root);
    assert.deepEqual(rest, []);
    for (const [first, second] of [
      [captureFirst, captureSecond],
      [answerFirst, answerSecond],
    ]) {
      assert.doesNotMatch(first ?? "", /--runs/);
      assert.equal(
        second,
        first?.replace(" --keep-temp ", " --keep-temp --runs 2 "),
      );
    }
    assert.match(captureFirst ?? "", /wiki-capture\/report/);
    assert.match(answerFirst ?? "", /wiki-query\/answer/);
    const cases = await ledgerCases(root);
    assert.deepEqual(cases[capture], {
      ...entry(captureHash),
      runs: 5,
      passes: 4,
      verdict: "pass",
      score: 0.9,
      costUsd: 1,
      date: localDate(),
    });
    assert.deepEqual(cases[answer], {
      ...entry(answerHash),
      runs: 5,
      passes: 2,
      verdict: "fail",
      score: 0.4,
      costUsd: 1,
      date: localDate(),
    });
    assert.deepEqual(JSON.parse(result.stdout), {
      recorded: [
        { case: canary, score: 1 },
        { case: capture, score: 0.9 },
        { case: answer, score: 0.4 },
      ],
      regressed: [{ case: answer, passes: 2, runs: 5 }],
      rerun: [],
    });
    assert.deepEqual((await check(root)).parsed.findings, []);
  });

  test("runs a case no more when its first call didn't make 3 runs, whatever its passing runs", async () => {
    const root = await makeRunRepo({
      [capture]: { runs: 2, graders: [failedRun, []], second: {} },
    });
    const result = await run(root, ["--case", "wiki-capture/report"]);
    assert.equal(result.exitCode, 1, result.stderr);
    assert.equal((await calls(root)).length, 2);
    assert.equal((await ledgerCases(root))[capture], null);
    const { recorded, regressed, rerun } = JSON.parse(result.stdout);
    assert.deepEqual(
      recorded.map((r: { case: string }) => r.case),
      [canary],
    );
    assert.deepEqual(regressed, []);
    assert.deepEqual(rerun, [
      {
        case: capture,
        reason: "it ran 2 times, but a verdict comes only from 3 or 5 runs",
      },
    ]);
  });

  test("lists a mixed case to rerun, its entry unchanged, when its 2 extra runs end partial, on an error, with skipped paid graders, with no score or unreadable", async () => {
    const mixed = { graders: [failedRun, [], []] };
    const second: Canned[] = [
      { partial: true },
      { error: "usage limit" },
      { skippedPaidGraders: true },
    ];
    for (const extra of [...second, "no score", "not json"] as const) {
      const root = await makeRunRepo({
        [capture]: {
          ...mixed,
          second: typeof extra === "string" ? {} : extra,
        },
      });
      if (typeof extra === "string")
        await write(root, {
          "claude-results/wiki-capture__report.second.json":
            extra === "not json"
              ? extra
              : canned("report", { runs: 2 }).replace(
                  '"score":1,',
                  '"score":null,',
                ),
        });
      const old = { ...entry("a".repeat(64)), score: 0.5 };
      await write(root, {
        "evals/ledger.json": ledger({
          ...Object.fromEntries(runCases.map((path) => [path, null])),
          [capture]: old,
        }),
      });
      const result = await run(root, ["--case", "wiki-capture/report"]);
      assert.equal(result.exitCode, 1, JSON.stringify(extra));
      assert.equal((await calls(root)).length, 3);
      assert.deepEqual((await ledgerCases(root))[capture], old);
      const { recorded, rerun } = JSON.parse(result.stdout);
      assert.deepEqual(
        recorded.map((r: { case: string }) => r.case),
        [canary],
      );
      assert.deepEqual(
        rerun.map((r: { case: string }) => r.case),
        [capture],
      );
      assert.match(rerun[0].reason, /^in its 2 extra runs: /);
    }
  });

  const editSkill = (name: string) =>
    `echo 'Do it twice.' >> .claude/skills/${name}/SKILL.md\n`;
  const environmentChanged =
    "its case environment changed during the run, so its result may not come from the files its hash covers";

  test("lists a case to rerun, its entry unchanged, when a skill it mounts is edited while it runs, and records the run's other cases", async () => {
    const root = await makeRunRepo({
      [capture]: { whileRunning: editSkill("wiki-capture") },
      [answer]: {},
      [trigger]: {},
    });
    const old = { ...entry("a".repeat(64)), score: 0.5 };
    await write(root, {
      "evals/ledger.json": ledger({
        ...Object.fromEntries(runCases.map((path) => [path, null])),
        [capture]: old,
      }),
    });
    const answerHash = await hashOf(root, answer);
    const result = await run(root, ["--all"]);
    assert.equal(result.exitCode, 1, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      recorded: [canary, answer, trigger].map((path) => ({
        case: path,
        score: 1,
      })),
      regressed: [],
      rerun: [{ case: capture, reason: environmentChanged }],
    });
    const cases = await ledgerCases(root);
    assert.deepEqual(cases[capture], old);
    assert.deepEqual(cases[answer], {
      ...entry(answerHash),
      costUsd: 0.5,
      date: localDate(),
    });
  });

  test("lists a case to rerun when a skill it mounts was edited while it waited its turn", async () => {
    const root = await makeRunRepo({
      [canary]: { whileRunning: editSkill("wiki-capture") },
      [capture]: {},
    });
    const result = await run(root, ["--case", "wiki-capture/report"]);
    assert.equal(result.exitCode, 1, result.stderr);
    const { recorded, rerun } = JSON.parse(result.stdout);
    assert.deepEqual(recorded, [{ case: canary, score: 1 }]);
    assert.deepEqual(rerun, [{ case: capture, reason: environmentChanged }]);
    assert.equal((await ledgerCases(root))[capture], null);
  });

  test("lists a mixed case to rerun when its environment moves in its 2 extra runs, and starts no extra runs when it moved in its first 3", async () => {
    const graders = [failedRun, [], []];
    const whileRunning = editSkill("wiki-capture");
    for (const [mixed, reason, callCount] of [
      [
        { graders, second: { whileRunning } },
        `in its 2 extra runs: ${environmentChanged}`,
        3,
      ],
      [{ graders, whileRunning, second: {} }, environmentChanged, 2],
    ] as const) {
      const root = await makeRunRepo({ [capture]: mixed });
      const result = await run(root, ["--case", "wiki-capture/report"]);
      assert.equal(result.exitCode, 1, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout).rerun, [
        { case: capture, reason },
      ]);
      assert.equal((await ledgerCases(root))[capture], null);
      assert.equal((await calls(root)).length, callCount);
    }
  });

  test("records nothing from the run when the canary's environment moves while it runs", async () => {
    const root = await makeRunRepo({
      [canary]: { whileRunning: `echo '# edited' >> ${canary}/case.yaml\n` },
      [capture]: {},
    });
    const before = await readFile(join(root, "evals/ledger.json"), "utf8");
    const result = await run(root, ["--all"]);
    assert.equal(result.exitCode, 1);
    assert.equal(result.stdout, "");
    assert.equal(
      result.stderr,
      `The canary case ${canary} failed, so nothing recorded: ${environmentChanged}\n`,
    );
    assert.equal((await calls(root)).length, 1);
    assert.equal(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      before,
    );
  });

  test("records a case when a file outside its environment is edited while it runs", async () => {
    const root = await makeRunRepo({
      [answer]: {
        whileRunning: `${editSkill("wiki-capture")}echo edited >> README.md\n`,
      },
    });
    const result = await run(root, ["--case", "wiki-query/answer"]);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), {
      recorded: [canary, answer].map((path) => ({ case: path, score: 1 })),
      regressed: [],
      rerun: [],
    });
  });

  test("lists a case to rerun, saying why, when its environment can't be rebuilt after it ran", async () => {
    for (const [whileRunning, why] of [
      [
        `rm -r ${capture}\n`,
        /: evals\/cases\/wiki-capture\/report: is no eval case: it has no case\.yaml or prompt\.md$/,
      ],
      [
        `printf 'tags: [' > ${capture}/case.yaml\n`,
        /: evals\/cases\/wiki-capture\/report\/case\.yaml: ./,
      ],
      [
        "echo 'import \"./gone.ts\";' >> scripts/wiki.ts\n",
        /: scripts\/wiki\.ts: can't be bundled/,
      ],
      ["ln -sf SKILL.md .claude/skills/wiki-capture/SKILL.md\n", /: ELOOP/],
    ] as const) {
      const root = await makeRunRepo({ [capture]: { whileRunning } });
      const result = await run(root, ["--case", "wiki-capture/report"]);
      assert.equal(result.exitCode, 1, result.stderr);
      const { recorded, rerun } = JSON.parse(result.stdout);
      assert.deepEqual(recorded, [{ case: canary, score: 1 }]);
      assert.equal(rerun.length, 1);
      assert.equal(rerun[0].case, capture);
      assert.match(
        rerun[0].reason,
        /^its case environment can't be rebuilt after the run: /,
      );
      assert.match(rerun[0].reason, why);
      assert.equal((await ledgerCases(root))[capture], null);
    }
  });

  test("gives both reasons for a case that failed and whose environment moved while it ran", async () => {
    const root = await makeRunRepo({
      [capture]: { partial: true, whileRunning: editSkill("wiki-capture") },
    });
    const result = await run(root, ["--case", "wiki-capture/report"]);
    assert.deepEqual(JSON.parse(result.stdout).rerun, [
      { case: capture, reason: `ended partial\n${environmentChanged}` },
    ]);
  });

  test("with --no-record, lists a case whose environment moved to rerun instead of measuring it", async () => {
    const root = await makeRunRepo({
      [capture]: { whileRunning: editSkill("wiki-capture") },
    });
    const result = await run(root, [
      "--case",
      "wiki-capture/report",
      "--no-record",
    ]);
    assert.equal(result.exitCode, 1, result.stderr);
    const { measured, rerun } = JSON.parse(result.stdout);
    assert.deepEqual(
      measured.map((m: { case: string }) => m.case),
      [canary],
    );
    assert.deepEqual(rerun, [{ case: capture, reason: environmentChanged }]);
  });

  test("says in its help that a case whose environment moves during a run is listed to rerun", async () => {
    const help = await runEvals({ args: ["--help"], repoRoot: "/nowhere" });
    assert.match(
      help.stdout.replace(/\s+/g, " "),
      /After each call to claude, it builds the case's environment again and compares its digest with the one taken when the run started\. When it moved, or can't be built, the case keeps its entry unchanged and is listed to rerun, .* the run's other cases are recorded as usual\. When the canary's moved, nothing is recorded\./,
    );
  });

  test("with --no-record, never runs a mixed case again", async () => {
    const root = await makeRunRepo({
      [capture]: {
        scores: [1, 0, 1],
        graders: [[], failedRun, []],
        second: {},
      },
    });
    for (const runs of [[], ["--runs", "3"]]) {
      await rm(join(root, "claude-calls.log"), { force: true });
      const result = await run(root, [
        "--case",
        "wiki-capture/report",
        "--no-record",
        ...runs,
      ]);
      assert.equal(result.exitCode, 0, result.stderr);
      assert.equal((await calls(root)).length, 2);
      assert.deepEqual(JSON.parse(result.stdout).measured[1], {
        case: capture,
        scores: [1, 0, 1],
        mean: 2 / 3,
      });
    }
  });

  test("on GitHub Actions, prints a warning annotation for each regressed case, and none elsewhere", async () => {
    const root = await makeRunRepo({
      [capture]: failingRuns,
      [answer]: {
        graders: [failedRun, failedRun, []],
        second: { graders: [failedRun, []] },
      },
      [trigger]: {},
    });
    const actions = await run(root, ["--all"], {
      GITHUB_ACTIONS: "true",
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_REPOSITORY: "rehbeinjarrod/scorpion",
      GITHUB_RUN_ID: "123",
    });
    assert.equal(actions.exitCode, 0, actions.stderr);
    assert.equal(
      actions.stderr,
      `::warning title=Eval regression::${capture} passed 0 of 3 runs\n` +
        `::warning title=Eval regression::${answer} passed 2 of 5 runs\n`,
    );
    assert.deepEqual(JSON.parse(actions.stdout).regressed, [
      { case: capture, passes: 0, runs: 3 },
      { case: answer, passes: 2, runs: 5 },
    ]);
    const local = await run(root, ["--all"]);
    assert.equal(local.exitCode, 0, local.stderr);
    assert.equal(local.stderr, "");
    assert.equal(JSON.parse(local.stdout).regressed.length, 2);
  });

  test("exits 1 when a case is listed to rerun, beside a regressed case", async () => {
    const root = await makeRunRepo({
      [capture]: failingRuns,
      [answer]: { partial: true },
      [trigger]: {},
    });
    const result = await run(root, ["--all"]);
    assert.equal(result.exitCode, 1);
    const { regressed, rerun } = JSON.parse(result.stdout);
    assert.deepEqual(regressed, [{ case: capture, passes: 0, runs: 3 }]);
    assert.deepEqual(
      rerun.map((r: { case: string }) => r.case),
      [answer],
    );
  });

  test("on a failed canary, runs nothing else, records nothing and exits 1", async () => {
    const root = await makeRunRepo({ [canary]: { score: 0 }, [capture]: {} });
    const before = await readFile(join(root, "evals/ledger.json"), "utf8");
    const result = await run(root, ["--all"]);
    assert.equal(result.exitCode, 1);
    assert.match(
      result.stderr,
      /canary.*bash-works.*nothing recorded: it scored 0\n$/,
    );
    assert.equal(result.stdout, "");
    assert.equal((await calls(root)).length, 1);
    assert.equal(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      before,
    );
  });

  test("names each scored grader that failed in any run of a canary that scores below 1", async () => {
    const root = await makeRunRepo({
      [canary]: {
        score: 0.75,
        runs: 2,
        graders: [
          [
            { name: "ran-the-lint", passed: true },
            { name: "wrote-the-file", passed: false },
            { name: "only-an-indicator", passed: false, scored: false },
          ],
          [
            { name: "wrote-the-file", passed: false, scored: true },
            { name: "wrote-through-bash", passed: false },
          ],
        ],
        withoutGraders: [{ name: "failed-without-the-plugin", passed: false }],
      },
    });
    const result = await run(root, ["--all", "--no-skill-arm"]);
    assert.equal(result.exitCode, 1);
    assert.match(
      result.stderr,
      /nothing recorded: it scored 0\.75, failing wrote-the-file, wrote-through-bash\n$/,
    );
  });

  test("gives each run of claude a fresh TMPDIR in the home folder, outside /tmp, /var/tmp and /dev/shm", async () => {
    const root = await makeRunRepo({ [capture]: {} });
    const args = ["--case", "wiki-capture/report"];
    try {
      assert.equal((await run(root, args, { HOME: undefined })).exitCode, 0);
      const home = await makeTempFolder("evals-other-home");
      assert.equal((await run(root, args, { HOME: home })).exitCode, 0);
      const given = await tempFoldersGiven(root);
      assert.equal(new Set(given).size, 4);
      assert.deepEqual(given.map(dirname), [homedir(), homedir(), home, home]);
      for (const folder of given.slice(0, 2)) {
        assert.doesNotMatch(folder, /^\/(tmp|var\/tmp|dev\/shm)(\/|$)/);
        await assert.rejects(readdir(folder), { code: "ENOENT" });
      }
      assert.deepEqual(await readdir(home), []);
    } finally {
      await removeLeftInRealHome(root);
    }
  });

  test("says in its help what a case environment holds, and that the runner's own code is left out, so a runner change that matters needs a full run by hand", async () => {
    const help = await runEvals({ args: ["--help"], repoRoot: "/nowhere" });
    const text = help.stdout.replace(/\s+/g, " ");
    assert.match(
      text,
      /one case environment, everything that can change its result: the pins The model and judge model .* the claude CLI version .* the workspace Each CLI the case uses, scripts\/wiki\.ts or scripts\/specs\.ts, as a bundle .* a generated package\.json holding only the module type and a script for each CLI laid; the case's declared inputs, .* the case's own files .* the plugin The case's own folder, its prompt and graders included, its skill, and each core and skill it declares, whole\./,
    );
    assert.match(
      text,
      /A case tagged trigger also gets every other skill as a stub\. A case tagged routing gets each core it declares as a stub/,
    );
    assert.match(
      text,
      /The environment leaves out the runner's own code: .* after one that matters, start a full run by hand, with run --all\./,
    );
  });

  test("says in its help how a case gets its CLIs, and that a change to a CLI makes stale only the cases that get it or declare the file", async () => {
    const help = await runEvals({ args: ["--help"], repoRoot: "/nowhere" });
    const text = help.stdout.replace(/\s+/g, " ");
    assert.match(
      text,
      /A case gets a CLI when its prompt, or any file of a skill it mounts whole, names that CLI's npm command, npm run wiki or npm run specs\. A stub doesn't count, .* A case that declares \.claude\/settings\.json gets the wiki CLI too, .* a case that uses neither CLI gets neither\./,
    );
    assert.match(
      text,
      /a change to what a CLI does, or to a package it bundles, makes stale only the cases that get that CLI, or declare the file changed,/,
    );
  });

  test("says in its help that spec: and story: tags are left out of a case environment, and the tags that decide how a case runs stay", async () => {
    const help = await runEvals({ args: ["--help"], repoRoot: "/nowhere" });
    assert.match(
      help.stdout.replace(/\s+/g, " "),
      /The environment also leaves out a case's coverage tags, spec: and story:, so recording what a case covers reruns nothing\. Its other tags stay, such as canary, trigger, routing and pass-k, which decide how it runs\./,
    );
  });

  test("says in its help where the run folder goes, and why", async () => {
    const root = await makeTempFolder("evals-help");
    const { stdout } = await run(root, ["--help"]);
    const help = stdout.replace(/\s+/g, " ");
    assert.match(help, /fresh TMPDIR, ~\/\.scorpion-evals-\*/);
    assert.match(
      help,
      /copies every trace\.jsonl in it to evals\/plugin\/evals\/results\/traces\/<skill>\/<case>\//,
    );
    assert.match(
      help,
      /denies Bash all writes to \/tmp, \/var\/tmp and \/dev\/shm/,
    );
  });

  test("says in its help where a local run gets its token, and that --case repeats", async () => {
    const root = await makeTempFolder("evals-help");
    const { stdout } = await run(root, ["--help"]);
    const help = stdout.replace(/\s+/g, " ");
    assert.match(
      help,
      /CLAUDE_CODE_OAUTH_TOKEN from the environment or, when the environment has none, from a line CLAUDE_CODE_OAUTH_TOKEN=<token>, export allowed, in ~\/\.config\/scorpion\/evals\.env/,
    );
    assert.match(help, /repeat it to run every case any glob matches/);
  });

  test("says in its help that a regressed case is only reported, and what fails a run", async () => {
    const root = await makeTempFolder("evals-help");
    const { stdout } = await run(root, ["--help"]);
    const help = stdout.replace(/\s+/g, " ");
    assert.match(
      help,
      /A regressed case, one with a verdict of fail, is listed under regressed and doesn't fail the run/,
    );
    assert.match(
      help,
      /Exits 1 only when the canary fails or a case is listed to rerun, whatever the verdicts/,
    );
    assert.match(
      help,
      /::warning title=Eval regression::<case> passed <passes> of <runs> runs/,
    );
  });

  test("says in its help that a case's verdict is pass at 3 of 3 or at 4 or more of 5", async () => {
    const root = await makeTempFolder("evals-help");
    const { stdout } = await run(root, ["--help"]);
    const help = stdout.replace(/\s+/g, " ");
    assert.match(help, /its verdict \(pass at 3 of 3 or at 4 or more of 5\)/);
  });

  test("says in its help that a pass-k case runs 5 times and passes at a story agreement of 0.9 or more, a regression alarm the operator can revise", async () => {
    const root = await makeTempFolder("evals-help");
    const { stdout } = await run(root, ["--help"]);
    const help = stdout.replace(/\s+/g, " ");
    assert.match(
      help,
      /A case tagged pass-k runs 5 times in one call, never more/,
    );
    assert.match(
      help,
      /its verdict is pass at 0\.9 or more, a regression alarm the operator can revise/,
    );
  });

  test("says in its help that a mixed case runs 2 more times, and how the entry covers all 5", async () => {
    const root = await makeTempFolder("evals-help");
    const { stdout } = await run(root, ["--help"]);
    const help = stdout.replace(/\s+/g, " ");
    assert.match(
      help,
      /when 1 or 2 of the 3 are passing runs, it runs claude again with the same flags and --runs 2/,
    );
    assert.match(
      help,
      /its costUsd is their sum and its score the mean of all 5 runs' scores/,
    );
    assert.match(help, /With --no-record it never adds runs/);
  });

  test("keeps a case's result when its TMPDIR can't be removed", async () => {
    const root = await makeRunRepo({ [capture]: {} });
    await write(root, { "claude-results/wiki-capture__report.lock": "" });
    const home = await makeTempFolder("evals-locked-home");
    const result = await run(root, ["--case", "wiki-capture/report"], {
      HOME: home,
    });
    await chmod(home, 0o755);
    const left = await readdir(home);
    assert.equal(left.length, 1);
    assert.equal(result.exitCode, 0, result.stdout);
    assert.notEqual((await ledgerCases(root))[capture], null);
  });

  test("copies each case's trace into the results folder before it removes the TMPDIR, after a failed run too", async () => {
    const traceOf = (root: string, skillCase: string) =>
      readFile(
        join(
          root,
          "evals/plugin/evals/results/traces",
          skillCase,
          "claude-eval-1/out/trace.jsonl",
        ),
        "utf8",
      );
    const root = await makeRunRepo({ [capture]: failingRuns });
    const home = await makeTempFolder("evals-trace-home");
    const args = ["--case", "wiki-capture/report"];
    assert.equal((await run(root, args, { HOME: home })).exitCode, 0);
    assert.equal(
      await traceOf(root, "canary/bash-works"),
      "trace of canary__bash-works\n",
    );
    assert.equal(
      await traceOf(root, "wiki-capture/report"),
      "trace of wiki-capture__report\n",
    );
    assert.deepEqual(
      (
        await readdir(join(root, "evals/plugin/evals/results/traces"), {
          recursive: true,
          withFileTypes: true,
        })
      )
        .filter((entry) => !entry.isDirectory())
        .map((entry) => entry.name),
      ["trace.jsonl", "trace.jsonl"],
    );
    assert.deepEqual(await readdir(home), []);
    const failed = await makeRunRepo({ [canary]: { score: 0 } });
    assert.equal((await run(failed, args, { HOME: home })).exitCode, 1);
    assert.equal(
      await traceOf(failed, "canary/bash-works"),
      "trace of canary__bash-works\n",
    );
    assert.deepEqual(await readdir(home), []);
  });

  test("keeps the traces and removes the run folders claude sealed with --keep-temp", async () => {
    const root = await makeRunRepo({ [capture]: failingRuns });
    await write(root, {
      "claude-results/canary__bash-works.seal": "",
      "claude-results/wiki-capture__report.seal": "",
    });
    const home = await makeTempFolder("evals-sealed-home");
    try {
      const args = ["--case", "wiki-capture/report"];
      assert.equal((await run(root, args, { HOME: home })).exitCode, 0);
      assert.equal((await tempFoldersGiven(root)).length, 2);
      assert.deepEqual(await readdir(home), []);
      const traces = join(root, "evals/plugin/evals/results/traces");
      assert.equal(
        await readFile(
          join(traces, "wiki-capture/report/claude-eval-1/out/trace.jsonl"),
          "utf8",
        ),
        "trace of wiki-capture__report\n",
      );
    } finally {
      spawnSync("chmod", ["-R", "u+rwx", home]);
    }
  });

  test("removes the TMPDIR it gave claude after a failed run too", async () => {
    const failures: [Record<string, Canned | string>, number][] = [
      [{ [canary]: { score: 0 } }, 1],
      [{ [capture]: { error: "API Error: 429" } }, 2],
      [{ [capture]: "not json" }, 2],
    ];
    for (const [results, runs] of failures) {
      const root = await makeRunRepo(results);
      const home = await makeTempFolder("evals-failed-home");
      const args = ["--case", "wiki-capture/report"];
      assert.equal((await run(root, args, { HOME: home })).exitCode, 1);
      assert.equal((await tempFoldersGiven(root)).length, runs);
      assert.deepEqual(await readdir(home), []);
    }
    const root = await makeRunRepo({});
    await write(root, { "claude-results/canary__bash-works.uninstall": "" });
    const home = await makeTempFolder("evals-unstarted-home");
    const result = await run(root, ["--all"], { HOME: home });
    assert.match(JSON.parse(result.stdout).rerun[0].reason, /couldn't start/);
    assert.deepEqual(await readdir(home), []);
  });

  test("a canary that ends on an error or partial fails the run too", async () => {
    for (const bad of [{ error: "API Error: 429" }, { partial: true }]) {
      const root = await makeRunRepo({ [canary]: bad, [capture]: {} });
      const result = await run(root, ["--case", "wiki-capture/report"]);
      assert.equal(result.exitCode, 1);
      assert.deepEqual(await ledgerCases(root).then((c) => c[canary]), null);
    }
  });

  test("leaves a case unchanged and lists it to rerun when its run ends on an error, partial or skipped paid graders, or prints no result", async () => {
    const root = await makeRunRepo({
      [capture]: { error: "API Error: usage limit reached" },
      [answer]: { partial: true },
      [trigger]: { skippedPaidGraders: true },
    });
    const result = await run(root, ["--all"]);
    assert.equal(result.exitCode, 1);
    const cases = await ledgerCases(root);
    assert.equal(cases[capture], null);
    assert.equal(cases[answer], null);
    assert.equal(cases[trigger], null);
    assert.notEqual(cases[canary], null);
    const out = JSON.parse(result.stdout);
    assert.deepEqual(
      out.rerun.map((r: { case: string }) => r.case),
      [capture, answer, trigger],
    );
    for (const r of out.rerun) assert.match(r.reason, /\S/);
  });

  test("lists a case to rerun when a run of its no-skill arm ends on an error", async () => {
    const root = await makeRunRepo({
      [capture]: { withoutError: "API Error: 529" },
    });
    const result = await run(root, ["--case", "wiki-capture/report"]);
    assert.equal(result.exitCode, 1);
    assert.equal((await ledgerCases(root))[capture], null);
    assert.match(JSON.parse(result.stdout).rerun[0].reason, /API Error: 529/);
  });

  test("lists a case to rerun, with the CLI's stderr, when the result isn't the expected shape", async () => {
    const shapes = [
      {},
      { costUsd: 1, cases: [] },
      { costUsd: 1, cases: [{ arms: { with: [{ error: null }] } }] },
      {
        costUsd: 1,
        cases: [{ aggregates: { score: 2 }, arms: { with: [{}] } }],
      },
      { costUsd: 1, cases: [{ aggregates: { score: 1 }, arms: {} }] },
      { costUsd: 1, cases: [{ aggregates: { score: 1 }, arms: { with: [] } }] },
      {
        costUsd: 1,
        cases: [
          {
            aggregates: { score: 1 },
            arms: { with: [{ graders: [{ name: "no-verdict" }] }] },
          },
        ],
      },
    ];
    for (const shape of shapes) {
      const root = await makeRunRepo({ [capture]: JSON.stringify(shape) });
      await write(root, {
        "claude-results/wiki-capture__report.stderr": "boom\n",
      });
      const result = await run(root, ["--case", "wiki-capture/report"]);
      assert.equal(result.exitCode, 1, JSON.stringify(shape));
      assert.equal((await ledgerCases(root))[capture], null);
      assert.match(
        JSON.parse(result.stdout).rerun[0].reason,
        /^printed no readable result: .+\nboom$/s,
      );
    }
  });

  test("lists a case to rerun when the CLI prints no readable result", async () => {
    const root = await makeRunRepo({ [capture]: "not json" });
    const result = await run(root, ["--case", "wiki-capture/report"]);
    assert.equal(result.exitCode, 1);
    assert.equal((await ledgerCases(root))[capture], null);
    assert.deepEqual(
      JSON.parse(result.stdout).rerun.map((r: { case: string }) => r.case),
      [capture],
    );
  });

  test("keeps a case's earlier entry when its rerun fails on infrastructure", async () => {
    const root = await makeRunRepo({ [capture]: { partial: true } });
    const old = { ...entry("a".repeat(64)), score: 0.5 };
    await write(root, {
      "evals/ledger.json": ledger({
        ...Object.fromEntries(runCases.map((path) => [path, null])),
        [capture]: old,
      }),
    });
    await run(root, ["--case", "wiki-capture/report"]);
    assert.deepEqual((await ledgerCases(root))[capture], old);
  });

  test("records the Actions run URL when it runs on GitHub Actions", async () => {
    const root = await makeRunRepo({ [capture]: {} });
    const result = await run(root, ["--case", "wiki-capture/report"], {
      GITHUB_ACTIONS: "true",
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_REPOSITORY: "rehbeinjarrod/scorpion",
      GITHUB_RUN_ID: "123",
    });
    assert.equal(result.exitCode, 0, result.stderr);
    assert.equal(
      ((await ledgerCases(root).then((c) => c[capture])) as { ranOn: string })
        .ranOn,
      "https://github.com/rehbeinjarrod/scorpion/actions/runs/123",
    );
    await run(root, ["--case", "wiki-capture/report"], {
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_REPOSITORY: "rehbeinjarrod/scorpion",
      GITHUB_RUN_ID: "123",
    });
    assert.equal(
      ((await ledgerCases(root).then((c) => c[capture])) as { ranOn: string })
        .ranOn,
      "local",
    );
  });

  test("--stale runs only the stale cases, and --all every case, the canary once and first", async () => {
    const root = await makeRunRepo({
      [capture]: {},
      [answer]: {},
      [trigger]: {},
    });
    const captureHash = await hashOf(root, capture);
    await write(root, {
      "evals/ledger.json": ledger({
        ...Object.fromEntries(runCases.map((path) => [path, null])),
        [capture]: entry(captureHash),
      }),
    });
    const fresh = await run(root, ["--stale"]);
    assert.equal(fresh.exitCode, 0, fresh.stderr);
    const caseOf = (call: string) =>
      ranTarget(call).split("/").slice(-3, -1).join("/");
    assert.deepEqual((await calls(root)).map(caseOf), [
      "canary/bash-works",
      "wiki-query/answer",
      "wiki-query/starts-on-a-question",
    ]);
    await rm(join(root, "claude-calls.log"));
    const all = await run(root, ["--all"]);
    assert.equal(all.exitCode, 0, all.stderr);
    assert.deepEqual((await calls(root)).map(caseOf), [
      "canary/bash-works",
      "wiki-capture/report",
      "wiki-query/answer",
      "wiki-query/starts-on-a-question",
    ]);
  });

  test("--case runs a case whose recorded result is current", async () => {
    const root = await makeRunRepo({ [capture]: {} });
    const captureHash = await hashOf(root, capture);
    await write(root, {
      "evals/ledger.json": ledger({
        ...Object.fromEntries(runCases.map((path) => [path, null])),
        [capture]: { ...entry(captureHash), score: 0.5 },
      }),
    });
    const result = await run(root, ["--case", "wiki-capture/report"]);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.equal(
      ((await ledgerCases(root))[capture] as { score: number }).score,
      1,
    );
  });

  test("runs a prompt.md case through its prompt.md", async () => {
    const root = await makeRunRepo({ [answer]: {} });
    await run(root, ["--case", "wiki-query/answer"]);
    assert.equal(
      ranTarget((await calls(root))[1] ?? ""),
      join(root, "evals/plugin/evals/wiki-query/answer/prompt.md"),
    );
  });

  test("with no scope prints its usage and exits 2, as with --all and another scope or a bad option", async () => {
    const root = await makeRunRepo({});
    for (const args of [
      [],
      ["--all", "--stale"],
      ["--all", "--case", "wiki-query/*"],
      ["--case"],
      ["--stale", "extra"],
      ["--runs", "1"],
      ["--no-record"],
      ["--no-skill-arm"],
      ["--no-skill-arm", "--case"],
    ]) {
      const result = await run(root, args);
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.match(result.stderr, /^Usage: evals/, args.join(" "));
      assert.match(
        result.stderr,
        /Bash, Write, Edit, WebFetch, WebSearch, SendMessage/,
        args.join(" "),
      );
    }
    assert.deepEqual(await calls(root), []);
  });

  test("exits 2 and says why when --case matches no case, there is no canary, or evals check fails", async () => {
    const none = await run(await makeRunRepo({}), ["--case", "nope/*"]);
    assert.equal(none.exitCode, 2);
    assert.match(none.stderr, /nope\/\* matches no eval case/);
    const noCanary = await makeRunRepo({}, { [canary]: null });
    await write(noCanary, {
      "evals/ledger.json": ledger(
        Object.fromEntries(
          runCases.filter((c) => c !== canary).map((path) => [path, null]),
        ),
      ),
    });
    const missing = await run(noCanary, ["--all"]);
    assert.equal(missing.exitCode, 2);
    assert.match(missing.stderr, /no canary case/);
    const broken = await makeRunRepo({}, { "evals/ledger.json": ledger({}) });
    const failing = await run(broken, ["--all"]);
    assert.equal(failing.exitCode, 2);
    assert.match(failing.stderr, /has no entry in evals\/ledger\.json/);
    assert.deepEqual(await calls(broken), []);
  });

  test("--case may repeat, and runs every case any of its globs matches, each once", async () => {
    const root = await makeRunRepo({ [capture]: {}, [answer]: {} });
    const result = await run(root, [
      "--case",
      "wiki-capture/report",
      "--case",
      "wiki-query/answer",
      "--case",
      "wiki-capture/*",
    ]);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(
      (await calls(root)).map((call) =>
        ranTarget(call).split("/").slice(-3, -1).join("/"),
      ),
      ["canary/bash-works", "wiki-capture/report", "wiki-query/answer"],
    );
    const unmatched = await makeRunRepo({ [capture]: {} });
    const none = await run(unmatched, [
      "--case",
      "wiki-capture/*",
      "--case",
      "nope/*",
    ]);
    assert.equal(none.exitCode, 2);
    assert.match(none.stderr, /nope\/\* matches no eval case/);
    assert.deepEqual(await calls(unmatched), []);
  });

  test("with no token in the environment or ~/.config/scorpion/evals.env, exits 2 before the canary, naming both", async () => {
    for (const envFile of [undefined, "# no token here\nOTHER=1\n"]) {
      const root = await makeRunRepo({ [capture]: {} });
      const home = await makeTempFolder("evals-tokenless-home");
      if (envFile !== undefined)
        await write(home, { ".config/scorpion/evals.env": envFile });
      const result = await run(root, ["--case", "wiki-capture/report"], {
        HOME: home,
        CLAUDE_CODE_OAUTH_TOKEN: undefined,
      });
      assert.equal(result.exitCode, 2);
      assert.match(result.stderr, /CLAUDE_CODE_OAUTH_TOKEN/);
      assert.match(result.stderr, /~\/\.config\/scorpion\/evals\.env/);
      assert.deepEqual(await calls(root), []);
    }
  });

  test("passes claude a token from ~/.config/scorpion/evals.env, unless one is already in the environment", async () => {
    for (const [line, token] of [
      ["export CLAUDE_CODE_OAUTH_TOKEN=file-token", "file-token"],
      ["CLAUDE_CODE_OAUTH_TOKEN='quoted-token'", "quoted-token"],
      ["CLAUDE_CODE_OAUTH_TOKEN=windows-token\r", "windows-token"],
    ] as const) {
      const root = await makeRunRepo({ [capture]: {} });
      const home = await makeTempFolder("evals-token-home");
      await write(home, {
        ".config/scorpion/evals.env": `# the operator's token\n${line}\n`,
      });
      const args = ["--case", "wiki-capture/report"];
      const fromFile = await run(root, args, {
        HOME: home,
        CLAUDE_CODE_OAUTH_TOKEN: undefined,
      });
      assert.equal(fromFile.exitCode, 0, fromFile.stderr);
      const fromEnv = await run(root, args, { HOME: home });
      assert.equal(fromEnv.exitCode, 0, fromEnv.stderr);
      assert.equal(
        await readFile(join(root, "claude-tokens.log"), "utf8"),
        `${token}\n${token}\nenv-token\nenv-token\n`,
      );
    }
  });

  test("under umask 002, hands claude an eval plugin that no group or other user can write", async () => {
    const before = process.umask(0o002);
    try {
      const root = await makeRunRepo({ [capture]: {} });
      await chmod(join(root, ".claude/skills/wiki-capture/SKILL.md"), 0o664);
      const result = await run(root, ["--case", "wiki-capture/report"]);
      assert.equal(result.exitCode, 0, result.stderr);
      assert.equal((await calls(root)).length, 2);
      assert.equal(
        await readFile(join(root, "claude-writable.log"), "utf8"),
        "",
      );
    } finally {
      process.umask(before);
    }
  });
});

type Entry = {
  story: number;
  part: string | null;
  class: string;
  clause: number;
};

function classed(story: number, cls = "test", part: string | null = null) {
  return { story, part, class: cls, clause: cls === "test" ? 1 : 4 };
}

function storiesUpTo(count: number): Entry[] {
  return Array.from({ length: count }, (_, i) => classed(i + 1));
}

function runsDisagreeingOn(count: number, disagreeing: number): Entry[][] {
  const odd = storiesUpTo(count).map((e) =>
    e.story <= disagreeing ? classed(e.story, "eval-only") : e,
  );
  return [1, 2, 3, 4].map(() => storiesUpTo(count)).concat([odd]);
}

function specWithStories(count: number): string {
  const stories = storiesUpTo(count).map((e) => `${e.story}. As a user.\n`);
  return `# A spec\n\nUser Stories\n\n## User Stories\n\n- As a note.\n\n${stories.join("")}`;
}

function evalOnlyRow(story: number, part?: string) {
  return {
    story,
    ...(part === undefined ? {} : { part }),
    class: "eval-only",
    clause: 4,
    tests: [],
    deletion: "It going",
    mutation: null,
    evalCase: null,
  };
}

function superseded(row: ReturnType<typeof evalOnlyRow>) {
  return {
    ...row,
    supersededBy: {
      issue: "https://github.com/rehbeinjarrod/scorpion/issues/100",
      story: 1,
    },
  };
}

async function makePassKRunRepo(
  result: Canned,
  files: Record<string, string | null> = {},
): Promise<string> {
  return makeRunRepo(
    { [passK]: result },
    {
      ...passKFiles,
      "evals/ledger.json": ledger(
        Object.fromEntries([...runCases, passK].map((path) => [path, null])),
      ),
      ...files,
    },
  );
}

const passKScope = ["--case", "classify-stories/*"];

const mixedRuns = [failedRun, [], failedRun, [], []];

async function makeRunBranch(
  files: Record<string, string | null> = {},
): Promise<string> {
  return withFakeClaude(
    await makeBranch(files),
    Object.fromEntries(allCases.map((path) => [path, {}])),
  );
}

async function runSince(root: string, args: string[] = [], ref = "main") {
  const tempFolder = await makeTempFolder("evals-run-base");
  const result = await run(
    root,
    ["--stale", "--base", ref, ...args],
    {},
    tempFolder,
  );
  assert.deepEqual(await readdir(tempFolder), [], "a folder was left");
  return result;
}

async function casesRun(root: string): Promise<string[]> {
  return (await calls(root)).map(
    (call) =>
      `evals/cases/${ranTarget(call).split("/").slice(-3, -1).join("/")}`,
  );
}

const editedGuards = {
  [`${guards}/prompt.md`]: "Edit the wiki another way.\n",
};

describe("evals run --stale --base", () => {
  test("runs the canary, then only the stale cases the diff changed, and records their results", async () => {
    const root = await makeRunBranch(editedAnswer);
    await write(root, { "evals/fixtures/wiki/index.md": "# New index\n" });
    const captureHash = await hashOf(root, capture);
    const before = await ledgerCases(root);
    const result = await runSince(root);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(await casesRun(root), [canary, capture]);
    assert.deepEqual(JSON.parse(result.stdout), {
      recorded: [
        { case: canary, score: 1 },
        { case: capture, score: 1 },
      ],
      regressed: [],
      rerun: [],
    });
    const after = await ledgerCases(root);
    assert.deepEqual(after[capture], {
      ...entry(captureHash),
      costUsd: 0.5,
      date: localDate(),
    });
    assert.deepEqual(after[answer], before[answer]);
    assert.deepEqual(
      (await stale(root)).map((c) => c.case),
      [answer],
    );
  });

  test("runs the canary first and once, whichever list it is in", async () => {
    const editedCanary = `${baseFiles[`${canary}/case.yaml`]}\n# Edited\n`;
    const staleCanary = { [`${canary}/case.yaml`]: editedCanary };
    const changed = await makeRunBranch();
    await write(changed, { ...staleCanary, ...editedAnswer });
    const other = await makeRunBranch(staleCanary);
    await write(other, editedAnswer);
    for (const [root, list] of [
      [changed, "changed"],
      [other, "other"],
    ] as const) {
      const split = await splitSince(root);
      assert.ok(split[list].includes(canary), list);
      const result = await runSince(root);
      assert.equal(result.exitCode, 0, result.stderr);
      assert.deepEqual(await casesRun(root), [canary, answer], list);
      assert.deepEqual(await stale(root), [], list);
    }
  });

  test("--case, repeated or not, narrows the run to the changed cases it matches", async () => {
    const change = {
      ...editedAnswer,
      ...editedGuards,
      "evals/fixtures/wiki/index.md": "# New index\n",
    };
    const root = await makeRunBranch();
    await write(root, change);
    const one = await runSince(root, ["--case", "wiki-query/*"]);
    assert.equal(one.exitCode, 0, one.stderr);
    assert.deepEqual(await casesRun(root), [canary, answer]);

    const repeated = await makeRunBranch();
    await write(repeated, change);
    const two = await runSince(repeated, [
      "--case",
      "wiki-query/*",
      "--case",
      "wiki-capture/*",
    ]);
    assert.equal(two.exitCode, 0, two.stderr);
    assert.deepEqual(await casesRun(repeated), [canary, capture, answer]);
  });

  test("runs nothing, not even the canary, when the diff changed no stale case the scope matches", async () => {
    const root = await makeRunBranch(editedAnswer);
    const before = await readFile(join(root, "evals/ledger.json"), "utf8");
    const nothingChanged = await runSince(root);
    await write(root, { "evals/fixtures/wiki/index.md": "# New index\n" });
    const narrowedAway = await runSince(root, ["--case", "wiki-query/*"]);
    for (const result of [nothingChanged, narrowedAway]) {
      assert.equal(result.exitCode, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout), {
        recorded: [],
        regressed: [],
        rerun: [],
      });
    }
    assert.deepEqual(await calls(root), []);
    assert.equal(
      await readFile(join(root, "evals/ledger.json"), "utf8"),
      before,
    );
  });

  test("exits 2 and says why, running nothing, when the comparison can't be made", async () => {
    const root = await makeRunBranch();
    await write(root, editedAnswer);
    const badRef = await runSince(root, [], "origin/nope");
    assert.equal(badRef.exitCode, 2);
    assert.equal(badRef.stdout, "");
    assert.match(
      badRef.stderr,
      /^Can't compare with origin\/nope: found no merge base/,
    );
    assert.deepEqual(await calls(root), []);

    const unreadable = await makeRunBranch({ "evals/ledger.json": null });
    await write(unreadable, {
      "evals/ledger.json": ledger(
        Object.fromEntries(allCases.map((path) => [path, null])),
      ),
    });
    const badBase = await runSince(unreadable);
    assert.equal(badBase.exitCode, 2);
    assert.equal(badBase.stdout, "");
    assert.match(
      badBase.stderr,
      /at the merge base .* can't be built:\nevals\/ledger\.json: is missing/,
    );
    assert.deepEqual(await calls(unreadable), []);
  });

  test("without --stale, or with no ref, prints its usage, exits 2 and runs nothing", async () => {
    const root = await makeRunBranch();
    await write(root, editedAnswer);
    for (const args of [
      ["--base", "main"],
      ["--base", "main", "--case", "wiki-query/*"],
      ["--base", "main", "--all"],
      ["--base", "main", "--all", "--stale"],
      ["--stale", "--base"],
    ]) {
      const result = await run(root, args);
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "", args.join(" "));
      assert.match(result.stderr, /^Usage: evals/, args.join(" "));
    }
    assert.deepEqual(await calls(root), []);
  });

  test("says in its help that --base runs only the cases stale --base lists as changed", async () => {
    const help = await runEvals({ args: ["--help"], repoRoot: "/nowhere" });
    const text = help.stdout.replace(/\s+/g, " ");
    assert.match(text, /run \(--stale \[--base <ref>\] \[--case <glob>\] \|/);
    assert.match(
      text,
      /With --stale, --base <ref> runs only the cases stale --base <ref> lists as changed, and none it lists as other\./,
    );
    assert.match(
      text,
      /Exits 2, saying why, when [^.]*the comparison with --base's <ref> can't be made/,
    );
  });
});

describe("evals run on a pass-k case", () => {
  test("scores its story agreement from the entries each of its 5 runs left in its workspace, in one call with --runs 5 and no extra runs, and records the agreement and a verdict of pass at 0.9 or more", async () => {
    for (const [disagreeing, agreement, verdict] of [
      [0, 1, "pass"],
      [1, 0.9, "pass"],
      [2, 0.8, "fail"],
    ] as const) {
      const root = await makePassKRunRepo({
        entries: runsDisagreeingOn(10, disagreeing),
        graders: mixedRuns,
        score: 0.6,
      });
      const hash = await hashOf(root, passK);
      const result = await run(root, passKScope);
      assert.equal(result.exitCode, 0, result.stderr);
      const made = await calls(root);
      assert.equal(made.length, 2, String(agreement));
      assert.match(
        made[1] ?? "",
        / --max-cost-usd 50 .* --keep-temp --runs 5 /,
      );
      assert.deepEqual((await ledgerCases(root))[passK], {
        ...entry(hash),
        runs: 5,
        passes: 3,
        verdict,
        agreement,
        score: 0.6,
        costUsd: 0.5,
        date: localDate(),
      });
      const printed = JSON.parse(result.stdout);
      assert.deepEqual(
        printed.recorded.map((r: { case: string }) => r.case),
        [canary, passK],
      );
      assert.deepEqual(
        printed.regressed,
        verdict === "fail"
          ? [{ case: passK, passes: 3, runs: 5, agreement }]
          : [],
      );
      assert.equal(printed.agreement[0].storyAgreement, agreement);
    }
  });

  test("counts a story missing from any run, or classed into other parts, as disagreeing", async () => {
    const runs = runsDisagreeingOn(10, 0);
    runs[2] = storiesUpTo(9);
    runs[3] = storiesUpTo(10).flatMap((e) =>
      e.story === 4 ? [classed(4, "test", "a"), classed(4, "test", "b")] : [e],
    );
    const root = await makePassKRunRepo({ entries: runs });
    const result = await run(root, passKScope);
    assert.equal(result.exitCode, 0, result.stderr);
    const recorded = (await ledgerCases(root))[passK] as Record<
      string,
      unknown
    >;
    assert.equal(recorded.agreement, 0.8);
    assert.equal(recorded.verdict, "fail");
  });

  test("counts a story of the declared spec that every run omits as disagreeing, and one the spec doesn't list by its runs", async () => {
    for (const [declared, runs, agreement, verdict] of [
      [10, runsDisagreeingOn(9, 0), 0.9, "pass"],
      [10, runsDisagreeingOn(8, 0), 0.8, "fail"],
      [4, runsDisagreeingOn(5, 1), 0.8, "fail"],
    ] as const) {
      const root = await makePassKRunRepo(
        { entries: [...runs] },
        { "docs/specs/a-spec.md": specWithStories(declared) },
      );
      const result = await run(root, passKScope);
      assert.equal(result.exitCode, 0, result.stderr);
      const recorded = (await ledgerCases(root))[passK] as {
        agreement: number;
        verdict: string;
      };
      assert.equal(recorded.agreement, agreement);
      assert.equal(recorded.verdict, verdict);
    }
  });

  test("lists the case to rerun and records nothing for it when a run's entries file is missing or malformed, and exits 1", async () => {
    for (const [left, reason] of [
      [null, /^run 4 left no readable entries\.json: ENOENT/],
      ["not json", /^run 4's entries\.json is malformed: /],
      ["[]", /^run 4's entries\.json is malformed: /],
      [
        JSON.stringify([{ story: 1, part: null, class: "test" }]),
        /^run 4's entries\.json is malformed: /,
      ],
      [
        JSON.stringify([{ ...classed(1), class: "unit" }]),
        /^run 4's entries\.json is malformed: /,
      ],
      [
        JSON.stringify([{ ...classed(1), part: "" }]),
        /^run 4's entries\.json is malformed: /,
      ],
    ] as const) {
      const runs: unknown[] = runsDisagreeingOn(3, 0);
      runs[3] = left;
      const root = await makePassKRunRepo({ entries: runs });
      const result = await run(root, passKScope);
      assert.equal(result.exitCode, 1, String(left));
      assert.equal((await ledgerCases(root))[passK], null);
      const printed = JSON.parse(result.stdout);
      assert.deepEqual(printed.regressed, []);
      assert.equal(printed.agreement, undefined);
      assert.equal(printed.rerun.length, 1);
      assert.equal(printed.rerun[0].case, passK);
      assert.match(printed.rerun[0].reason, reason);
    }
  });

  test("lists the case to rerun, saying the harness lost the workspace rather than that the run left no file, when a run's trace is missing or outside its TMPDIR", async () => {
    for (const [tracePaths, reason] of [
      [
        [null],
        /^run 1's result names no trace, so its workspace can't be found$/,
      ],
      [
        [undefined, "/nowhere/claude-eval-k2/out/trace.jsonl"],
        /^run 2's kept folder \/nowhere\/claude-eval-k2 can't be found: /,
      ],
      [
        [undefined, undefined, "@TMPDIR@/../claude-eval-k3/out/trace.jsonl"],
        /^run 3's kept folder .* can't be found: /,
      ],
      [
        [undefined, undefined, "@TMPDIR@/out/trace.jsonl"],
        /^run 3's trace .* isn't in the TMPDIR claude was given, so its workspace can't be found$/,
      ],
      [
        [undefined, undefined, "@TMPDIR@/../out/trace.jsonl"],
        /^run 3's trace .* isn't in the TMPDIR claude was given, so its workspace can't be found$/,
      ],
    ] as const) {
      const root = await makePassKRunRepo({
        entries: runsDisagreeingOn(3, 0),
        tracePaths: [...tracePaths] as (string | null)[],
      });
      const result = await run(root, passKScope);
      assert.equal(result.exitCode, 1, result.stderr);
      assert.equal((await ledgerCases(root))[passK], null);
      const [listed] = JSON.parse(result.stdout).rerun;
      assert.match(listed.reason, reason);
    }
  });

  test("counts a story as agreeing when its runs differ only in a clause", async () => {
    const classing = [
      classed(1),
      classed(2, "test", "a"),
      classed(2, "eval-only", "b"),
    ];
    const otherClauses = classing.map((e) => ({ ...e, clause: 2 }));
    const root = await makePassKRunRepo({
      entries: [classing, classing, classing, classing, otherClauses],
    });
    const result = await run(root, passKScope);
    assert.equal(result.exitCode, 0, result.stderr);
    const recorded = (await ledgerCases(root))[passK] as { agreement: number };
    assert.equal(recorded.agreement, 1);
  });

  test("counts a story as agreeing whatever order a run lists its parts in, and as disagreeing when only its part labels differ", async () => {
    const split = [classed(1, "test", "a"), classed(1, "test", "b")];
    const flipped = [classed(1, "test", "b"), classed(1, "test", "a")];
    const relabelled = [classed(1, "test", "a"), classed(1, "test", "c")];
    for (const [odd, agreement] of [
      [flipped, 1],
      [relabelled, 0],
      [[classed(1, "test", "a")], 0],
    ] as const) {
      const root = await makePassKRunRepo({
        entries: [split, split, split, split, odd],
      });
      const result = await run(root, passKScope);
      assert.equal(result.exitCode, 0, result.stderr);
      const recorded = (await ledgerCases(root))[passK] as {
        agreement: number;
      };
      assert.equal(recorded.agreement, agreement, JSON.stringify(odd));
    }
  });

  test("lists the case to rerun, with the CLI's reason alone, when a run ends on an error", async () => {
    const root = await makePassKRunRepo(
      { entries: runsDisagreeingOn(3, 0), error: "usage limit" },
      { "claude-results/classify-stories__classes-a-spec.stderr": "\n" },
    );
    const result = await run(root, passKScope);
    assert.equal(result.exitCode, 1, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout).rerun, [
      { case: passK, reason: "a run ended on an error: usage limit" },
    ]);
  });

  test("lists the case to rerun and records nothing for it when its call made other than 5 runs", async () => {
    const root = await makePassKRunRepo({
      entries: runsDisagreeingOn(3, 0).slice(2),
    });
    const result = await run(root, passKScope);
    assert.equal(result.exitCode, 1, result.stderr);
    assert.equal((await ledgerCases(root))[passK], null);
    assert.deepEqual(JSON.parse(result.stdout).rerun, [
      { case: passK, reason: "it ran 3 times, but a pass-k case makes 5" },
    ]);
  });

  test("lists the case to rerun, scoring no agreement, when a file it lays is edited, or its spec deleted, while it runs or waits", async () => {
    const editSpec = "echo edited >> docs/specs/a-spec.md\n";
    const deleteSpec = "rm docs/specs/a-spec.md\n";
    for (const [whileRunning, whileWaiting] of [
      [editSpec, "true\n"],
      [deleteSpec, "true\n"],
      ["true\n", deleteSpec],
    ] as const) {
      const root = await makePassKRunRepo({
        entries: runsDisagreeingOn(3, 0),
        whileRunning,
      });
      await write(root, {
        "claude-results/canary__bash-works.sh": whileWaiting,
      });
      const result = await run(root, passKScope);
      assert.equal(result.exitCode, 1, result.stderr);
      assert.equal((await ledgerCases(root))[passK], null);
      const { recorded, rerun, agreement } = JSON.parse(result.stdout);
      assert.deepEqual(recorded, [{ case: canary, score: 1 }]);
      assert.equal(rerun[0].case, passK);
      assert.match(rerun[0].reason, /^its case environment changed/);
      assert.equal(agreement, undefined);
    }
  });

  test("reports its agreement with the committed story ledger of the spec it declares, story by story, without recording it or changing the exit code, with --no-record too", async () => {
    const row = (story: number, cls: string, part?: string) => ({
      story,
      ...(part ? { part } : {}),
      class: cls,
      clause: cls === "done" ? 0 : 4,
      tests: [],
      deletion: "It going",
      mutation: null,
      evalCase: null,
    });
    const specLedgerRows = [
      row(1, "test"),
      row(2, "test", "a"),
      row(2, "eval-only", "b"),
      row(3, "done"),
      row(4, "test"),
      {
        ...row(6, "eval-only"),
        supersededBy: {
          issue: "https://github.com/rehbeinjarrod/scorpion/issues/100",
          story: 1,
        },
      },
      row(7, "eval-only"),
    ];
    const committed = JSON.stringify({
      issue: "https://github.com/rehbeinjarrod/scorpion/issues/99",
      rows: specLedgerRows.map((r) =>
        r.class === "test"
          ? {
              ...r,
              clause: 1,
              tests: [{ file: "tests/a.test.ts", name: "it holds" }],
              mutation: [{ file: "src/a.ts", text: "a", replacement: "b" }],
            }
          : r,
      ),
    });
    const consensus = [
      classed(1),
      classed(2, "test", "a"),
      classed(2, "eval-only", "b"),
      classed(3),
      classed(4),
      classed(5),
      classed(9),
    ];
    const odd = consensus.map((e) =>
      e.story === 4 ? classed(4, "eval-only") : e,
    );
    const runs = [consensus, consensus, consensus, consensus, odd];
    const expected = {
      case: passK,
      storyAgreement: 5 / 6,
      ledger: {
        path: "docs/specs/a-spec.ledger.json",
        agreement: 2 / 7,
        mismatches: [
          {
            story: 3,
            consensus: [{ part: null, class: "test" }],
            ledger: [{ part: null, class: "done" }],
          },
          {
            story: 4,
            consensus: null,
            ledger: [{ part: null, class: "test" }],
          },
          { story: 5, consensus: [{ part: null, class: "test" }], ledger: [] },
          {
            story: 7,
            consensus: null,
            ledger: [{ part: null, class: "eval-only" }],
          },
          { story: 9, consensus: [{ part: null, class: "test" }], ledger: [] },
        ],
      },
    };
    for (const args of [passKScope, [...passKScope, "--no-record"]]) {
      const root = await makePassKRunRepo(
        { entries: runs },
        { "docs/specs/a-spec.ledger.json": committed },
      );
      assert.deepEqual(await check(root).then((c) => c.parsed.findings), []);
      const result = await run(root, args);
      assert.equal(result.exitCode, 0, result.stderr);
      assert.deepEqual(JSON.parse(result.stdout).agreement, [expected]);
      assert.equal(
        await readFile(join(root, "docs/specs/a-spec.ledger.json"), "utf8"),
        committed,
      );
      const recorded = (await ledgerCases(root))[passK];
      assert.equal(JSON.stringify(recorded ?? {}).includes("ledger"), false);
    }
  });

  test("leaves a story superseded in whole or part out of its agreement with the story ledger, even when its runs disagree on it", async () => {
    const live = classed(1, "eval-only");
    const old = classed(2);
    const split = [classed(3, "test", "a"), classed(3, "eval-only", "b")];
    const splitOtherwise = [classed(3, "done", "a"), split[1]];
    const oldRow = superseded(evalOnlyRow(2));
    const rows = [
      evalOnlyRow(1),
      oldRow,
      superseded(evalOnlyRow(3, "a")),
      evalOnlyRow(3, "b"),
    ];
    const agreeing = [live, old, ...split];
    const disagreeing = [live, old, ...splitOtherwise];
    const wrong = [classed(1), old, ...split];
    const mismatch = {
      story: 1,
      consensus: [{ part: null, class: "test" }],
      ledger: [{ part: null, class: "eval-only" }],
    };
    for (const [odd, usual, committed, agreement, mismatches] of [
      [agreeing, agreeing, rows, 1, []],
      [disagreeing, agreeing, rows, 1, []],
      [wrong, wrong, rows, 0, [mismatch]],
      [[old], [old], [oldRow], 1, []],
    ] as const) {
      const root = await makePassKRunRepo(
        { entries: [odd, usual, usual, usual, usual] },
        {
          "docs/specs/a-spec.ledger.json": JSON.stringify({
            issue: "https://github.com/rehbeinjarrod/scorpion/issues/99",
            rows: committed,
          }),
        },
      );
      const result = await run(root, passKScope);
      assert.equal(result.exitCode, 0, result.stderr);
      const [reported] = JSON.parse(result.stdout).agreement;
      assert.deepEqual(reported.ledger, {
        path: "docs/specs/a-spec.ledger.json",
        agreement,
        mismatches,
      });
    }
  });

  test("reports a story ledger it can't read in place of its agreement with it", async () => {
    const root = await makePassKRunRepo(
      { entries: runsDisagreeingOn(3, 0) },
      { "docs/specs/a-spec.ledger.json": "{}" },
    );
    const result = await run(root, passKScope);
    assert.equal(result.exitCode, 0, result.stderr);
    const [reported] = JSON.parse(result.stdout).agreement;
    assert.equal(reported.storyAgreement, 1);
    assert.equal(reported.ledger.path, "docs/specs/a-spec.ledger.json");
    assert.equal(reported.ledger.agreement, undefined);
    assert.match(reported.ledger.unreadable, /./);
  });

  test("on GitHub Actions, prints a warning annotation for a regressed pass-k case, naming its agreement", async () => {
    const root = await makePassKRunRepo({ entries: runsDisagreeingOn(10, 2) });
    const result = await run(root, passKScope, {
      GITHUB_ACTIONS: "true",
      GITHUB_SERVER_URL: "https://github.com",
      GITHUB_REPOSITORY: "rehbeinjarrod/scorpion",
      GITHUB_RUN_ID: "123",
    });
    assert.equal(result.exitCode, 0, result.stderr);
    assert.equal(
      result.stderr,
      `::warning title=Eval regression::${passK} had a story agreement of 0.8, below 0.9\n`,
    );
  });

  test("gives the same story agreement and verdict whatever order its runs come in", async () => {
    const root = await makePassKRunRepo({ entries: runsDisagreeingOn(3, 0) });
    const scored = async (runs: Entry[][]) => {
      await layKept(root, passK, runs);
      const result = await run(root, passKScope);
      assert.equal(result.exitCode, 0, result.stderr);
      const { agreement, verdict } = (await ledgerCases(root))[passK] as {
        agreement: number;
        verdict: string;
      };
      return { agreement, verdict };
    };
    const story = (n: number) =>
      fc.oneof(
        fc.constant([] as Entry[]),
        fc.constantFrom("test", "eval-only").map((cls) => [classed(n, cls)]),
        fc.constant([classed(n, "test", "a"), classed(n, "eval-only", "b")]),
      );
    const oneRun = fc
      .tuple(story(1), story(2), story(3), story(4))
      .map((stories) => stories.flat())
      .filter((entries) => entries.length > 0);
    const runs = fc.array(oneRun, { minLength: 5, maxLength: 5 });
    await fc.assert(
      fc.asyncProperty(
        runs.chain((r) =>
          fc.tuple(
            fc.constant(r),
            fc.shuffledSubarray(r, { minLength: 5, maxLength: 5 }),
          ),
        ),
        async ([runs, reordered]) => {
          assert.deepEqual(await scored(reordered), await scored(runs));
        },
      ),
      { seed: 608, numRuns: 10 },
    );
  });
});

describe("the canary case", () => {
  const committed = "evals/cases/canary/bash-works";

  test("is committed, tagged canary with no story or spec tag, and grades Bash running the wiki's lint and writing a file", async () => {
    const caseYaml = parse(
      await readFile(join(repoRoot, committed, "case.yaml"), "utf8"),
    );
    assert.deepEqual(caseYaml.tags, ["canary"]);
    assert.equal(caseYaml.runs, 1);
    assert.match(caseYaml.execution.prompt, /npm run wiki -- lint/);
    const graders = await Promise.all(
      (await readdir(join(repoRoot, committed, "graders"))).map(
        async (file) => {
          const read = readFrontMatter(
            await readFile(join(repoRoot, committed, "graders", file), "utf8"),
          );
          assert.ok(read.ok, file);
          return read.data as Record<string, unknown>;
        },
      ),
    );
    assert.ok(graders.some((g) => g.type === "file_exists"));
    assert.ok(graders.some((g) => g.type === "regex" && g.target === "trace"));
    assert.ok(!graders.some((g) => /npm run wiki/.test(String(g.input_match))));
    const ledgerJson = JSON.parse(
      await readFile(join(repoRoot, "evals/ledger.json"), "utf8"),
    );
    assert.ok(Object.hasOwn(ledgerJson.cases, committed));
  });

  test("passes a trace in which npm run wiki -- lint printed its findings, and fails one in which npm wasn't found", async () => {
    const read = readFrontMatter(
      await readFile(
        join(repoRoot, committed, "graders/lint-printed-findings.md"),
        "utf8",
      ),
    );
    assert.ok(read.ok);
    const grader = read.data as Record<string, string>;
    assert.equal(grader.type, "regex");
    assert.equal(grader.target, "trace");
    const pattern = new RegExp(grader.pattern ?? "", grader.flags);
    const asked = JSON.stringify({
      type: "assistant",
      message: {
        content: [
          {
            type: "tool_use",
            name: "Bash",
            input: { command: "npm run wiki -- lint" },
          },
        ],
      },
    });
    const answered = (content: string, isError: boolean) =>
      JSON.stringify({
        type: "user",
        message: {
          content: [{ type: "tool_result", content, is_error: isError }],
        },
      });
    const ran = answered(
      '/bin/bash: home/.bashrc: Permission denied\n\n> wiki\n> node scripts/wiki.ts lint\n\n{\n  "findings": []\n}',
      false,
    );
    const notFound = answered(
      "Exit code 127\n/bin/bash: home/.bashrc: Permission denied\n/bin/bash: line 1: npm: command not found",
      true,
    );
    assert.match(`${asked}\n${ran}\n`, pattern);
    assert.doesNotMatch(`${asked}\n${notFound}\n`, pattern);
    const claimed = JSON.stringify({
      type: "assistant",
      message: {
        content: [{ type: "text", text: 'Lint printed {"findings": []}.' }],
      },
    });
    assert.doesNotMatch(`${asked}\n${notFound}\n${claimed}\n`, pattern);
  });

  test("its scaffold script, run from the generated eval plugin, lays a workspace on which npm run wiki -- lint passes", async () => {
    const root = await makeTempFolder("evals-canary");
    git(root, "init", "--quiet");
    const paths = [
      "package.json",
      "scripts",
      "src",
      "evals/fixtures/wiki",
      ".claude",
      committed,
    ];
    for (const file of git(
      repoRoot,
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      "--",
      ...paths,
    )
      .split("\0")
      .filter(Boolean))
      await write(root, {
        [file]: await readFile(join(repoRoot, file), "utf8"),
      });
    await write(root, {
      "evals/ledger.json": ledger({ [committed]: null }),
    });
    await withFakeClaude(root, { [committed]: {} });
    for (const name of await readdir(join(repoRoot, "node_modules")))
      if (!name.startsWith("."))
        await symlink(
          join(repoRoot, "node_modules", name),
          join(root, "node_modules", name),
        );
    await pluginOf(root, committed);
    const workspace = await makeTempFolder("evals-canary-workspace");
    const scaffolded = spawnSync(
      "bash",
      [join(root, evalPlugin, "evals/canary/bash-works/scaffold.sh")],
      { cwd: workspace, env, encoding: "utf8" },
    );
    assert.equal(scaffolded.status, 0, scaffolded.stderr);
    const lint = spawnSync("npm", ["run", "--silent", "wiki", "--", "lint"], {
      cwd: workspace,
      env: cleanEnv({ NODE_ENV: "production" }),
      encoding: "utf8",
    });
    assert.equal(lint.status, 0, `${lint.stdout}${lint.stderr}`);
  });
});

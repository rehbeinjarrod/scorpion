import assert from "node:assert/strict";
import { existsSync, globSync, readFileSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import type { Nodes } from "mdast";
import { readFrontMatter } from "../src/markdown/front-matter.ts";
import { parseMarkdown, readOutline } from "../src/markdown/parse.ts";
import { feature } from "../src/schemas/feature.ts";
import { storyLedger } from "../src/schemas/ledger.ts";
import { readTestFile } from "../src/specs/test-file.ts";
import { findEntryPoints } from "./helpers/entry-points.ts";
import { hasTest } from "./helpers/has-test.ts";
import { bullet, section } from "./helpers/markdown.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

const featuresFolder = "docs/guides/reference/features";

const headings = ["What you get", "How to use it", "What you should see"];

function nodesIn(node: Nodes): Nodes[] {
  return [node, ...("children" in node ? node.children.flatMap(nodesIn) : [])];
}

function proseName(entryPoint: string): string {
  return entryPoint.endsWith("/SKILL.md")
    ? basename(dirname(entryPoint))
    : entryPoint;
}

function checkFeatureMap(root: string): string[] {
  const problems: string[] = [];
  const entryPoints = findEntryPoints(root);
  const homes = new Map<string, string[]>(entryPoints.map((e) => [e, []]));
  const bodies = new Map<string, string>();

  for (const file of globSync("*.md", {
    cwd: join(root, featuresFolder),
  }).sort()) {
    const read = readFrontMatter(
      readFileSync(join(root, featuresFolder, file), "utf8"),
    );
    assert.ok(read.ok, file);
    const { "entry-points": listed, tests } = feature.parse(read.data);
    bodies.set(file, read.body);
    for (const entryPoint of listed) {
      const home = homes.get(entryPoint);
      if (home) home.push(file);
      else problems.push(`${file}: no entry point "${entryPoint}"`);
    }
    for (const { file: testFile, name } of tests) {
      if (!hasTest(join(root, testFile), name))
        problems.push(`${file}: no test "${name}" in ${testFile}`);
    }
  }

  for (const [entryPoint, files] of homes) {
    if (files.length === 0) problems.push(`${entryPoint}: in no feature`);
    if (files.length > 1)
      problems.push(`${entryPoint}: listed in ${files.join(" and ")}`);
  }

  for (const [file, body] of bodies) {
    const outline = readOutline(body);
    const found = outline.headings.filter(({ depth }) => depth === 2);
    if (found.map(({ text }) => text).join() !== headings.join())
      problems.push(`${file}: its sections aren't ${headings.join(", ")}`);
    const links = new Set(outline.links.map(({ url }) => url));
    const named = nodesIn(parseMarkdown(body)).flatMap((node) =>
      node.type === "inlineCode" || node.type === "code"
        ? [node.value.replace(/^\//, "")]
        : [],
    );
    for (const [entryPoint, [home]] of homes) {
      if (home === undefined || home === file || links.has(home)) continue;
      const name = proseName(entryPoint);
      if (named.some((text) => text === name || text.startsWith(`${name} `)))
        problems.push(`${file}: names ${name} without a link to ${home}`);
    }
  }
  return problems;
}

function testsListedIn(file: string) {
  const front = readFrontMatter(
    readFileSync(join(repoRoot, featuresFolder, file), "utf8"),
  );
  assert.ok(front.ok, file);
  return feature.parse(front.data).tests;
}

function featureFile(
  entryPoints: string[],
  { test: name = "it works", file = "tests/a.test.ts", prose = "Text." } = {},
): string {
  const data = {
    type: "feature",
    status: "current",
    date: "2026-12-08",
    tags: ["feature"],
    "entry-points": entryPoints,
    tests: [{ file, name }],
  };
  return [
    `---\n${JSON.stringify(data)}\n---\n# A feature`,
    ...headings.map((heading) => `## ${heading}\n\n${prose}`),
  ].join("\n\n");
}

const script = (command: string) =>
  `import { run } from "../src/${command}/cli.ts";\n`;

const cli = (...lines: string[]) =>
  `export async function runIt(input) {\n  ${lines.join("\n  ")}\n}\n`;

const hook = (command: string) => ({ hooks: [{ type: "command", command }] });

const definitions: Record<string, string> = {
  "package.json": JSON.stringify({
    scripts: {
      prepare: "true",
      test: "node --test",
      lint: "biome check .",
      build: "node scripts/build.ts",
      wiki: "node --no-warnings scripts/wiki.ts",
      check: "node scripts/check.ts",
      temp: "node scripts/temp.ts",
      mutate: "node scripts/mutate.ts",
    },
  }),
  "scripts/build.ts": "build();\n",
  "scripts/wiki.ts": script("wiki"),
  "scripts/check.ts": script("check"),
  "scripts/temp.ts": script("temp"),
  "scripts/mutate.ts": script("mutate"),
  "src/wiki/cli.ts": cli(
    "const [command, ...rest] = input.args;",
    'switch (command) { case "lint": return lint(rest);',
    'case "move": return move(rest); }',
  ),
  "src/check/cli.ts": cli(
    "const [first, second, ...rest] = input.args;",
    "if (first === undefined) return check();",
    'if (first === "hook" && second === "stop") return stop();',
  ),
  "src/temp/cli.ts": cli('if (input.args[0] !== "sweep") return usage;'),
  "src/mutate/cli.ts": cli("parseArgs({ args: [...input.args] });"),
  ".claude/settings.json": JSON.stringify({
    hooks: {
      Stop: [
        hook('cd "$CLAUDE_PROJECT_DIR" && node scripts/check.ts hook stop'),
        hook('cd "$CLAUDE_PROJECT_DIR" && node scripts/check.ts hook stop'),
      ],
    },
  }),
  "plugin/hooks/hooks.json": JSON.stringify({
    hooks: { SessionStart: [hook("sh start.sh")] },
  }),
  "plugin/.claude-plugin/plugin.json": JSON.stringify({
    name: "a-plugin",
    hooks: { SessionEnd: [hook("sh end.sh")] },
  }),
  ".githooks/pre-push": "#!/bin/sh\n",
  ".claude/skills/pr/SKILL.md": "# PR\n",
  "plugin/skills/ask/SKILL.md": "# Ask\n",
  "tests/a.test.ts": 'test("it works", () => {});\n',
};

const checkEntryPoints = [
  ".claude/settings.json Stop node scripts/check.ts hook stop",
  ".githooks/pre-push",
  "npm run check",
  "npm run check -- hook",
  "npm run lint",
  "npm run mutate",
  "npm test",
];

const otherEntryPoints = [
  ".claude/skills/pr/SKILL.md",
  "npm run build",
  "npm run temp -- sweep",
  "npm run wiki -- lint",
  "npm run wiki -- move",
  "plugin/.claude-plugin/plugin.json SessionEnd sh end.sh",
  "plugin/hooks/hooks.json SessionStart sh start.sh",
  "plugin/skills/ask/SKILL.md",
];

async function problemsWith(
  changes: Record<string, string | null> = {},
): Promise<string[]> {
  const root = await makeTempFolder("feature-map");
  const files = {
    ...definitions,
    [`${featuresFolder}/check.md`]: featureFile(checkEntryPoints),
    [`${featuresFolder}/other.md`]: featureFile(otherEntryPoints),
    ...changes,
  };
  for (const [path, content] of Object.entries(files)) {
    const target = join(root, path);
    if (content === null) {
      await rm(target, { force: true });
      continue;
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  return checkFeatureMap(root);
}

describe("the feature map", () => {
  test("every entry point belongs to exactly one feature, and every name in the map exists", () => {
    assert.deepEqual(checkFeatureMap(repoRoot), []);
  });

  test("the review and promote references say objective, not goal", () => {
    const reference = (name: string) =>
      readFileSync(join(repoRoot, featuresFolder, `${name}.md`), "utf8");
    assert.match(
      reference("review-and-refile-the-wiki"),
      /disputed pages, projects with their objectives, and areas/,
    );
    assert.match(
      reference("promote-a-finding"),
      /an offer to archive it when the promote meets its objective\./,
    );
  });

  test("has a file for each of the features the repo started with", () => {
    for (const name of [
      "capture-and-ingest-research",
      "ask-the-research-wiki",
      "keep-the-wiki-sound",
      "review-and-refile-the-wiki",
      "promote-a-finding",
      "review-and-close-a-spec",
      "keep-the-repo-green",
      "raise-a-pr-and-clean-up",
      "build-the-plugin",
    ])
      assert.ok(existsSync(join(repoRoot, featuresFolder, `${name}.md`)), name);
  });

  describe("says how to use each command", () => {
    const howToUse = (name: string) =>
      section(
        readFileSync(join(repoRoot, featuresFolder, `${name}.md`), "utf8"),
        "## How to use it",
      );
    const repoGreen = howToUse("keep-the-repo-green");

    test("says to add --help for a command's usage, which exits 0 and does nothing else", () => {
      assert.match(
        repoGreen,
        /Add `--help` to any command, alone or after a subcommand, .* for its usage\. It prints the usage, exits 0 and does nothing else\./,
      );
    });

    test("says --all runs mutate and specs pinned in full, and no scope or both prints the usage, exits 2 and runs nothing", () => {
      assert.match(
        repoGreen,
        /`npm run mutate -- --all` covers the whole scope instead.* With neither `--base` nor `--all`, or with both, `mutate` prints its usage, exits 2 and runs nothing/,
      );
      assert.match(
        howToUse("review-and-close-a-spec"),
        /`npm run specs -- pinned --all` does it for every ledger.* With none of a ledger, `--base` and `--all`, or more than one, it prints its usage, exits 2 and runs nothing\./,
      );
    });

    test("says evals run --runs <n> --no-record measures each case n times and records nothing, and --runs needs --no-record", () => {
      assert.match(
        howToUse("evaluate-the-skills"),
        /`npm run evals -- run --all --runs <n> --no-record` measures instead of recording: it runs each chosen case n times.* leaves `evals\/ledger\.json` untouched\..* `--runs` needs `--no-record`/,
      );
    });

    test("says evals rehash moves each case's recorded hash, by hand and never in CI", () => {
      assert.match(
        howToUse("evaluate-the-skills"),
        /`npm run evals -- rehash` moves each case's recorded hash from the previous hash function to the current one.* Run it by hand on the PR that changes the hash function, never in CI\./,
      );
    });

    test("says evals stale --base splits the stale cases by the diff since the merge base, and evals run --stale --base runs only the changed ones", () => {
      const evaluate = howToUse("evaluate-the-skills");
      assert.match(
        evaluate,
        /`npm run evals -- stale --base <ref>` splits that list in two.*: the cases changed since `HEAD`'s merge base with the ref, each with what made it stale, and every other stale case\./,
      );
      assert.match(
        evaluate,
        /`--stale --base <ref>` runs only the cases `stale --base <ref>` lists as `changed`, narrowed by any `--case`.* `--base` without `--stale` prints the usage, exits 2 and runs nothing\./,
      );
    });

    test("says specs pinned --base proves the touched rows and lists those settled and left to judge, and that agents run it after an implement", () => {
      const reviewSpec = howToUse("review-and-close-a-spec");
      assert.match(
        reviewSpec,
        /`npm run specs -- pinned --base <ref>` does it for the rows of landed ledgers touched since the merge base, uncommitted work included, and lists each as JSON `judge`, with its causes.* is listed as `settled` instead/,
      );
      assert.match(
        reviewSpec,
        /After an implement, once the code review, `comment-sicko` and `mutate` are answered and the work is committed, an agent runs `npm run specs -- pinned --base origin\/main` and, only when it leaves rows to judge, has one fresh agent call `review-ledger` with them and that command's JSON\. It runs the command again after any later commit, except the ledger agent's own and one that only records eval results, and resumes that agent with any row newly left to judge, or with a new finding\./,
      );
    });

    test("says a hook reminds an agent building a ticket to call finish-build once it has acted on the review", () => {
      assert.match(
        howToUse("review-and-close-a-spec"),
        /When `code-review` loads, called by the agent or typed by you, a hook reminds the agent to call the skill once it has acted on the review, if it is building a ticket\./,
      );
    });

    test("says how to accept a gap with a waiver", () => {
      assert.match(
        howToUse("review-and-close-a-spec"),
        /To accept the gap, close its sub-issue as not planned with a reason: the next run writes a waiver on the story's row, holding your reason and the sub-issue's link, and lists the row from then on\./,
      );
    });

    test("says how to fake a command line by its opening words", () => {
      assert.match(
        howToUse("evaluate-the-skills"),
        /is faked by its \*\*opening words\*\*: a key ending in ` \*`, such as `"pr create \*"`, answers any command line that starts with those whole words\. A command line faked word for word wins over one faked by its opening words, and the longest opening wins among several\./,
      );
    });
  });

  test("says when the Stop hook is silent, what it records and what it does at its limit", () => {
    const seen = (label: string) =>
      bullet(
        readFileSync(
          join(repoRoot, featuresFolder, "keep-the-repo-green.md"),
          "utf8",
        ),
        "## What you should see",
        label,
      );
    assert.match(
      seen("From `npm run check`"),
      /A pass on a clean tree also records the commit, in the checkout's own git folder\. The next pass replaces the record, and a red run on that clean commit removes it\./,
    );
    const hooks = seen("From the hooks");
    assert.match(
      hooks,
      /The hook says nothing and runs nothing when the tree is clean and either has nothing to push or is at the recorded commit/,
    );
    assert.match(
      hooks,
      /It has 300 seconds: after 285 it ends the steps it started and blocks, saying the check timed out and naming the steps that hadn't finished\. It records no pass then, so the next turn checks again\./,
    );
  });

  test("says what evals stale --base prints: the changed cases with their causes, the other stale ones, and when it exits 2", () => {
    const seen = bullet(
      readFileSync(
        join(repoRoot, featuresFolder, "evaluate-the-skills.md"),
        "utf8",
      ),
      "## What you should see",
      "From `stale --base`",
    );
    for (const says of [
      /JSON `changed` and `other`, each a list like `stale`'s, and exit 0\./,
      /`changed` holds the stale cases whose environment differs from the one at the merge base, a case that isn't there included\. Each also has its `causes`, the repo path of each thing that moved: a skill's folder, .* a CLI's entry script, .* the case's own folder; a declared input; `\.claude\/settings\.json` for the wiki's hooks; and `evals\/ledger\.json` or `package\.json` for a pin\. A case that isn't at the merge base has the one cause `new case`\./,
      /`other` holds the rest: cases already stale at the merge base, and cases moved by a package upgrade or by a change to how environments are built/,
      /exits 2, saying why, when the ref doesn't exist, it has no merge base with `HEAD`, or the environments there can't be built\./,
    ])
      assert.match(seen, says);
  });

  test("the evals feature names every test in the --base suites of tests/evals.test.ts", () => {
    const testFile = "tests/evals.test.ts";
    const suites = readFileSync(join(repoRoot, testFile), "utf8")
      .split(/^(?=describe\()/m)
      .filter((suite) =>
        /^describe\("evals (?:stale|run --stale) --base"/.test(suite),
      );
    assert.equal(suites.length, 2, "a --base suite is gone or renamed");
    const pinning = suites.flatMap((suite) => {
      const read = readTestFile(suite);
      assert.ok(read.ok && !read.hasSyntaxErrors, testFile);
      return read.tests.map(({ title }) => title);
    });

    const listed = new Set(
      testsListedIn("evaluate-the-skills.md")
        .filter(({ file }) => file === testFile)
        .map(({ name }) => name),
    );

    assert.deepEqual(
      pinning.filter((title) => !listed.has(title)),
      [],
    );
  });

  test("names every test that pins a story of the spec on what the clean-up skill sweeps", () => {
    const ledger = join(
      repoRoot,
      "docs/specs/close-the-clean-up-skill-s-gaps-in-what-it-sweeps.ledger.json",
    );
    const { rows } = storyLedger.parse(
      JSON.parse(readFileSync(ledger, "utf8")),
    );
    const label = ({ file, name }: { file: string; name: string }) =>
      `${file}: ${name}`;
    const pinning = new Set(rows.flatMap(({ tests }) => tests.map(label)));
    assert.ok(pinning.size > 0, "the ledger names no test");

    const listed = new Set(
      globSync("*.md", { cwd: join(repoRoot, featuresFolder) }).flatMap(
        (file) => testsListedIn(file).map(label),
      ),
    );

    assert.deepEqual(
      [...pinning].filter((test) => !listed.has(test)),
      [],
    );
  });

  test("a complete map of every kind of entry point passes", async () => {
    assert.deepEqual(await problemsWith(), []);
  });

  test("an entry point in no feature fails, whatever its kind", async () => {
    const all = [...checkEntryPoints, ...otherEntryPoints];
    assert.deepEqual(
      (
        await problemsWith({
          [`${featuresFolder}/check.md`]: null,
          [`${featuresFolder}/other.md`]: null,
        })
      ).sort(),
      all.map((entryPoint) => `${entryPoint}: in no feature`).sort(),
    );
  });

  test("a new subcommand fails until a feature lists it", async () => {
    assert.deepEqual(
      await problemsWith({
        "src/temp/cli.ts": cli(
          'if (input.args[0] === "list") return list();',
          'if (input.args[0] !== "sweep") return usage;',
        ),
      }),
      ["npm run temp -- list: in no feature"],
    );
  });

  test("--help is an option, not an entry point", async () => {
    assert.deepEqual(
      await problemsWith({
        "src/temp/cli.ts": cli(
          'if (input.args.includes("--help")) return usage;',
          'if (input.args[0] !== "sweep") return usage;',
        ),
        "src/wiki/cli.ts": cli(
          'if (input.args.includes("--help")) return usage;',
          "const [command, ...rest] = input.args;",
          'switch (command) { case "lint": return lint(rest);',
          'case "move": return move(rest); }',
        ),
      }),
      [],
    );
  });

  test("an entry point in two features, or twice in one, fails", async () => {
    assert.deepEqual(
      await problemsWith({
        [`${featuresFolder}/other.md`]: featureFile([
          ...otherEntryPoints,
          "npm test",
          "npm run build",
        ]),
      }),
      [
        "npm run build: listed in other.md and other.md",
        "npm test: listed in check.md and other.md",
      ],
    );
  });

  test("a file naming an entry point that doesn't exist fails", async () => {
    assert.deepEqual(
      await problemsWith({
        [`${featuresFolder}/other.md`]: featureFile([
          ...otherEntryPoints,
          "npm run wiki",
          "npm run prepare",
        ]),
      }),
      [
        'other.md: no entry point "npm run wiki"',
        'other.md: no entry point "npm run prepare"',
      ],
    );
  });

  test("a file naming a test that doesn't exist fails", async () => {
    assert.deepEqual(
      await problemsWith({
        [`${featuresFolder}/check.md`]: featureFile(checkEntryPoints, {
          test: "gone",
        }),
        [`${featuresFolder}/other.md`]: featureFile(otherEntryPoints, {
          file: "tests/gone.test.ts",
        }),
      }),
      [
        'check.md: no test "gone" in tests/a.test.ts',
        'other.md: no test "it works" in tests/gone.test.ts',
      ],
    );
  });

  test("a file naming another feature's entry point fails until it links that feature", async () => {
    const withProse = (prose: string) =>
      problemsWith({
        [`${featuresFolder}/check.md`]: featureFile(checkEntryPoints, {
          prose,
        }),
      });
    assert.deepEqual(await withProse("Run `npm run wiki -- lint --fix`."), [
      "check.md: names npm run wiki -- lint without a link to other.md",
    ]);
    for (const name of ["pr", "/pr", "/pr 12"]) {
      assert.deepEqual(await withProse(`Use \`${name}\`.`), [
        "check.md: names pr without a link to other.md",
      ]);
    }
    assert.deepEqual(
      await withProse("Use the `pr` skill: see [Other](other.md)."),
      [],
    );
  });

  test("a file without the three sections fails", async () => {
    const text = featureFile(checkEntryPoints);
    assert.deepEqual(
      await problemsWith({
        [`${featuresFolder}/check.md`]: text.replace("## How to use it", ""),
      }),
      [
        "check.md: its sections aren't What you get, How to use it, What you should see",
      ],
    );
  });

  test("a command that hands every argument to Node's test runner has no subcommands", async () => {
    const testRun = (...lines: string[]) =>
      problemsWith({
        "package.json": (definitions["package.json"] ?? "").replace(
          "node --test",
          "node scripts/test.ts",
        ),
        "scripts/test.ts": script("test-run"),
        "src/test-run/cli.ts": cli(
          'if (input.args.includes("--help")) return usage;',
          "if (input.args.length === 0) return usage;",
          ...lines,
          'spawn(process.execPath, ["--test", ...input.args]);',
        ),
      });
    assert.deepEqual(await testRun(), []);
    await assert.rejects(
      testRun("if (known.includes(input.args[0])) return other();"),
      /Can't read the subcommands in src\/test-run\/cli\.ts/,
    );
  });

  test("a command whose subcommands can't be read fails, so none can hide", async () => {
    for (const lines of [
      ["const [command] = input.args;", "return commands[command]();"],
      [
        "const [command] = input.args;",
        'if (command === "lint") return lint();',
        'if (["move", "hook"].includes(command)) return other();',
      ],
      ["const { args } = input;", "const [command] = args;"],
      ["parseArgs({ args: [...input.args], allowPositionals: true });"],
    ]) {
      await assert.rejects(
        problemsWith({ "src/wiki/cli.ts": cli(...lines) }),
        /Can't read the subcommands in src\/wiki\/cli\.ts/,
        lines.join(" "),
      );
    }
    await assert.rejects(
      problemsWith({ "scripts/build.ts": "build(process.argv[2]);\n" }),
      /scripts\/build\.ts reads its arguments/,
    );
  });
});

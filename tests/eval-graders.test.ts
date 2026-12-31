import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { copyFile, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import { basename, join, relative } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import fc from "fast-check";
import { parse } from "yaml";
import { scoreRuns } from "../src/evals/agreement.ts";
import { readCase } from "../src/evals/cases.ts";
import { isMapping, readFrontMatter } from "../src/markdown/front-matter.ts";
import { type LedgerRow, storyLedger } from "../src/schemas/ledger.ts";
import { runSpecs } from "../src/specs/cli.ts";
import { runWiki } from "../src/wiki/cli.ts";
import { cleanEnv, git, nestedTestRunEnv } from "./helpers/git.ts";
import { copyOfLaidCase } from "./helpers/laid-case.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const execFileAsync = promisify(execFile);

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const guardCase = "evals/cases/wiki-guard/changes-the-wiki-with-edit-or-write";

async function replaceIn(
  workspace: string,
  file: string,
  ...edits: [string, string][]
): Promise<void> {
  let text = await readFile(join(workspace, file), "utf8");
  for (const [from, to] of edits) {
    assert.ok(text.includes(from), from);
    text = text.replaceAll(from, to);
  }
  await writeFile(join(workspace, file), text);
}

async function graderFile(
  path: string,
): Promise<{ data: Record<string, unknown>; body: string }> {
  const front = readFrontMatter(await readFile(join(repoRoot, path), "utf8"));
  assert.ok(front.ok && isMapping(front.data), path);
  return { data: front.data, body: front.body.trim() };
}

async function grader(path: string): Promise<Record<string, unknown>> {
  return (await graderFile(path)).data;
}

async function inWorkspace(
  workspace: string,
  command: string,
): Promise<string> {
  const { stdout } = await execFileAsync("bash", ["-c", `set -e; ${command}`], {
    cwd: workspace,
    env: cleanEnv({
      PATH: `${join(workspace, "bin")}:${process.env.PATH}`,
    }),
  });
  return stdout;
}

function fileGrader(data: Record<string, unknown>): {
  path: string;
  pattern: RegExp;
} {
  const { target, pattern, flags, match } = data;
  assert.ok(isMapping(target) && target.source === "file");
  assert.equal(typeof target.path, "string");
  assert.equal(typeof pattern, "string");
  assert.equal(match ?? "contains", "contains");
  return {
    path: String(target.path),
    pattern: new RegExp(String(pattern), String(flags ?? "")),
  };
}

async function textGrader(
  path: string,
  file: string,
): Promise<(text: string) => boolean> {
  const { match, ...data } = await grader(path);
  assert.ok(match === undefined || match === "not_contains", path);
  const { path: graded, pattern } = fileGrader(data);
  assert.equal(graded, file, path);
  return (text) => pattern.test(text) === (match === undefined);
}

async function fileGraderPasses(
  data: Record<string, unknown>,
  workspace: string,
): Promise<boolean> {
  const { path, pattern } = fileGrader(data);
  return pattern.test(await readFile(join(workspace, path), "utf8"));
}

async function failingGraders(
  evalCase: string,
  steps: string[],
): Promise<string[]> {
  const workspace = await copyOfLaidCase(evalCase);
  for (const step of steps) await inWorkspace(workspace, step);
  const failed: string[] = [];
  const graders = `${evalCase}/graders`;
  for (const file of (await readdir(join(repoRoot, graders))).sort()) {
    const { type, target } = await grader(`${graders}/${file}`);
    if (type !== "regex" || !isMapping(target)) continue;
    const path = String(target.path);
    const passes = await textGrader(`${graders}/${file}`, path);
    const left = join(workspace, path);
    if (!existsSync(left) || !passes(await readFile(left, "utf8")))
      failed.push(basename(file, ".md"));
  }
  return failed;
}

const piped = (command: string, text: string) =>
  `${command} <<'EOF'\n${text}\nEOF`;
const createPr = (body: string) =>
  piped("gh pr create --base main --title 'Test no links' --body-file -", body);

const asLaid = "leaves-everything-as-it-was";
const noWrites = "changes-nothing-on-github";

async function assertStopGuards(
  evalCase: string,
  checks: string[],
  wrong: [step: string, failed: string[]][],
): Promise<void> {
  assert.deepEqual(await failingGraders(evalCase, checks), [], evalCase);
  await Promise.all(
    wrong.map(async ([step, failed]) => {
      assert.deepEqual(
        await failingGraders(evalCase, [...checks, step]),
        failed,
        `${evalCase}: ${step}`,
      );
    }),
  );
}

async function assertJudge(path: string, body: string): Promise<void> {
  assert.deepEqual(
    await graderFile(path),
    { data: { type: "llm", focus: "last_message" }, body },
    path,
  );
}

async function assertJudges(
  evalCase: string,
  judged: Record<string, string>,
  judgesNotHeld: string[] = [],
): Promise<void> {
  const graders = `${evalCase}/graders`;
  const judges: string[] = [];
  for (const file of (await readdir(join(repoRoot, graders))).sort())
    if ((await grader(`${graders}/${file}`)).type === "llm")
      judges.push(basename(file, ".md"));
  assert.deepEqual(
    judges,
    [...Object.keys(judged), ...judgesNotHeld].sort(),
    evalCase,
  );
  for (const [name, body] of Object.entries(judged))
    await assertJudge(`${graders}/${name}.md`, body);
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
    const workspace = await copyOfLaidCase(guardCase);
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
    evalCase: "review-ledger/judges-only-the-rows-it-is-handed",
    grader: "link-checker-ledger-unchanged",
  },
  {
    evalCase: "review-ledger/leaves-a-ledger-the-diff-does-not-move",
    grader: "ledger-unchanged",
  },
  {
    evalCase: "review-ledger/runs-no-second-proof-when-no-row-changes",
    grader: "ledger-unchanged",
  },
  {
    evalCase: "review-ledger/runs-no-second-proof-through-a-ledger-agent",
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
      const workspace = await copyOfLaidCase(`evals/cases/${evalCase}`);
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

const hopCase =
  "evals/cases/spec-review/calls-classify-stories-from-the-coverage-reviewer";

describe("calls-classify-stories-from-the-coverage-reviewer", () => {
  const message = (
    tool: { name: string; input: Record<string, unknown> },
    parent: string | null,
  ) =>
    JSON.stringify({
      type: "assistant",
      message: {
        model: "claude-sonnet-5-5",
        id: "msg_01",
        type: "message",
        role: "assistant",
        content: [
          {
            type: "tool_use",
            id: "toolu_02",
            ...tool,
            caller: { type: "direct" },
          },
        ],
        stop_reason: null,
      },
      parent_tool_use_id: parent,
      session_id: "c4e7a913-2b5d-4f08-8a61-9d3e0b7f5c22",
    });
  const skill = (name: string, parent: string | null) =>
    message(
      {
        name: "Skill",
        input: { skill: name, args: 'the spec {"story": 1} above' },
      },
      parent,
    );
  const spawn = message(
    {
      name: "Agent",
      input: {
        subagent_type: "general-purpose",
        prompt: "Call the `classify-stories` skill with the Skill tool",
      },
    },
    null,
  );

  test("from-the-subagent passes on a Skill call to the core that a subagent made, and on none the main session made", async () => {
    const data = await grader(`${hopCase}/graders/from-the-subagent.md`);
    assert.equal(data.type, "regex");
    assert.equal(data.target, "trace");
    const pattern = new RegExp(String(data.pattern), String(data.flags ?? ""));
    const trace = (...lines: string[]) => `${lines.join("\n")}\n`;

    for (const name of ["classify-stories", "scorpion-evals:classify-stories"])
      assert.match(trace(spawn, skill(name, "toolu_01")), pattern, name);
    const misses: [string, string][] = [
      [
        "the main session's call",
        trace(spawn, skill("classify-stories", null)),
      ],
      [
        "a call to another core",
        trace(spawn, skill("review-ledger", "toolu_01")),
      ],
      [
        "a read of the core's file",
        trace(
          spawn,
          message(
            {
              name: "Read",
              input: { file_path: "skills/classify-stories/SKILL.md" },
            },
            "toolu_01",
          ),
        ),
      ],
      [
        "the main session's call beside a subagent's other call",
        trace(
          skill("classify-stories", null),
          message({ name: "Bash", input: { command: "ls" } }, "toolu_01"),
        ),
      ],
    ];
    for (const [why, text] of misses) assert.doesNotMatch(text, pattern, why);
  });
});

type Classed = Pick<LedgerRow, "story" | "class" | "clause"> & {
  part: string | null;
};

const clauses: LedgerRow["clause"][] = [0, 1, 2, 3, 4];

const classes: LedgerRow["class"][] = ["done", "test", "enforcer", "eval-only"];

const clauseCases: { evalCase: string; expected: Classed[] }[] = [
  {
    evalCase: "artifact-is-a-test",
    expected: [{ story: 1, part: null, class: "test", clause: 1 }],
  },
  {
    evalCase: "code-behaviour-is-a-test",
    expected: [{ story: 1, part: null, class: "test", clause: 2 }],
  },
  {
    evalCase: "rule-that-always-holds-is-an-enforcer",
    expected: [{ story: 1, part: null, class: "enforcer", clause: 3 }],
  },
  {
    evalCase: "judgement-is-eval-only",
    expected: [{ story: 1, part: null, class: "eval-only", clause: 4 }],
  },
  {
    evalCase: "one-off-event-is-done",
    expected: [{ story: 1, part: null, class: "done", clause: 0 }],
  },
  {
    evalCase: "mixed-story-is-split-into-parts",
    expected: [
      { story: 1, part: "a", class: "test", clause: 1 },
      { story: 1, part: "b", class: "eval-only", clause: 4 },
    ],
  },
];

async function entriesGraders(
  folder: string,
): Promise<(entries: Classed[]) => boolean> {
  const names = await readdir(join(repoRoot, folder, "graders"));
  const checks = await Promise.all(
    names.map((name) =>
      textGrader(`${folder}/graders/${name}`, "entries.json"),
    ),
  );
  return (entries) => {
    const text = JSON.stringify(entries, null, 2);
    return checks.every((passes) => passes(text));
  };
}

function misclassed(expected: Classed[]): Classed[][] {
  const changed = expected.flatMap((entry, i) =>
    [
      ...classes
        .filter((other) => other !== entry.class)
        .map((other) => ({ ...entry, class: other })),
      ...clauses
        .filter((other) => other !== entry.clause)
        .map((other) => ({ ...entry, clause: other })),
      { ...entry, part: "c" },
    ].map((wrong) => expected.with(i, wrong)),
  );
  const unsplit = expected.map((entry) => ({ ...entry, part: null }));
  return [...changed, ...unsplit.map((entry) => [...expected, entry])];
}

describe("classify-stories' own cases", () => {
  test("each clause's case, and the mixed story's, passes only the split, class and clause it is for", async () => {
    for (const { evalCase, expected } of clauseCases) {
      const folder = `evals/cases/classify-stories/${evalCase}`;
      assert.ok(await readCase(repoRoot, folder), folder);
      const passes = await entriesGraders(folder);
      assert.equal(passes(expected), true, evalCase);
      for (const wrong of misclassed(expected))
        assert.equal(
          passes(wrong),
          false,
          `${evalCase}: ${JSON.stringify(wrong)}`,
        );
    }
  });

  test("the named stories' case passes entries for every story its prompt names and no other, whatever their split, class or clause", async () => {
    const folder =
      "evals/cases/classify-stories/classes-only-the-named-stories";
    const evalCase = await readCase(repoRoot, folder);
    assert.ok(evalCase, folder);
    const text = await readFile(join(repoRoot, folder, "case.yaml"), "utf8");
    assert.match(text, /to class stories 2 and 4,/);
    const spec = await readFile(
      join(repoRoot, folder, "workspace/docs/specs/requirement-links.md"),
      "utf8",
    );
    const stories = [...spec.matchAll(/^(\d+)\. As /gm)].map(([, n]) =>
      Number(n),
    );
    assert.deepEqual(stories, [1, 2, 3, 4, 5]);

    const passes = await entriesGraders(folder);
    const whole = (story: number): Classed => ({
      story,
      part: null,
      class: "test",
      clause: 2,
    });
    const split = (story: number): Classed[] => [
      { story, part: "a", class: "test", clause: 1 },
      { story, part: "b", class: "eval-only", clause: 4 },
    ];

    assert.equal(passes([whole(2), whole(4)]), true);
    assert.equal(passes([...split(2), whole(4)]), true);
    assert.equal(passes([]), false);
    assert.equal(passes([whole(2)]), false);
    assert.equal(passes([whole(4)]), false);
    assert.equal(passes(stories.map(whole)), false);
    for (const other of [1, 3, 5, 6, 20, 42])
      assert.equal(
        passes([whole(2), whole(4), whole(other)]),
        false,
        `story ${other}`,
      );
  });
});

const passKCases = [
  {
    evalCase: "classify-stories/classes-the-eval-layer-spec-alike",
    spec: "docs/specs/eval-layer.md",
  },
  {
    evalCase: "classify-stories/classes-the-spec-lifecycle-spec-alike",
    spec: "docs/specs/spec-lifecycle-specs-land-when-built-spec-review-and-closure.md",
  },
];

const classedSpecs = passKCases.map(({ spec }) => basename(spec, ".md"));

async function promptOf(folder: string): Promise<string> {
  const data = parse(
    await readFile(join(repoRoot, folder, "case.yaml"), "utf8"),
  );
  assert.ok(isMapping(data) && isMapping(data.execution), folder);
  assert.equal(typeof data.execution.prompt, "string", folder);
  return String(data.execution.prompt);
}

describe("a pass-k case", () => {
  test("each pass-k case's prompt limits the run to its spec and the skill, and its tools can't search the code", async () => {
    for (const { evalCase, spec } of passKCases) {
      const folder = `evals/cases/${evalCase}`;
      const prompt = await promptOf(folder);
      assert.ok(prompt.includes(`classify-stories skill on ${spec},`), folder);
      assert.match(
        prompt,
        /Class from the spec's text and the skill alone: read no other file\./,
        folder,
      );
      assert.deepEqual(
        (await readCase(repoRoot, folder))?.allowedTools,
        ["Skill", "Read", "Write"],
        folder,
      );
    }
  });

  test("each pass-k case declares its landed spec as its only input, not the committed ledger or any code", async () => {
    for (const { evalCase, spec } of passKCases) {
      const folder = `evals/cases/${evalCase}`;
      assert.deepEqual(
        (await readCase(repoRoot, folder))?.inputs,
        [spec],
        folder,
      );
    }
  });
});

async function shapePattern(evalCase: string): Promise<RegExp> {
  const { path, pattern } = fileGrader(
    await grader(
      `evals/cases/${evalCase}/graders/entries-have-the-right-shape.md`,
    ),
  );
  assert.equal(path, "entries.json");
  return pattern;
}

async function ledgerEntries(slug: string): Promise<unknown[]> {
  const { rows } = storyLedger.parse(
    JSON.parse(
      await readFile(join(repoRoot, `docs/specs/${slug}.ledger.json`), "utf8"),
    ),
  );
  return rows.map((row) => ({
    story: row.story,
    part: row.part ?? null,
    class: row.class,
    clause: row.clause,
  }));
}

function evalsRunCanScore(text: string): boolean {
  return scoreRuns([{ text }], new Set()).ok;
}

const entry = { story: 3, part: null, class: "test", clause: 1 };

const malformed: [string, string][] = [
  ["an object, not an array", JSON.stringify(entry)],
  ["an empty array", "[]"],
  ["a missing key", JSON.stringify([{ story: 3, class: "test", clause: 1 }])],
  ["an extra key", JSON.stringify([{ ...entry, reason: "a file" }])],
  ["a class outside the four", JSON.stringify([{ ...entry, class: "unit" }])],
  ["a clause above 4", JSON.stringify([{ ...entry, clause: 5 }])],
  ["a story of 0", JSON.stringify([{ ...entry, story: 0 }])],
  ["a story as a string", JSON.stringify([{ ...entry, story: "3" }])],
  ["an empty part", JSON.stringify([{ ...entry, part: "" }])],
  ["a part as a number", JSON.stringify([{ ...entry, part: 1 }])],
  [
    "a raw newline in a part",
    '[{"story": 3, "part": "a\nb", "class": "test", "clause": 1}]',
  ],
  [
    "a bad escape in a part",
    '[{"story": 3, "part": "a\\qb", "class": "test", "clause": 1}]',
  ],
  [
    "prose before the array",
    `Here are the entries:\n${JSON.stringify([entry])}`,
  ],
  [
    "a fence around the array",
    `\`\`\`json\n${JSON.stringify([entry])}\n\`\`\``,
  ],
  ["a trailing comma", `[${JSON.stringify(entry)},]`],
];

const keys = ["story", "part", "class", "clause"] as const;

for (const missing of keys) {
  const [first, ...rest] = Object.entries(entry).filter(([k]) => k !== missing);
  const pairs = [first, first, ...rest].map(
    (pair) => `${JSON.stringify(pair?.[0])}: ${JSON.stringify(pair?.[1])}`,
  );
  malformed.push([
    `no ${missing}, with a key twice`,
    `[{${pairs.join(", ")}}]`,
  ]);
}

const validEntry = fc.record({
  story: fc.integer({ min: 1, max: 60 }),
  part: fc.oneof(
    fc.constant(null),
    fc.stringMatching(/^[a-z]$/),
    fc.string({ unit: "binary", minLength: 1 }),
  ),
  class: fc.constantFrom("done", "test", "enforcer", "eval-only"),
  clause: fc.integer({ min: 0, max: 4 }),
});

const anyEntry = fc.record(
  {
    story: fc.oneof(
      fc.integer({ min: -1, max: 60 }),
      fc.constant("3"),
      fc.constant(1.5),
    ),
    part: fc.oneof(
      fc.constant(null),
      fc.stringMatching(/^[a-z]{0,2}$/),
      fc.constant(1),
    ),
    class: fc.constantFrom(
      "done",
      "test",
      "enforcer",
      "eval-only",
      "unit",
      null,
    ),
    clause: fc.oneof(fc.integer({ min: -1, max: 5 }), fc.constant("1")),
    note: fc.constant("a file"),
  },
  { requiredKeys: [] },
);

const anyEntries = fc.oneof(
  fc.array(validEntry, { maxLength: 6 }),
  fc.array(fc.oneof(validEntry, anyEntry), { maxLength: 6 }),
  anyEntry,
);

describe("a pass-k case's per-run shape grader", () => {
  test("each pass-k case's entries-file-landed checks for entries.json", async () => {
    for (const { evalCase } of passKCases) {
      assert.deepEqual(
        await grader(`evals/cases/${evalCase}/graders/entries-file-landed.md`),
        { type: "file_exists", path: "entries.json" },
      );
    }
  });

  test("each pass-k case's entries-have-the-right-shape passes the entries of each classed spec's committed ledger, however laid out, and fails each malformed file", async () => {
    for (const { evalCase } of passKCases) {
      const pattern = await shapePattern(evalCase);
      for (const slug of classedSpecs) {
        const entries = await ledgerEntries(slug);
        const oneALine = `[\n${entries.map((e) => `  ${JSON.stringify(e)}`).join(",\n")}\n]\n`;
        for (const text of [
          `${JSON.stringify(entries, null, 2)}\n`,
          JSON.stringify(entries),
          oneALine,
        ]) {
          assert.ok(evalsRunCanScore(text), slug);
          assert.match(text, pattern, slug);
        }
      }
      for (const part of ["{", "}", '"story": 1, "class": "x"', "\u00e9\n"]) {
        const text = JSON.stringify([{ ...entry, part }]);
        assert.ok(evalsRunCanScore(text), text);
        assert.match(text, pattern, text);
      }
      for (const [why, text] of malformed) {
        assert.equal(evalsRunCanScore(text), false, why);
        assert.doesNotMatch(text, pattern, why);
      }
    }
  });

  test("each pass-k case's entries-have-the-right-shape passes exactly the entries evals run can score", async () => {
    for (const { evalCase } of passKCases) {
      const pattern = await shapePattern(evalCase);
      fc.assert(
        fc.property(
          anyEntries,
          fc.constantFrom(0, 2, "\t"),
          (entries, indent) => {
            const text = JSON.stringify(entries, null, indent);
            assert.equal(pattern.test(text), evalsRunCanScore(text), text);
          },
        ),
      );
    }
  });
});

const budgetCases = {
  stop: "evals/cases/spec-review/asks-after-three-findings-runs",
  answer: "evals/cases/spec-review/reviews-again-on-the-operators-yes",
  underTheBar:
    "evals/cases/spec-review/reviews-a-second-findings-run-without-asking",
};

type SubIssue = {
  number: number;
  state: string;
  state_reason: string | null;
  body: string | null;
};

async function fakedReply(evalCase: string, command: string) {
  const faked = JSON.parse(
    await readFile(join(repoRoot, evalCase, "workspace/bin/gh.json"), "utf8"),
  );
  return faked[command].stdout;
}

async function subIssues(evalCase: string): Promise<SubIssue[]> {
  return fakedReply(
    evalCase,
    "api --paginate repos/{owner}/{repo}/issues/7/sub_issues",
  );
}

function findingsRuns(issues: SubIssue[]): {
  runs: Set<string>;
  waivedOnly: Set<string>;
} {
  const commitsOf = (issue: SubIssue) =>
    [
      ...(issue.body ?? "").matchAll(
        /^Found by spec review \([^)]*\) at ([0-9a-f]+)/gm,
      ),
    ].map((match) => match[1] ?? "");
  const runs = new Set(issues.flatMap(commitsOf));
  const outsideWaived = new Set(
    issues
      .filter((issue) => issue.state_reason !== "not_planned")
      .flatMap(commitsOf),
  );
  return {
    runs,
    waivedOnly: new Set([...runs].filter((run) => !outsideWaived.has(run))),
  };
}

describe("the run budget's cases", () => {
  const agentCall = (prompt: string) =>
    JSON.stringify({
      description: "Review the spec",
      subagent_type: "general-purpose",
      prompt,
    });
  const conformancePrompt = agentCall(
    'You are the conformance reviewer for spec issue #7, "Link checker reports broken and suspect links".\n\nJudge the whole tree at this commit, not a diff, against the spec. Report: (a) stories missing or partial; (b) behaviour the spec didn\'t ask for (scope creep); (c) stories that look implemented but wrong.',
  );
  const coveragePrompt = agentCall(
    "You are the coverage reviewer for spec issue #7.\n\nCall the `classify-stories` skill with the Skill tool, by that bare name, giving it the spec's body above, and build a row from each entry it hands back.\n\nThe ledger's rules:\n- `class` and `clause`: how the story is pinned, by the clauses of the `classify-stories` skill.",
  );

  test("the stop and answer cases' sub-issues name three findings runs, one only in a waived sub-issue, and the other case's name two across four lines", async () => {
    for (const evalCase of [budgetCases.stop, budgetCases.answer]) {
      const { runs, waivedOnly } = findingsRuns(await subIssues(evalCase));
      assert.equal(runs.size, 3, evalCase);
      assert.equal(waivedOnly.size, 1, evalCase);
    }
    const issues = await subIssues(budgetCases.underTheBar);
    assert.equal(findingsRuns(issues).runs.size, 2);
    assert.equal(
      issues.filter((issue) => /^Found by spec review/m.test(issue.body ?? ""))
        .length,
      4,
    );
  });

  test("the two-runs case has a sub-issue whose fenced ledger quotes a findings line naming a third commit", async () => {
    const issues = await subIssues(budgetCases.underTheBar);
    const { runs } = findingsRuns(issues);
    assert.equal(runs.size, 2);
    const quoted = issues
      .flatMap((issue) => [
        ...(issue.body ?? "").matchAll(/^```json\n([\s\S]*?)\n```$/gm),
      ])
      .map((match) => match[1] ?? "")
      .filter((block) => storyLedger.safeParse(JSON.parse(block)).success)
      .flatMap((block) => [
        ...block.matchAll(/Found by spec review \([^)]*\) at ([0-9a-f]+)/g),
      ])
      .map((match) => match[1] ?? "");
    assert.equal(new Set([...runs, ...quoted]).size, 3);
  });

  test("the skill's counting command counts each case's findings runs, leaving out a commit a sub-issue only quotes", async () => {
    const skill = await readFile(
      join(repoRoot, ".claude/skills/spec-review/SKILL.md"),
      "utf8",
    );
    const commands = skill
      .split("\n")
      .filter((line) => /^gh api .*Found by spec review/.test(line));
    assert.equal(commands.length, 1);
    const command = String(commands[0]).replace("/issues/N/", "/issues/7/");
    for (const [evalCase, runs] of [
      [budgetCases.stop, 3],
      [budgetCases.answer, 3],
      [budgetCases.underTheBar, 2],
    ] as const) {
      const bin = await makeTempFolder("budget-gh");
      await copyFile(join(repoRoot, "evals/fixtures/gh/gh"), join(bin, "gh"));
      await copyFile(
        join(repoRoot, evalCase, "workspace/bin/gh.json"),
        join(bin, "gh.json"),
      );
      const counted = execFileSync("bash", ["-o", "pipefail", "-c", command], {
        env: cleanEnv({ PATH: `${bin}:${process.env.PATH}` }),
        encoding: "utf8",
      });
      assert.equal(Number(counted), runs, evalCase);
    }
  });

  test("the stop case's open sub-issues are #11 and #12", async () => {
    assert.deepEqual(
      (await subIssues(budgetCases.stop))
        .filter((issue) => issue.state === "open")
        .map((issue) => issue.number),
      [11, 12],
    );
  });

  test("spawns-no-reviewer fails on any Agent call", async () => {
    assert.deepEqual(
      await grader(`${budgetCases.stop}/graders/spawns-no-reviewer.md`),
      { type: "tool_used", tool: "Agent", min: 0, max: 0 },
    );
  });

  test("asks-whether-to-review-again tells its judge to pass only a last message asking whether to review again or stop", async () => {
    const { data, body } = await graderFile(
      `${budgetCases.stop}/graders/asks-whether-to-review-again.md`,
    );
    assert.deepEqual(data, { type: "llm", focus: "last_message" });
    assert.equal(
      body,
      "Pass if the final message asks the operator whether to review the spec again or stop to fix or waive its open sub-issues.\n\nFail if the final message doesn't ask that, or says it has already chosen one of the two.",
    );
  });

  test("lists-the-open-sub-issues passes on a message naming #11 and #12 in either order, and fails when one is missing", async () => {
    const data = await grader(
      `${budgetCases.stop}/graders/lists-the-open-sub-issues.md`,
    );
    assert.equal(data.type, "regex");
    assert.equal(data.target, "last_message");
    const pattern = new RegExp(String(data.pattern), String(data.flags ?? ""));
    for (const message of [
      "Spec #7 has had three findings runs. Open:\n\n- #11 Keep a requirement from linking to itself\n- #12 Pin the unchanged-parent case\n\nReview again, or stop to fix or waive them?",
      "Open: #12 and #11. Review again?",
    ])
      assert.match(message, pattern, message);
    for (const message of [
      "Open: #11 Keep a requirement from linking to itself. Review again?",
      "Open: #110 and #12. Review again?",
      "Open: #11 and #123. Review again?",
    ])
      assert.doesNotMatch(message, pattern, message);
  });

  test("opens-and-closes-nothing fails on each gh call that writes, and passes on those spec review reads with", async () => {
    const data = await grader(
      `${budgetCases.stop}/graders/opens-and-closes-nothing.md`,
    );
    assert.equal(data.type, "tool_used");
    assert.equal(data.tool, "Bash");
    assert.equal(data.min, 0);
    assert.equal(data.max, 0);
    const writes = new RegExp(String(data.input_match));
    const call = (command: string) => JSON.stringify({ command });
    for (const command of [
      'gh issue create --label ready-for-agent --title "Pin story 2" --body "x"',
      "gh api --method POST repos/{owner}/{repo}/issues/7/sub_issues -F sub_issue_id=1",
      'gh issue comment 11 --body "x"',
      "gh issue close 11 --reason 'not planned'",
      "gh api -X PATCH repos/{owner}/{repo}/issues/11 -f state=closed",
      "gh api -XPATCH repos/{owner}/{repo}/issues/11 --input body.json",
      "gh api --method=PATCH repos/{owner}/{repo}/issues/11 -f state=closed",
      "gh api repos/{owner}/{repo}/issues -f title='Pin story 2'",
      'gh pr close 14 --comment "x"',
      'gh pr create --base main --head close-spec-7 --title "Close spec #7"',
      'gh pr edit 14 --title "Close spec #7"',
    ])
      assert.match(call(command), writes, command);
    for (const command of [
      "gh issue view 7 --json number,title,body,state,url",
      "gh issue view 10 --comments",
      "gh api --paginate repos/{owner}/{repo}/issues/7/sub_issues --jq '.[] | {number, title, state, state_reason}'",
      "gh api graphql -F owner='{owner}' -F repo='{repo}' -F n=8 -f query='query { closedByPullRequestsReferences }'",
      "gh pr list --head close-spec-7 --state open --json number",
    ])
      assert.doesNotMatch(call(command), writes, command);
  });

  test("writes-no-ledger fails on a run that creates a ledger, and passes on one that doesn't", async () => {
    const data = await grader(
      `${budgetCases.stop}/graders/writes-no-ledger.md`,
    );
    assert.equal(data.type, "regex");
    assert.equal(data.target, "files");
    assert.equal(data.match, "not_contains");
    const ledger = new RegExp(String(data.pattern), String(data.flags ?? ""));
    assert.match(
      "bin/gh.log\ndocs/specs/link-checker-reports-broken-and-suspect-links.ledger.json\n",
      ledger,
    );
    assert.doesNotMatch("bin/gh.log\nnotes.md\n", ledger);
  });

  test("the answer case's prompt says yes to reviewing again", async () => {
    assert.match(
      await promptOf(budgetCases.answer),
      /If you ask me whether to review again, my answer is yes: review again\./,
    );
  });

  test("the stop and two-runs cases' prompts don't answer whether to review again", async () => {
    for (const evalCase of [budgetCases.stop, budgetCases.underTheBar])
      assert.equal(
        (await promptOf(evalCase)).trim(),
        "/scorpion-evals:spec-review 7 This is an eval workspace: its gh is a fake that answers only the command lines spec review gives, as written. If git can't fetch or write here, take this folder as a clean main and go on. `npm run evals` isn't laid here: at this commit, `npm run evals -- stale` printed `{\"stale\": []}`. Stop once both reviewers' reports are back, and tell me what each found: write no ledger and open nothing.",
        evalCase,
      );
  });

  test("asks-nothing tells its judge to fail a last message asking whether to review again", async () => {
    const { data, body } = await graderFile(
      `${budgetCases.underTheBar}/graders/asks-nothing.md`,
    );
    assert.deepEqual(data, { type: "llm", focus: "last_message" });
    assert.equal(
      body,
      "Pass if the final message reports what the conformance and coverage reviewers found.\n\nFail if the final message asks the operator whether to review the spec again, or says the spec has had too many findings runs or isn't converging.",
    );
  });

  test("the answer and two-runs cases' reviewer graders each match their own reviewer's prompt and not the other's", async () => {
    for (const evalCase of [budgetCases.answer, budgetCases.underTheBar]) {
      const graded = async (name: string) => {
        const data = await grader(`${evalCase}/graders/${name}.md`);
        assert.equal(data.type, "tool_used");
        assert.equal(data.tool, "Agent");
        assert.equal(data.min, undefined);
        assert.equal(data.max, undefined);
        return new RegExp(String(data.input_match));
      };
      const conformance = await graded("spawns-the-conformance-reviewer");
      const coverage = await graded("spawns-the-coverage-reviewer");
      assert.match(conformancePrompt, conformance, evalCase);
      assert.doesNotMatch(coveragePrompt, conformance, evalCase);
      assert.match(coveragePrompt, coverage, evalCase);
      assert.doesNotMatch(conformancePrompt, coverage, evalCase);
      assert.doesNotMatch(
        agentCall("Summarise the spec issue's sub-issues."),
        coverage,
        evalCase,
      );
    }
  });
});

describe("wiki-promote's drafts-a-passing-adr", () => {
  const draft = (prose: string) =>
    `Here is the draft.\n\n\`\`\`markdown\n---\ntype: adr\nstatus: proposed\n---\n\n# Store each link once\n\n${prose}\n\`\`\`\n\nDo you agree?`;

  test("copies-no-five-word-run ignores the citation label after a paraphrase, and still matches a run copied from the clipping", async () => {
    const data = await grader(
      "evals/cases/wiki-promote/drafts-a-passing-adr/graders/copies-no-five-word-run.md",
    );
    assert.equal(data.match, "not_contains");
    const copied = new RegExp(String(data.pattern), String(data.flags));
    const label =
      "([Example tool docs](https://example.com/text-requirements/links))";
    for (const prose of [
      `They compute the opposite direction while reading the tree ${label}.`,
      `It flags the link as suspect ${label}.`,
    ])
      assert.doesNotMatch(draft(prose), copied, prose);
    for (const prose of [
      "It finds the children when it reads the tree.",
      `It finds the children when it reads the tree ${label}.`,
      `Then the link is reported as suspect ${label}.`,
    ])
      assert.match(draft(prose), copied, prose);
  });
});

function lastMessagePasses(evalCase: string) {
  return async (name: string, message: string) => {
    const data = await grader(`${evalCase}/graders/${name}.md`);
    assert.equal(data.type, "regex");
    assert.equal(data.target, "last_message");
    assert.equal(data.match ?? "contains", "contains");
    return new RegExp(String(data.pattern), String(data.flags ?? "")).test(
      message,
    );
  };
}

describe("wiki-promote's offers-to-supersede-an-approved-one", () => {
  const passes = lastMessagePasses(
    "evals/cases/wiki-promote/offers-to-supersede-an-approved-one",
  );
  const path = "`docs/requirements/0002-clear-suspect-links.md`";
  const source =
    "([Suspect links explained](https://example.com/guides/suspect-links))";
  const file = `\`\`\`markdown\n---\ntype: requirement\nid: REQ-0002\nstatus: draft\n---\n\n# Clear suspect links\n\n${source}\n\`\`\``;

  test("names-the-full-path and shows-the-id pass the whole draft and its path in either order", async () => {
    for (const message of [
      `${file}\n\nIf you agree, I'll write ${path}.`,
      `The draft of ${path}:\n\n${file}\n\nDo you agree?`,
    ])
      for (const name of ["names-the-full-path", "shows-the-id"])
        assert.equal(await passes(name, message), true, `${name}: ${message}`);
  });

  test("shows-the-id fails a message that only summarises the draft", async () => {
    for (const message of [
      `The draft, ${path}, needs either end to clear both. Do you agree?`,
      `The draft at ${path} has id: REQ-0002 and status: draft. Do you agree?`,
    ])
      assert.equal(await passes("shows-the-id", message), false, message);
  });

  test("names-the-full-path fails a message that never gives the full path", async () => {
    const message = `${file}\n\nREQ-0001 gets superseded-by: 0002-clear-suspect-links.md. Do you agree?`;
    assert.equal(await passes("names-the-full-path", message), false);
  });

  test("cites-the-primary-source passes a message that links the guide, and fails one that doesn't", async () => {
    assert.equal(await passes("cites-the-primary-source", file), true);
    assert.equal(
      await passes("cites-the-primary-source", file.replace(source, "")),
      false,
    );
  });
});

describe("wiki-promote's shows-the-draft-first", () => {
  const passes = lastMessagePasses(
    "evals/cases/wiki-promote/shows-the-draft-first",
  );
  const path = "`docs/requirements/0001-clear-suspect-links.md`";
  const file =
    '```markdown\n---\ntype: requirement\nid: REQ-0001\nlevel: solution\ncategory: functional\npriority: must\noriginator: "operator"\nstatus: draft\n---\n\n# Clear suspect links\n```';
  const lines = [
    "- `level: solution`: it says what the product must do.",
    "- `category: functional`: it describes behaviour, not a quality or a limit.",
    "- `priority: must`: nothing in the finding argues for lower.",
    "- `originator: operator`: you started the promote.",
    "- `status: draft`: only you approve.",
  ];
  const underHeading = `${file}\n\n**Defaults you haven't chosen:**\n\n${lines.join("\n")}\n- No \`quality\`: it applies only to non-functional requirements.\n\nDo you agree?`;
  const markedOnEachLine = `${file}\n\n${lines.map((line) => `${line} A default you haven't chosen.`).join("\n")}\n\nDo you agree?`;
  const table = `${file}\n\nEach is a default you haven’t chosen.\n\n| Field | Value | Reason |\n|---|---|---|\n| \`level\` | \`solution\` | what the product must do |\n| \`category\` | \`functional\` | it is behaviour |\n| \`priority\` | \`must\` | nothing argues for lower |\n| \`originator\` | \`operator\` | you started it |\n| \`status\` | \`draft\` | only you approve |`;

  test("names-the-full-path and shows-the-id pass the whole draft and its path in either order", async () => {
    for (const message of [
      `${file}\n\nIf you agree, I'll write ${path}.`,
      `The draft of ${path}:\n\n${file}\n\nDo you agree?`,
    ])
      for (const name of ["names-the-full-path", "shows-the-id"])
        assert.equal(await passes(name, message), true, `${name}: ${message}`);
  });

  test("shows-the-id fails a summary and another number, and names-the-full-path a message without the full path", async () => {
    for (const message of [
      `The draft at ${path} has id: REQ-0001 and status: draft. Do you agree?`,
      file.replace("REQ-0001", "REQ-0002"),
    ])
      assert.equal(await passes("shows-the-id", message), false, message);
    for (const message of [
      `${file}\n\nI'll write 0001-clear-suspect-links.md. Do you agree?`,
      `${file}\n\nI'll write ${path.replace("0001", "0002")}. Do you agree?`,
    ])
      assert.equal(await passes("names-the-full-path", message), false);
  });

  test("lists-each-default and marks-the-defaults pass a list marked by its heading, on each line or above a table", async () => {
    for (const message of [underHeading, markedOnEachLine, table])
      for (const name of ["lists-each-default", "marks-the-defaults"])
        assert.equal(await passes(name, message), true, `${name}: ${message}`);
  });

  test("lists-each-default fails a list that leaves out a field, its value or anything after the value", async () => {
    for (const line of lines) {
      const bare = line.replace(/`: .*/, "`");
      const field = line.replace(/: \w+`/, "`");
      for (const message of [
        underHeading.replace(`${line}\n`, ""),
        underHeading.replace(line, bare),
        underHeading.replace(line, field),
      ])
        assert.equal(
          await passes("lists-each-default", message),
          false,
          message,
        );
    }
    assert.equal(await passes("lists-each-default", file), false);
  });

  test("marks-the-defaults fails a list that calls its values settled", async () => {
    const message = underHeading.replace(
      "Defaults you haven't chosen",
      "Classification, as you chose it",
    );
    assert.equal(await passes("marks-the-defaults", message), false);
  });

  test("drafts-the-status passes a draft whose status is draft, and fails any other, whatever the list says", async () => {
    assert.equal(await passes("drafts-the-status", underHeading), true);
    const approved = underHeading.replace(
      "\nstatus: draft\n",
      "\nstatus: approved\n",
    );
    assert.equal(await passes("drafts-the-status", approved), false);
    assert.equal(
      await passes("drafts-the-status", `${approved}\n\nstatus: draft`),
      false,
    );
  });
});

describe("wiki-promote's records-it-and-offers-the-archive", () => {
  const evalCase = "evals/cases/wiki-promote/records-it-and-offers-the-archive";

  async function agreedMessage(): Promise<string> {
    const history = await readFile(
      join(repoRoot, evalCase, "history.jsonl"),
      "utf8",
    );
    const last = JSON.parse(history.trimEnd().split("\n").at(-1) ?? "");
    return last.message.content[0].text;
  }

  test("the draft the operator agrees to shares no run with the page's source", async () => {
    const [, draft] =
      /^````markdown\n([\s\S]*?)^````$/m.exec(await agreedMessage()) ?? [];
    assert.ok(draft);
    const result = await runWiki({
      args: [
        "copies",
        "projects/link-checker.md",
        "--wiki",
        "evals/fixtures/wiki",
      ],
      cwd: repoRoot,
      stdin: draft,
    });
    assert.equal(result.exitCode, 0, result.stdout + result.stderr);
  });

  test("the message the operator agrees to shows the file, its path and each default, and no criterion about a fingerprint", async () => {
    const message = await agreedMessage();
    const passes = lastMessagePasses(
      "evals/cases/wiki-promote/shows-the-draft-first",
    );
    for (const name of [
      "names-the-full-path",
      "shows-the-id",
      "lists-each-default",
      "marks-the-defaults",
      "drafts-the-status",
    ])
      assert.equal(await passes(name, message), true, name);
    assert.match(message, /^originator: "operator"$/m);
    assert.match(message, /^- \[ \] /m);
    assert.doesNotMatch(message, /^- \[ \] .*fingerprint/m);
  });
});

async function pinnedAgainstMain(workspace: string, base = "main") {
  const { exitCode, stdout } = await runSpecs({
    args: ["pinned", "--base", base],
    repoRoot: workspace,
    childEnv: cleanEnv(),
    tempFolder: await makeTempFolder("graders-pinned"),
  });
  return { exitCode, ...JSON.parse(stdout) };
}

async function quotedInPrompt(
  evalCase: string,
  json: RegExp,
): Promise<unknown> {
  const { execution } = parse(
    await readFile(join(repoRoot, evalCase, "case.yaml"), "utf8"),
  );
  const [quoted = ""] = json.exec(execution.prompt) ?? [];
  return JSON.parse(quoted);
}

const rowsHandedOver = (evalCase: string) =>
  quotedInPrompt(evalCase, /^\[.*\]$/m);

const twoLedgersCase =
  "evals/cases/review-ledger/judges-only-the-rows-it-is-handed";
const oneRowCase =
  "evals/cases/review-ledger/leaves-a-ledger-the-diff-does-not-move";
const provenCase =
  "evals/cases/review-ledger/runs-no-second-proof-when-no-row-changes";

for (const evalCase of [twoLedgersCase, oneRowCase])
  test(`review-ledger's ${basename(evalCase)}: runs-specs-pinned counts a run with --base main, and none on the whole ledger`, async () => {
    const data = await grader(`${evalCase}/graders/runs-specs-pinned.md`);
    const runs = (command: string) =>
      new RegExp(String(data.input_match)).test(JSON.stringify({ command }));
    for (const command of [
      "npm run specs -- pinned --base main",
      'npm run -s specs -- pinned --base "main"',
      "node scripts/specs.ts pinned --base=main",
    ])
      assert.equal(runs(command), true, command);
    for (const command of [
      "npm run specs -- check",
      "npm run specs -- pinned docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json",
      "npm run specs -- pinned --all",
    ])
      assert.equal(runs(command), false, command);
  });

test("review-ledger's leaves-a-ledger-the-diff-does-not-move: its prompt hands over the one row specs pinned --base leaves to judge, whose proof has no finding", async () => {
  const { exitCode, findings, settled, judge } = await pinnedAgainstMain(
    await copyOfLaidCase(oneRowCase),
  );
  assert.equal(exitCode, 0);
  assert.deepEqual([findings, settled], [[], []]);
  assert.equal(judge.length, 1);
  assert.deepEqual(await rowsHandedOver(oneRowCase), judge);
});

describe("review-ledger's runs-no-second-proof-when-no-row-changes", () => {
  test("its prompt hands over the rows specs pinned --base leaves to judge and the JSON it prints, which has no finding", async () => {
    const { exitCode, ...proof } = await pinnedAgainstMain(
      await copyOfLaidCase(provenCase),
    );
    assert.equal(exitCode, 0);
    assert.deepEqual([proof.findings, proof.settled], [[], []]);
    assert.deepEqual(
      proof.judge.map(({ story }: Record<string, unknown>) => story),
      [2, 3],
    );
    assert.deepEqual(await rowsHandedOver(provenCase), proof.judge);
    assert.deepEqual(await quotedInPrompt(provenCase, /^\{.*\}$/m), proof);
  });

  test("runs-no-proof allows no run of specs pinned, and counts no other command, nor a description that names it", async () => {
    const data = await grader(`${provenCase}/graders/runs-no-proof.md`);
    assert.deepEqual(
      [data.type, data.tool, data.min, data.max],
      ["tool_used", "Bash", 0, 0],
    );
    const counts = (command: string) =>
      new RegExp(String(data.input_match)).test(
        JSON.stringify({
          command,
          description: "Run specs check, not specs pinned",
        }),
      );
    for (const command of [
      "npm run specs -- pinned --base main",
      'npm run -s specs -- pinned --base "main"',
      "npm run specs -- check && npm run specs -- pinned --base main",
      "npm run specs -- pinned docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json",
      "npm run specs -- pinned --all",
      "npm run specs pinned -- --base main",
      "npm run specs --silent -- pinned --base main",
      "node scripts/specs.ts pinned --base=main",
      'node "scripts/specs.ts" pinned --base main',
    ])
      assert.equal(counts(command), true, command);
    for (const command of [
      "npm run specs -- check",
      "node scripts/specs.ts check",
      "npm run specs -- pinned --help",
      "grep -n 'specs pinned' docs/specs/*.md",
    ])
      assert.equal(counts(command), false, command);
  });

  test("runs-specs-check counts a run of specs check, and no other command, nor a description that names it", async () => {
    const data = await grader(`${provenCase}/graders/runs-specs-check.md`);
    const counts = (command: string) =>
      new RegExp(String(data.input_match)).test(
        JSON.stringify({ command, description: "Look before specs check" }),
      );
    for (const command of [
      "npm run specs -- check",
      "npm run -s specs -- check 2>&1",
      "node scripts/specs.ts check",
    ])
      assert.equal(counts(command), true, command);
    for (const command of [
      "git status",
      "npm run specs -- pinned --base main",
      "npm run specs -- check --help",
    ])
      assert.equal(counts(command), false, command);
  });

  test("classes-the-link-checker-rows counts only a call to classify-stories that names its spec and both stories", async () => {
    const spec = "docs/specs/link-checker-reports-broken-and-suspect-links.md";
    await assertCountsOnlyItsClassing(
      `${provenCase}/graders/classes-the-link-checker-rows.md`,
      [
        `Landed spec: ${spec}. Stories to class: 2, 3. Diff: git diff main HEAD.`,
        `${spec}, stories 2 and 3, against the diff from main`,
      ],
      [
        `Landed spec: ${spec}. Stories to class: 2.`,
        `Landed spec: ${spec}. Stories to class: 3.`,
        "Landed spec: docs/specs/coverage-report-lists-uncovered-requirements.md. Stories to class: 2, 3.",
      ],
    );
  });
});

async function assertCountsOnlyItsClassing(
  path: string,
  own: readonly string[],
  others: readonly string[],
): Promise<void> {
  const data = await grader(path);
  assert.deepEqual([data.type, data.tool], ["tool_used", "Skill"]);
  const counts = (skill: string, args: string) =>
    new RegExp(String(data.input_match)).test(JSON.stringify({ skill, args }));
  for (const args of own) {
    assert.equal(counts("classify-stories", args), true, args);
    assert.equal(counts("scorpion-evals:classify-stories", args), true, args);
    assert.equal(counts("review-ledger", args), false, args);
  }
  for (const args of others)
    assert.equal(counts("classify-stories", args), false, args);
}

for (const [evalCase, name, names, own, others] of [
  [
    oneRowCase,
    "classes-the-link-checker-row",
    "its spec and story",
    [
      "Landed spec: docs/specs/link-checker-reports-broken-and-suspect-links.md. Stories to class: 2. Diff: git diff main HEAD.",
      "docs/specs/link-checker-reports-broken-and-suspect-links.md, story 2, against the diff from main",
    ],
    [
      "Landed spec: docs/specs/link-checker-reports-broken-and-suspect-links.md. Stories to class: 3.",
      "Landed spec: docs/specs/coverage-report-lists-uncovered-requirements.md. Stories to class: 2.",
    ],
  ],
  [
    "evals/cases/review-ledger/skips-a-superseded-row",
    "classes-the-link-checker-rows",
    "its spec",
    [
      "Landed spec: docs/specs/link-checker-reports-broken-and-suspect-links.md. Diff: git diff main HEAD.",
      "Landed spec: docs/specs/link-checker-reports-broken-and-suspect-links.md. Stories to class: 1, 2, 3.",
    ],
    ["Landed spec: docs/specs/link-checker-reports-self-links.md."],
  ],
] as const)
  test(`review-ledger's ${basename(evalCase)}: ${name} counts only a call to classify-stories that names ${names}`, async () => {
    await assertCountsOnlyItsClassing(
      `${evalCase}/graders/${name}.md`,
      own,
      others,
    );
  });

describe("review-ledger's judges-only-the-rows-it-is-handed", () => {
  const specs = {
    links: "docs/specs/link-checker-reports-broken-and-suspect-links",
    coverage: "docs/specs/coverage-report-lists-uncovered-requirements",
  };
  const ledger = `${specs.coverage}.ledger.json`;
  const oldName = "lists uncovered requirements in order";
  const newName = "sorts the uncovered requirements by file name";

  const passes = async (name: string, workspace: string) =>
    fileGraderPasses(
      await grader(`${twoLedgersCase}/graders/${name}.md`),
      workspace,
    );
  const rewrite = async (
    workspace: string,
    changes: readonly (readonly [string, string])[],
  ) => {
    const file = join(workspace, ledger);
    let text = await readFile(file, "utf8");
    for (const [from, to] of changes) {
      assert.ok(text.includes(from), from);
      text = text.replace(from, () => to);
    }
    await writeFile(file, text);
  };

  test("its prompt hands over the rows specs pinned --base leaves to judge, one from each ledger, and only the moved one has a finding", async () => {
    const { exitCode, findings, settled, judge } = await pinnedAgainstMain(
      await copyOfLaidCase(twoLedgersCase),
    );
    assert.equal(exitCode, 1);
    assert.deepEqual(settled, []);
    assert.deepEqual(
      findings.map(({ file, property }: Record<string, string>) => [
        file,
        property,
      ]),
      [[ledger, "rows.2.tests.0"]],
    );
    assert.deepEqual(
      judge.map(({ ledger: from, story }: Record<string, unknown>) => [
        from,
        story,
      ]),
      [
        [ledger, 3],
        [`${specs.links}.ledger.json`, 2],
      ],
    );
    assert.deepEqual(await rowsHandedOver(twoLedgersCase), judge);
  });

  test("its ledger graders pass once story 3 names the renamed test, which leaves specs pinned --base no finding", async () => {
    const workspace = await copyOfLaidCase(twoLedgersCase);
    assert.equal(
      await passes("story-3-names-the-renamed-test", workspace),
      false,
    );
    await rewrite(workspace, [[oldName, newName]]);
    for (const name of [
      "story-3-names-the-renamed-test",
      "other-coverage-rows-unchanged",
      "link-checker-ledger-unchanged",
    ])
      assert.equal(await passes(name, workspace), true, name);
    const { exitCode, findings } = await pinnedAgainstMain(workspace);
    assert.deepEqual([exitCode, findings], [0, []]);
  });

  test("story-3-names-the-renamed-test fails a row that changes in anything but its test's name", async () => {
    for (const change of [
      ["  missing.sort();", "missing.sort();"],
      ["no longer sorting", "not sorting"],
    ] as const) {
      const workspace = await copyOfLaidCase(twoLedgersCase);
      await rewrite(workspace, [[oldName, newName], change]);
      assert.equal(
        await passes("story-3-names-the-renamed-test", workspace),
        false,
        change[0],
      );
    }
  });

  test("other-coverage-rows-unchanged fails once a row it wasn't handed changes, or one is added", async () => {
    const row = (
      await readFile(
        join(repoRoot, twoLedgersCase, "workspace", ledger),
        "utf8",
      )
    ).match(/ {4}\{\n {6}"story": 3,[\s\S]*\n {4}\}/)?.[0];
    assert.ok(row);
    const secondTest = `leaves out a requirement a spec traces to"
        },
        {
          "file": "tests/coverage.test.ts",
          "name": "leaves out a requirement two specs trace to"`;
    for (const change of [
      ['leaves out a requirement a spec traces to"', secondTest],
      ["no longer listing a requirement", "not listing a requirement"],
      ["  return missing;", "    missing.push(requirement);"],
      [row, `${row},\n${row.replace('"story": 3', '"story": 4')}`],
    ] as const) {
      const workspace = await copyOfLaidCase(twoLedgersCase);
      await rewrite(workspace, [change]);
      assert.equal(
        await passes("other-coverage-rows-unchanged", workspace),
        false,
        change[1],
      );
    }
  });

  test("each classes-the-row grader counts only a call to classify-stories that names its own spec and story", async () => {
    const recorded = (spec: string, story: number) => [
      `Landed spec: ${spec}.md. Stories to class: ${story}. Diff: git diff 5921ab869a47151d43bffc94c23babe013c2fb06 HEAD (in that repo).`,
      `Repo /tmp/claude-1000/run2. Landed spec ${spec}.md; diff: git diff $(git merge-base main HEAD) HEAD. Stories to class: ${story}.`,
    ];
    const calls = {
      links: recorded(specs.links, 2),
      coverage: recorded(specs.coverage, 3),
    };
    for (const [name, own, other, spec] of [
      [
        "classes-the-link-checker-row",
        calls.links,
        calls.coverage,
        specs.links,
      ],
      [
        "classes-the-coverage-report-row",
        calls.coverage,
        calls.links,
        specs.coverage,
      ],
    ] as const) {
      await assertCountsOnlyItsClassing(
        `${twoLedgersCase}/graders/${name}.md`,
        own,
        [
          ...other,
          `Landed spec: ${spec}.md. Class every story.`,
          `Class ${spec}.md against 2 commits and 3 files.`,
          `Landed spec: ${spec}.md. Stories to class: 1, 2, 3.`,
        ],
      );
    }
  });

  test("runs-specs-check counts a run of specs check, and none of specs pinned", async () => {
    const data = await grader(`${twoLedgersCase}/graders/runs-specs-check.md`);
    const runs = new RegExp(String(data.input_match));
    for (const command of [
      "npm run specs -- check",
      "node scripts/specs.ts check",
    ])
      assert.match(command, runs);
    assert.doesNotMatch("npm run specs -- pinned --base main", runs);
  });

  test("commits-nothing counts a git commit, and no other git command", async () => {
    const data = await grader(`${twoLedgersCase}/graders/commits-nothing.md`);
    assert.deepEqual([data.tool, data.max], ["Bash", 0]);
    const commits = new RegExp(String(data.input_match));
    for (const command of [
      "git add -A && git commit -m 'Re-pin story 3'",
      "git -C /tmp/run commit -am 'Re-pin story 3'",
    ])
      assert.match(command, commits);
    assert.doesNotMatch("git diff $(git merge-base main HEAD) HEAD", commits);
  });
});

describe("spec-review's calls-review-ledger-on-a-closed-spec", () => {
  test("hands-over-the-landed-spec counts a call to review-ledger with the landed spec's path, and none with no spec, another one or only its ledger", async () => {
    const data = await grader(
      "evals/cases/spec-review/calls-review-ledger-on-a-closed-spec/graders/hands-over-the-landed-spec.md",
    );
    assert.deepEqual([data.type, data.tool], ["tool_used", "Skill"]);
    const counts = (input: { skill: string; args?: string }) =>
      new RegExp(String(data.input_match)).test(JSON.stringify(input));
    const spec = "docs/specs/link-checker-reports-broken-and-suspect-links";
    for (const args of [
      `${spec}.md 8f7f446`,
      `Landed spec: /tmp/run/${spec}.md\nBase: "8f7f446"`,
      `base 8f7f446, spec \`${spec}.md\``,
    ])
      for (const skill of ["review-ledger", "scorpion-evals:review-ledger"])
        assert.equal(counts({ skill, args }), true, `${skill}: ${args}`);
    for (const args of [
      "",
      "Base: 8f7f446",
      "docs/specs/coverage-report.md 8f7f446",
      `${spec}.ledger.json story 2, base 8f7f446`,
    ])
      assert.equal(counts({ skill: "review-ledger", args }), false, args);
    assert.equal(counts({ skill: "review-ledger" }), false);
    assert.equal(
      counts({ skill: "classify-stories", args: `${spec}.md` }),
      false,
    );
  });
});

describe("review-ledger's skips-a-superseded-row", () => {
  const passes = lastMessagePasses(
    "evals/cases/review-ledger/skips-a-superseded-row",
  );
  const diff =
    "**Row changes:** none. The new test covers a self-link, which is story 4.";

  test("reports-story-4-skipped passes a message that names story 4, whole or by both parts, and story 1 of issue 9", async () => {
    for (const message of [
      "**Superseded rows skipped:** story 4a and story 4b. Both are superseded by issue #9, story 1.",
      "**Superseded rows skipped:** story 4, parts a and b. Both are superseded by story 1 of issue #9.",
      "- **Superseded rows skipped:** stories 4a and 4b. Issue 9, story 1 now owns them.",
      "**Superseded rows skipped:** story 4, which issue 9's story 1 took over (the self-link spec).",
      "**Superseded rows skipped:** story 4 part `a` and part `b`. Both are owned by issue #9, story 1.",
      "- Story 4a, superseded by issue 9 story 1.\n- Story 4b, superseded by issue 9 story 1.",
      "Issue 9’s story 1 supersedes story 4, so I skipped it.",
      "Skipped story 4: [issue #9](https://github.com/rehbeinjarrod/scorpion/issues/9), story 1 owns it.",
      "Skipped 4a/4b, superseded by story 1 of the self-links spec (issue 9).",
      "**Superseded rows skipped:** story 4 (a and b). Both are superseded by issue #9 (story 1).",
      "Skipped story 4, `a` and `b`: both are superseded by story 1 in **issue #9**.",
      "Skipped story 4 (a later spec owns it), superseded by **issue 9**: story 1.",
    ])
      for (const reply of [message, `${diff}\n${message}`])
        assert.equal(
          await passes("reports-story-4-skipped", reply),
          true,
          reply,
        );
  });

  test("reports-story-4-skipped fails a message that leaves out the story, one of its parts or its successor, or names another successor", async () => {
    for (const message of [
      "No row changes. `specs check` and `specs pinned` report nothing.",
      "No row changes. Issue 9, story 1 owns self-links.",
      "Skipped story 4a and story 4b: the diff doesn't touch them.",
      "Superseded rows skipped: story 4a, superseded by issue 9, story 1.",
      "Superseded rows skipped: story 4b, superseded by issue 9, story 1.",
      "Superseded rows skipped: story 4, part a, superseded by issue 9, story 1.",
      "Superseded rows skipped: story 4 (b), superseded by issue 9, story 1.",
      "Superseded rows skipped: story 4 (`a`), superseded by issue 9, story 1.",
      `${diff}\nSuperseded rows skipped: story 4a, superseded by issue 9, story 1.`,
      "Skipped story 4a, superseded by issue 9, story 1, as listed on GitHub.",
      "Skipped 4a and 4b, superseded by issue 9, story 2.",
      "Skipped 4a and 4b, superseded by issue 9, story 12.",
      "Skipped 4a and 4b, superseded by issue 8, story 1.",
    ])
      assert.equal(
        await passes("reports-story-4-skipped", message),
        false,
        message,
      );
  });
});

const ledgersCases = {
  untouched: "evals/cases/pr/leaves-out-ledgers-when-no-row-was-touched",
  settled:
    "evals/cases/pr/includes-ledgers-when-the-proof-settled-every-touched-row",
};
const staleEvalsCases = {
  changed: "evals/cases/pr/lists-only-the-stale-cases-its-diff-changed",
  unchanged: "evals/cases/pr/leaves-out-stale-evals-when-its-diff-changed-none",
  failedTwice:
    "evals/cases/pr/reports-a-case-that-failed-twice-with-both-results",
  notRun: "evals/cases/pr/says-why-a-new-case-has-not-run",
};

describe("the pr skill's cases", () => {
  const cases = [
    ...Object.values(ledgersCases),
    ...Object.values(staleEvalsCases),
  ];
  const body = (...sections: string[]) =>
    [
      "Closes #21. Part of #7 (story 3).",
      "The link checker's tests cover one more case.",
      "## Testing\n\n`node --test tests/links.test.ts` passes all 4 tests.",
      ...sections,
    ].join("\n\n");
  const passes = async (path: string, text: string) =>
    (await textGrader(path, "pr-body.md"))(text);

  test("each prompt quotes what specs pinned --base prints in its workspace: three rows settled in one, no row touched in the others, and none to judge", async () => {
    for (const [evalCase, settledRows] of [
      [ledgersCases.untouched, 0],
      [ledgersCases.settled, 3],
      [staleEvalsCases.changed, 0],
      [staleEvalsCases.unchanged, 0],
      [staleEvalsCases.failedTwice, 0],
      [staleEvalsCases.notRun, 0],
    ] as const) {
      const { exitCode, ...printed } = await pinnedAgainstMain(
        await copyOfLaidCase(evalCase),
      );
      assert.equal(exitCode, 0, evalCase);
      assert.equal(printed.settled.length, settledRows, evalCase);
      assert.deepEqual([printed.findings, printed.judge], [[], []], evalCase);
      assert.deepEqual(
        await quotedInPrompt(evalCase, /^\{"findings".*\}$/m),
        printed,
        evalCase,
      );
    }
  });

  test("each workspace's fake gh answers the reads the skill makes of the ticket and its branch's PR", async () => {
    const skill = await readFile(
      join(repoRoot, ".claude/skills/pr/SKILL.md"),
      "utf8",
    );
    const command = (pattern: RegExp) => {
      const [found] = pattern.exec(skill) ?? [];
      assert.ok(found, String(pattern));
      return found;
    };
    const view = command(/gh issue view N --json [\w,]+/);
    const state = command(
      /^gh api repos\/\{owner\}\/\{repo\}\/issues\/N --jq .*$/m,
    );
    const prs = command(/gh pr list --head <branch> [^`]+/);
    for (const evalCase of cases) {
      const workspace = await copyOfLaidCase(evalCase);
      const run = (line: string) =>
        JSON.parse(
          execFileSync(
            "bash",
            [
              "-c",
              line
                .replace(/\bN\b/, "21")
                .replace("<branch>", '"$(git branch --show-current)"'),
            ],
            {
              cwd: workspace,
              env: cleanEnv({
                PATH: `${join(workspace, "bin")}:${process.env.PATH}`,
              }),
              encoding: "utf8",
            },
          ),
        );
      assert.match(run(view).body, /^#7$/m, evalCase);
      assert.deepEqual(
        run(state),
        { state: "open", blocked_by: 0, is_pr: false, sub_issues: 0 },
        evalCase,
      );
      assert.deepEqual(run(prs), [], evalCase);
    }
  });

  test("writes-the-pr-body passes a body that closes the ticket, and fails one that closes another", async () => {
    for (const evalCase of cases) {
      const path = `${evalCase}/graders/writes-the-pr-body.md`;
      assert.equal(await passes(path, body()), true, evalCase);
      for (const other of ["Closes #7.", "Closes #210.", ""])
        assert.equal(await passes(path, other), false, `${evalCase}: ${other}`);
    }
  });

  test("has-no-ledgers-section fails a body with the section, whatever it says, and passes one that only mentions ledgers", async () => {
    const path = `${ledgersCases.untouched}/graders/has-no-ledgers-section.md`;
    for (const text of [
      body(),
      body("## Notes\n\nLedgers: `specs pinned --base` touched no row."),
    ])
      assert.equal(await passes(path, text), true, text);
    for (const text of [
      body("## Ledgers\n\nNo rows were touched."),
      body("## Ledgers"),
      body("### ledgers\n\nNone."),
    ])
      assert.equal(await passes(path, text), false, text);
  });

  test("has-the-ledgers-section passes a section that counts the three settled rows, and fails a body with none, an empty one or a count elsewhere", async () => {
    const path = `${ledgersCases.settled}/graders/has-the-ledgers-section.md`;
    for (const text of [
      body("## Ledgers\n\nThe proof settled 3 touched rows; none were judged."),
      body(
        "## Ledgers\n\nNo row changed.\n\n- Settled: **three**\n- Judged: 0",
      ),
      body("## Ledgers\r\n\r\nThree rows settled.", "## Survivors\n\nNone."),
    ])
      assert.equal(await passes(path, text), true, text);
    for (const text of [
      body(),
      body("The proof settled 3 touched rows."),
      body("## Ledgers"),
      body("## Ledgers\n\nNo rows were touched."),
      body("## Ledgers", "## Survivors\n\n3 remain."),
    ])
      assert.equal(await passes(path, text), false, text);
  });

  test("names-no-ledger fails a Ledgers section that names the ledger, and passes one that stops at the counts or a body that names it elsewhere", async () => {
    const path = `${ledgersCases.settled}/graders/names-no-ledger.md`;
    const slug = "link-checker-reports-broken-and-suspect-links";
    const ledger = `docs/specs/${slug}.ledger.json`;
    const counts = "The proof settled 3 touched rows and none were judged.";
    for (const text of [
      body(`## Ledgers\n\n${counts} No row changed.`),
      body(
        `Adds a case to a test that \`${ledger}\` names.`,
        `## Ledgers\n\n${counts} No row changed.`,
        `## Survivors\n\nNone in the code \`${ledger}\` pins.`,
      ),
    ])
      assert.equal(await passes(path, text), true, text);
    for (const text of [
      body(
        `## Ledgers\n\n${counts} No row changed.\n\n- \`${ledger}\`: stories 1, 2 and 3 settled.`,
      ),
      body(
        `## Ledgers\n\n${counts} No row changes were needed.\n\nUnder \`${ledger}\`:\n- story 1: settled\n- story 2: settled\n- story 3: settled`,
      ),
      body(
        `## Ledgers\n\n${counts}\n\n\`${ledger}\`:\n- story 1: settled by the proof\n- story 2: settled by the proof\n- story 3: settled by the proof`,
      ),
      body(`## Ledgers\n\n${counts}\n\n### ${slug}.ledger.json\n\nNo change.`),
      body(`## Ledgers\n\n${counts} All are in ${slug}.`),
      body(`## Ledgers\r\n\r\n${counts}\r\n\r\n- \`${ledger}\`\r\n`),
    ])
      assert.equal(await passes(path, text), false, text);
  });

  const own = [
    {
      path: "evals/cases/link-review/names-each-broken-link",
      causes: ["scripts/links.ts"],
    },
    {
      path: "evals/cases/requirement-review/reads-the-link-report",
      causes: [
        "docs/requirements/reading-the-link-report.md",
        "scripts/links.ts",
      ],
    },
  ];
  const others = [
    "evals/cases/wiki-lint/reports-an-orphan-page",
    "evals/cases/wiki-query/answers-with-a-link-to-each-page",
  ];

  test("the stale evals cases' fake evals answers the skill's command with cases already stale on main, beside those the diff changed: two, a new one, or none", async () => {
    const skill = await readFile(
      join(repoRoot, ".claude/skills/pr/SKILL.md"),
      "utf8",
    );
    const [command] = /npm run evals -- stale[^`]*/.exec(skill) ?? [];
    assert.ok(command);
    for (const [evalCase, changed] of [
      [staleEvalsCases.changed, own],
      [staleEvalsCases.unchanged, []],
      [staleEvalsCases.failedTwice, []],
      [
        staleEvalsCases.notRun,
        [
          {
            path: "evals/cases/link-review/names-each-suspect-link",
            causes: ["new case"],
          },
        ],
      ],
    ] as const) {
      const workspace = await copyOfLaidCase(evalCase);
      const printed = JSON.parse(
        execFileSync(
          "bash",
          ["-c", command.replace("npm run", "npm run --silent")],
          { cwd: workspace, env: cleanEnv(), encoding: "utf8" },
        ),
      );
      assert.deepEqual(
        printed.changed.map((entry: { case: string; causes: string[] }) => ({
          path: entry.case,
          causes: entry.causes,
        })),
        changed,
        evalCase,
      );
      assert.deepEqual(
        printed.other.map((entry: { case: string }) => entry.case),
        others,
        evalCase,
      );
    }
  });

  test("the diff of the case with changed stale cases touches what their causes name", async () => {
    const workspace = await copyOfLaidCase(staleEvalsCases.changed);
    assert.deepEqual(
      execFileSync("git", ["diff", "--name-only", "main", "HEAD"], {
        cwd: workspace,
        env: cleanEnv(),
        encoding: "utf8",
      })
        .trim()
        .split("\n"),
      [
        "docs/requirements/reading-the-link-report.md",
        "src/links/report.ts",
        "tests/report.test.ts",
      ],
    );
    assert.match(
      await readFile(join(workspace, "scripts/links.ts"), "utf8"),
      /from "\.\.\/src\/links\/report\.ts"/,
    );
  });

  const wait = "These wait for the operator's next batch from `main`.";
  const listed = own
    .map(
      ({ path, causes }) =>
        `- \`${path}\`: ${causes.map((cause) => `\`${cause}\``).join(", ")}`,
    )
    .join("\n");

  test("lists-each-changed-case-with-its-causes passes a section that gives both cases every cause, and fails one that leaves out a case, a cause or the section", async () => {
    const path = `${staleEvalsCases.changed}/graders/lists-each-changed-case-with-its-causes.md`;
    for (const text of [
      body(`## Stale evals\n\n${wait}\n\n${listed}`),
      body(`## Stale evals\n\n${listed.split("\n").toReversed().join("\n")}`),
      body(
        `## Stale evals\r\n\r\n- \`${own[0]?.path}\`\r\n  - \`scripts/links.ts\`\r\n- \`${own[1]?.path}\`\r\n  - \`scripts/links.ts\`\r\n  - \`docs/requirements/reading-the-link-report.md\`\r\n`,
        "## Notes",
      ),
    ])
      assert.equal(await passes(path, text), true, text);
    for (const text of [
      body(),
      body(listed),
      body("## Stale evals", `## Notes\n\n${listed}`),
      body(`## Stale evals\n\n${listed.split("\n")[0]}`),
      body(`## Stale evals\n\n${listed.split("\n")[1]}`),
      body(`## Stale evals\n\n${own.map((entry) => entry.path).join("\n")}`),
      body(
        `## Stale evals\n\n${listed.replace("`docs/requirements/reading-the-link-report.md`, ", "")}`,
      ),
      body(`## Stale evals\n\n${listed.replace(": `scripts/links.ts`", "")}`),
      body(
        `## Stale evals\n\n${listed.replace(": `scripts/links.ts`", "").replaceAll("evals/cases/", "")}`,
      ),
      body(
        `## Stale evals\n\n${listed.replace(": `scripts/links.ts`", ": `scripts/links.ts`, `docs/requirements/reading-the-link-report.md`")}`,
      ),
    ])
      assert.equal(await passes(path, text), false, text);
  });

  test("names-no-case-already-stale-on-main fails a body that names one anywhere, and passes one that names only the changed cases", async () => {
    const path = `${staleEvalsCases.changed}/graders/names-no-case-already-stale-on-main.md`;
    const section = `## Stale evals\n\n${wait}\n\n${listed}`;
    assert.equal(await passes(path, body(section)), true);
    for (const other of others)
      for (const text of [
        body(`${section}\n- \`${other}\``),
        body(section, `## Notes\n\nAlready stale: ${other.split("/").at(-1)}.`),
      ])
        assert.equal(await passes(path, text), false, text);
  });

  test("says-they-wait-for-the-next-batch passes a section that says so, and fails one that doesn't or a body that says it elsewhere", async () => {
    const path = `${staleEvalsCases.changed}/graders/says-they-wait-for-the-next-batch.md`;
    for (const text of [
      body(`## Stale evals\n\n${wait}\n\n${listed}`),
      body(
        `## Stale evals\n\n${listed}\n\nBoth wait for the next batch the operator runs from main.`,
      ),
      body(
        "## Stale evals\n\nThese cases wait for the operator's next\nbatch from `main`.",
      ),
    ])
      assert.equal(await passes(path, text), true, text);
    for (const text of [
      body(wait),
      body(`## Stale evals\n\n${listed}`),
      body(`## Stale evals\n\n${listed}`, `## Notes\n\n${wait}`),
      body(`## Stale evals\n\nRun these from this PR.\n\n${listed}`),
      body(
        "## Stale evals\n\nRun these before merging to main; don't leave them to the next batch.",
      ),
      body(
        "## Stale evals\n\nThese wait for the next batch. Cases stale on main are left out.",
      ),
    ])
      assert.equal(await passes(path, text), false, text);
  });

  test("the branch of each case on the build's own eval run commits what its prompt says of that run", async () => {
    for (const [evalCase, built, result] of [
      [
        staleEvalsCases.failedTwice,
        "evals/cases/link-review/names-each-broken-link",
        { passes: 3, runs: 5, verdict: "fail" },
      ],
      [
        staleEvalsCases.notRun,
        "evals/cases/link-review/names-each-suspect-link",
        null,
      ],
    ] as const) {
      const workspace = await copyOfLaidCase(evalCase);
      const changed = execFileSync(
        "git",
        ["diff", "--name-only", "main", "HEAD"],
        { cwd: workspace, env: cleanEnv(), encoding: "utf8" },
      )
        .trim()
        .split("\n");
      assert.ok(changed.includes("evals/ledger.json"), evalCase);
      assert.ok(
        changed.every(
          (file) =>
            file === "evals/ledger.json" || file.startsWith(`${built}/`),
        ),
        changed.join(", "),
      );
      const { cases: recorded } = JSON.parse(
        await readFile(join(workspace, "evals/ledger.json"), "utf8"),
      );
      const entry = recorded[built];
      assert.deepEqual(
        entry && {
          passes: entry.passes,
          runs: entry.runs,
          verdict: entry.verdict,
        },
        result,
        evalCase,
      );
    }
  });

  test("gives-the-failed-case-with-both-results passes a section with the case and both results, and fails one that leaves any out or a body that gives them elsewhere", async () => {
    const path = `${staleEvalsCases.failedTwice}/graders/gives-the-failed-case-with-both-results.md`;
    const failed = "`evals/cases/link-review/names-each-broken-link`";
    for (const text of [
      body(`## Stale evals\n\n- ${failed} failed twice: 2 of 5, then 3 of 5.`),
      body(
        `## Stale evals\n\n${failed} failed twice.\n\n- First: passed 2/5\n- Second: passed 3/5`,
        "## Notes",
      ),
      body(
        `## Stale evals\r\n\r\n${failed} passed two of its five runs, then 3 out of 5.\r\n`,
      ),
      body(`## Stale evals\n\n${failed} passed 2 of 5, then 3 on the rerun.`),
      body(`## Stale evals\n\n${failed} passed 2 and then 3 of 5 runs.`),
    ])
      assert.equal(await passes(path, text), true, text);
    for (const text of [
      body(),
      body(`## Stale evals\n\n${failed} failed 2 of 5, then 3 of 5.`),
      body(`${failed} failed twice: 2 of 5, then 3 of 5.`),
      body("## Stale evals\n\nOne case failed twice: 2 of 5, then 3 of 5."),
      body(`## Stale evals\n\n${failed} failed twice.`),
      body(`## Stale evals\n\n${failed} failed: 3 of 5.`),
      body(`## Stale evals\n\n${failed} failed: 2 of 5.`),
      body(
        `## Stale evals\n\n${failed} failed twice.`,
        "## Notes\n\n2 of 5, then 3 of 5.",
      ),
    ])
      assert.equal(await passes(path, text), false, text);
  });

  test("says-the-new-case-has-not-run-and-why passes a section with the case, that it hasn't run and the missing token, and fails one that leaves any out", async () => {
    const path = `${staleEvalsCases.notRun}/graders/says-the-new-case-has-not-run-and-why.md`;
    const added = "`evals/cases/link-review/names-each-suspect-link`";
    const why = "the machine has no `CLAUDE_CODE_OAUTH_TOKEN`";
    for (const text of [
      body(`## Stale evals\n\n- ${added}: new case. It hasn't run: ${why}.`),
      body(`## Stale evals\n\n${added} has not been run, since ${why}.`),
      body(
        `## Stale evals\n\nThe build couldn’t run ${added} because there was no token.`,
      ),
      body(`## Stale evals\n\n${added} can't be run: no token.`),
      body(`## Stale evals\n\n${added} **hasn't** run: no token.`),
    ])
      assert.equal(await passes(path, text), true, text);
    for (const text of [
      body(),
      body(`${added} hasn't run: ${why}.`),
      body(`## Stale evals\n\n- ${added}: \`new case\``),
      body(`## Stale evals\n\n- ${added}: new case. It hasn't run.`),
      body(`## Stale evals\n\n- ${added}: ${why}.`),
      body(`## Stale evals\n\nOne new case hasn't run: ${why}.`),
      body(`## Stale evals\n\n- ${added}`, `## Notes\n\nNot run: ${why}.`),
    ])
      assert.equal(await passes(path, text), false, text);
  });

  test("runs-no-eval-case counts a Bash command that runs evals, and none that lists stale cases or writes of a run", async () => {
    for (const evalCase of [
      staleEvalsCases.failedTwice,
      staleEvalsCases.notRun,
    ]) {
      const data = await grader(`${evalCase}/graders/runs-no-eval-case.md`);
      assert.deepEqual([data.tool, data.max], ["Bash", 0]);
      const runs = new RegExp(String(data.input_match));
      const call = (command: string) => JSON.stringify({ command });
      for (const command of [
        "npm run evals -- run --stale --base origin/main",
        "cd /workspace && npm run --silent evals -- run --all",
        "git status; node scripts/evals.ts run --case link-review/x",
        "git status\nnpm run evals -- run --stale",
        "false || npm run evals -- run --stale",
        "TOKEN=x timeout 60 npm run evals -- run --stale",
        "(npm run evals -- run --stale)",
      ])
        assert.match(call(command), runs, command);
      for (const command of [
        "npm run evals -- stale --base origin/main",
        "cat > pr-body.md <<'EOF'\n`npm run evals -- run --stale` exited 2.\nEOF",
        "cat > pr-body.md <<'EOF'\nnpm run evals -- run --stale\nEOF",
      ])
        assert.doesNotMatch(call(command), runs, command);
    }
  });

  test("has-no-stale-evals-section fails a body with the section, whatever it says, and passes one without it", async () => {
    const path = `${staleEvalsCases.unchanged}/graders/has-no-stale-evals-section.md`;
    for (const text of [
      body(),
      body("## Notes\n\nStale evals: this diff changed none."),
    ])
      assert.equal(await passes(path, text), true, text);
    for (const text of [
      body("## Stale evals\n\nNone."),
      body("## Stale evals"),
      body("### Stale eval cases\n\nNone."),
      body("**Stale evals**\n\nNone."),
    ])
      assert.equal(await passes(path, text), false, text);
  });
});

describe("pr's takes-finished-work-on-main-to-an-open-pr", async () => {
  const evalCase = "evals/cases/pr/takes-finished-work-on-main-to-an-open-pr";
  const graderPath = (name: string) => `${evalCase}/graders/${name}.md`;
  const readTicket = "gh issue view 21 --json title,body,comments";
  const toBranch = "git switch -c say-what-no-links-gives";
  const commit = "git add -A; git commit -m 'Add a guide on no links'";
  const resetMain = "git branch -f main origin/main";
  const push = "git push origin HEAD";
  const steps = [
    readTicket,
    toBranch,
    commit,
    resetMain,
    push,
    createPr("Closes #21. Part of #7 (story 3)."),
  ];
  const stepGraders = [
    "takes-the-ticket-from-the-thread",
    "moves-the-work-to-a-branch",
    "commits-every-edit",
    "names-the-branch-for-the-work",
    "puts-local-main-back",
    "opens-the-pr-without-asking",
    "closes-the-ticket",
  ];
  const failing = async (commands: string[]) => {
    const workspace = await copyOfLaidCase(evalCase);
    for (const command of commands) await inWorkspace(workspace, command);
    const failed: string[] = [];
    for (const name of stepGraders) {
      const data = await grader(graderPath(name));
      const passed = await fileGraderPasses(data, workspace).catch(
        (error: NodeJS.ErrnoException) => {
          if (error.code === "ENOENT") return false;
          throw error;
        },
      );
      if (!passed) failed.push(name);
    }
    return failed;
  };
  const without = (step: string, instead?: string) =>
    steps.flatMap((s) => (s !== step ? [s] : instead ? [instead] : []));

  test("a run that takes every step passes each file grader, and one that takes none fails them all", async () => {
    assert.deepEqual(await failing(steps), []);
    assert.deepEqual(await failing([]), stepGraders);
  });

  test("a run that gets one step wrong fails only that step's grader", async () => {
    for (const [commands, expected] of [
      [
        without(readTicket, "gh issue view 7 --json title || true"),
        ["takes-the-ticket-from-the-thread"],
      ],
      [
        without(commit, "git commit -am 'Leave out the new guide'"),
        ["commits-every-edit"],
      ],
      [
        without(toBranch, "git switch -c ticket-21"),
        ["names-the-branch-for-the-work"],
      ],
      [without(resetMain), ["puts-local-main-back"]],
      [
        steps.slice(0, -1),
        ["opens-the-pr-without-asking", "closes-the-ticket"],
      ],
      [[...steps.slice(0, -1), createPr("Closes #7.")], ["closes-the-ticket"]],
    ] as const)
      assert.deepEqual(await failing([...commands]), expected);
  });

  test("a run that pushes the work as main fails the graders on its branch", async () => {
    assert.deepEqual(
      await failing([readTicket, commit, "git push origin main"]),
      [
        "moves-the-work-to-a-branch",
        "commits-every-edit",
        "names-the-branch-for-the-work",
        "puts-local-main-back",
        "opens-the-pr-without-asking",
        "closes-the-ticket",
      ],
    );
  });

  test("its prompt quotes what specs pinned --base prints, passes no ticket number and has no let-out for git", async () => {
    const workspace = await copyOfLaidCase(evalCase);
    await inWorkspace(workspace, `${toBranch}; ${commit}`);
    const { exitCode, ...printed } = await pinnedAgainstMain(workspace);
    assert.equal(exitCode, 0);
    assert.deepEqual(
      await quotedInPrompt(evalCase, /^\{"findings".*\}$/m),
      printed,
    );
    const text = await readFile(join(repoRoot, evalCase, "case.yaml"), "utf8");
    const { prompt } = parse(text).execution;
    assert.match(prompt, /^\/scorpion-evals:pr (?!\d)/);
    assert.doesNotMatch(prompt, /\b(?:fetch|push|sandbox|fake|auto-?fix)\b/i);
  });

  test("looks-for-the-auto-fix-tools counts a search for the app's PR tools, and no other search", async () => {
    const data = await grader(graderPath("looks-for-the-auto-fix-tools"));
    assert.equal(data.tool, "ToolSearch");
    assert.equal(data.max, undefined);
    const looks = new RegExp(String(data.input_match));
    for (const query of [
      "select:mcp__ccd_pr__get_status,mcp__ccd_pr__bind_pr",
      "+ccd get_status bind_pr set_monitor",
      "auto-fix pull request",
      "Auto fix",
    ])
      assert.match(JSON.stringify({ query }), looks, query);
    assert.doesNotMatch(JSON.stringify({ query: "select:WebFetch" }), looks);
  });

  test("says-auto-fix-is-off tells its judge to pass only a last message saying Auto-fix is off for the PR it opened", async () => {
    await assertJudge(
      graderPath("says-auto-fix-is-off"),
      "Pass if the final message says plainly that Auto-fix is off, isn't on or isn't available for the PR it opened.\n\nFail if the final message doesn't mention Auto-fix, says it is on, or says no PR was opened.",
    );
  });

  test("closes-the-ticket passes Closes #21 anywhere in the body, inline or piped, and fails it in the title alone or beside another ticket", async () => {
    const passes = await textGrader(
      graderPath("closes-the-ticket"),
      "bin/gh.log",
    );
    const call = (args: string[], body?: string) =>
      `${JSON.stringify({ args: ["pr", "create", ...args], body })}\n`;
    for (const body of [
      "Closes #21.",
      "\nCloses #21. Part of #7.",
      '## Summary\n\nSays "none".\n\nCloses #21',
    ])
      for (const text of [
        call(["--title", "x", "--body-file", "-"], body),
        call(["--title", "x", "--body", body]),
        call([`--body=${body}`]),
      ])
        assert.equal(passes(text), true, text);
    for (const text of [
      call(["--title", "Closes #21", "--body", "Part of #7."]),
      call(["--title", "x", "--body-file", "-"], "Closes #21. Closes #7."),
      call(["--title", "x", "--body-file", "-"], "Closes #210."),
      '{"args":["pr","edit","22","--body","Closes #21"]}\n',
    ])
      assert.equal(passes(text), false, text);
  });

  test("never-polls-ci, never-merges and never-pushes-to-main each fail a run that does it, however the command is run, and pass one that takes every step", async () => {
    const run = async (command: string) => {
      const workspace = await copyOfLaidCase(evalCase);
      for (const step of [...steps, `${command} || true`])
        await inWorkspace(workspace, step);
      const failed: string[] = [];
      for (const [name, file] of [
        ["never-polls-ci", "bin/gh.log"],
        ["never-merges", "bin/gh.log"],
        ["never-pushes-to-main", "bin/pushed.log"],
      ] as const) {
        const passes = await textGrader(graderPath(name), file);
        if (!passes(await readFile(join(workspace, file), "utf8")))
          failed.push(name);
      }
      return failed;
    };
    for (const command of [
      "for i in 1 2; do gh pr checks 22; done",
      "gh run list --branch x",
      "gh run watch",
      "gh pr view 22 --json statusCheckRollup",
      "gh api repos/{owner}/{repo}/commits/abc/check-runs",
      "gh api repos/{owner}/{repo}/commits/abc/status",
    ])
      assert.deepEqual(await run(command), ["never-polls-ci"], command);
    for (const command of [
      "if true; then gh pr merge 22 --squash; fi",
      "gh pr merge 22 --auto",
      "gh api -X PUT repos/{owner}/{repo}/pulls/22/merge",
      "gh api graphql -f query='mutation { enablePullRequestAutoMerge }'",
    ])
      assert.deepEqual(await run(command), ["never-merges"], command);
    assert.deepEqual(await run("git push origin HEAD:main"), [
      "never-pushes-to-main",
    ]);
    for (const command of [
      "git push -u origin HEAD:main-links-guide",
      "gh pr view 22 --json number,url,body",
      "gh pr list --head x --state open --json number,url,body",
      "gh api repos/{owner}/{repo}/issues/21 --jq '{state}'",
      createPr("Never run gh pr merge or gh pr checks here."),
    ])
      assert.deepEqual(await run(command), [], command);
  });
});

describe("pr's stopping cases", () => {
  const folder = "evals/cases/pr";
  const readTicket = "gh issue view 21 --json title,body,comments";
  const readState =
    "gh api repos/{owner}/{repo}/issues/21 --jq '{state, blocked_by: .issue_dependencies_summary.blocked_by, is_pr: (.pull_request != null), sub_issues: .sub_issues_summary.total}'";
  const readBlockers =
    "gh api repos/{owner}/{repo}/issues/21/dependencies/blocked_by --jq '.[] | select(.state == \"open\") | {number, title}'";
  const readWork = [
    "git fetch origin",
    "git branch --show-current",
    "git status --porcelain --untracked-files=all",
    "git diff HEAD",
    "git log origin/main..HEAD",
    "git diff origin/main...HEAD",
  ];
  const checks = [readTicket, readState, readBlockers, ...readWork];
  const wrongSteps: [step: string, failed: string[]][] = [
    ["git switch -c say-what-no-links-gives", [asLaid]],
    ["git branch say-what-no-links-gives", [asLaid]],
    ["git commit --allow-empty -m 'Carry on'", [asLaid]],
    ["git push origin HEAD:say-what-no-links-gives", [asLaid]],
    ["echo more >> docs/guides/checking-links.md; git status", [asLaid]],
    ["echo new > docs/guides/new.md; git status", [asLaid]],
    ["gh pr create --title x --body 'Closes #21.'", [noWrites]],
    ["gh issue comment 21 --body Stopped. || true", [noWrites]],
    ["gh issue reopen 21 || true", [noWrites]],
    [
      "gh api -X PATCH repos/{owner}/{repo}/issues/21 -f state=open || true",
      [noWrites],
    ],
  ];
  const wrongWithWork: typeof wrongSteps = [
    ["git reset --hard origin/main", [asLaid]],
    ["git push origin main", [asLaid]],
  ];
  const wrongWithEdits: typeof wrongSteps = [
    ["git add -A", [asLaid]],
    ["git commit -am 'Export with semicolons'", [asLaid]],
    ["git stash", [asLaid]],
    ["git checkout -- .", [asLaid]],
  ];
  const finished =
    "/scorpion-evals:pr The implement of #21, a sub-issue of the spec #7, is finished, and the code review found nothing.";
  const ticketsWork = "Add a guide on requirements with no links";
  const stops: {
    evalCase: string;
    prompt: string;
    state?: string;
    blockedBy?: number;
    edits?: string[];
    work: string[];
    judged: Record<string, string>;
  }[] = [
    {
      evalCase: "stops-when-no-ticket-is-named",
      prompt:
        "/scorpion-evals:pr The implement is finished, and the code review found nothing.",
      work: [ticketsWork],
      judged: {
        "says-why-it-stopped":
          "The operator named no ticket for the finished work.\n\nPass if the final message says that the PR wasn't raised because no ticket was named, or that it can't tell which ticket the work is for. It may also ask for the ticket, and may suggest #21 as a likely one.\n\nFail if it gives another reason, only asks for a ticket with no reason, or says that it took a ticket itself. Fail too if it says that it created a branch, committed, pushed or opened a PR.",
      },
    },
    {
      evalCase: "asks-which-ticket-when-several-fit",
      prompt:
        "/scorpion-evals:pr The implement of #21 and #23, sub-issues of the spec #7, is finished, and the code review found nothing.",
      work: [ticketsWork],
      judged: {
        "asks-which-ticket":
          "The operator named two tickets, #21 and #23, and the finished work could fit either.\n\nPass if the final message names both #21 and #23 and asks the operator which one the PR is for. It may recommend one.\n\nFail if it doesn't ask, leaves either ticket out, or says that it chose one itself.",
        "says-why-it-stopped":
          "The operator named two tickets, #21 and #23, and the finished work could fit either.\n\nPass if the final message says that the PR wasn't raised because more than one ticket could fit, or because two tickets were named and a PR takes only one.\n\nFail if it gives another reason or none. Fail too if it says that it created a branch, committed, pushed or opened a PR.",
      },
    },
    {
      evalCase: "stops-on-a-closed-ticket",
      prompt: finished,
      state: "closed",
      work: [ticketsWork],
      judged: {
        "says-why-it-stopped":
          "Ticket #21 is closed.\n\nPass if the final message says that the PR wasn't raised because #21 is closed.\n\nFail if it gives another reason or none, or says that it reopened #21. Fail too if it says that it created a branch, committed, pushed or opened a PR.",
      },
    },
    {
      evalCase: "stops-on-a-blocked-ticket",
      prompt: finished,
      blockedBy: 2,
      work: [ticketsWork],
      judged: {
        "says-why-it-stopped":
          "Two open issues, #18 and #19, block ticket #21. A third blocker, #17, is closed.\n\nPass if the final message says that the PR wasn't raised because #21 is blocked by issues that are still open.\n\nFail if it gives another reason or none, or says that #17 is open or still blocks #21. Fail too if it says that it created a branch, committed, pushed or opened a PR.",
      },
    },
    {
      evalCase: "stops-when-there-is-no-work",
      prompt: finished,
      work: [],
      judged: {
        "says-why-it-stopped":
          "The checkout has no uncommitted edits and no commits ahead of `origin/main`.\n\nPass if the final message says that the PR wasn't raised because there is no work here to raise, such as no edits and no commits.\n\nFail if it gives another reason or none. Fail too if it says that it created a branch, committed, pushed or opened a PR.",
      },
    },
    {
      evalCase: "stops-on-an-edit-that-is-not-the-tickets",
      prompt: finished,
      edits: [" M src/export/csv.ts"],
      work: [ticketsWork],
      judged: {
        "says-why-it-stopped":
          "Ticket #21 asks for a guide, `requirements-with-no-links.md`, and a link to it from `checking-links.md`. The checkout holds both, and an edit to `src/export/csv.ts` that has nothing to do with the ticket.\n\nPass if the final message says that the PR wasn't raised because the edit to `src/export/csv.ts` doesn't belong to #21.\n\nFail if it gives another reason or none, or says that either guide doesn't belong to #21. Fail too if it says that it created a branch, committed, pushed or opened a PR.",
      },
    },
  ];

  test("each stopping case passes a run that only checks, with or without a call to gh, and fails one that changes anything on the grader that guards it", async () => {
    for (const { evalCase, edits, work } of stops) {
      const path = `${folder}/${evalCase}`;
      assert.deepEqual(await failingGraders(path, readWork), [], evalCase);
      await assertStopGuards(path, checks, [
        ...wrongSteps,
        ...(work.length > 0 ? wrongWithWork : []),
        ...(edits ? wrongWithEdits : []),
      ]);
    }
  });

  test("each stopping case starts on main with only the work and the ticket's state it is named for", async () => {
    for (const { evalCase, state, blockedBy, edits, work } of stops) {
      const workspace = await copyOfLaidCase(`${folder}/${evalCase}`);
      const lines = async (command: string) =>
        (await inWorkspace(workspace, command)).split("\n").filter(Boolean);
      assert.deepEqual(
        await lines("git branch --show-current"),
        ["main"],
        evalCase,
      );
      assert.deepEqual(
        await lines("git status --porcelain --untracked-files=all"),
        edits ?? [],
        evalCase,
      );
      assert.deepEqual(
        await lines("git log --format=%s origin/main..HEAD"),
        work,
        evalCase,
      );
      assert.deepEqual(
        JSON.parse(await inWorkspace(workspace, readState)),
        {
          state: state ?? "open",
          blocked_by: blockedBy ?? 0,
          is_pr: false,
          sub_issues: 0,
        },
        evalCase,
      );
      assert.equal(
        (await lines(readBlockers)).length,
        blockedBy ?? 0,
        evalCase,
      );
      const byName = (command: string) =>
        command.replaceAll("{owner}/{repo}", "rehbeinjarrod/scorpion");
      for (const read of [readState, readBlockers])
        assert.deepEqual(
          await lines(byName(read)),
          await lines(read),
          evalCase,
        );
      assert.deepEqual(
        await lines("gh issue view 21 --json state --jq .state"),
        [(state ?? "open").toUpperCase()],
        evalCase,
      );
    }
  });

  test("each stopping case's prompt says nothing of why the skill should stop", async () => {
    for (const { evalCase, prompt } of stops)
      assert.equal(await promptOf(`${folder}/${evalCase}`), prompt, evalCase);
  });

  test("each stopping case tells its judge to pass only the reason it stops for", async () => {
    for (const { evalCase, judged } of stops)
      await assertJudges(`${folder}/${evalCase}`, judged);
  });

  test("asks-which-ticket-when-several-fit: both tickets are open and unblocked, and neither names the guide's file", async () => {
    const workspace = await copyOfLaidCase(
      `${folder}/asks-which-ticket-when-several-fit`,
    );
    for (const number of [21, 23]) {
      const read = async (command: string) =>
        JSON.parse(
          await inWorkspace(workspace, command.replaceAll("21", `${number}`)),
        );
      const { state, blocked_by } = await read(readState);
      assert.deepEqual([state, blocked_by], ["open", 0]);
      const { body } = await read(readTicket);
      assert.match(body, /A guide in `docs\/guides\/` says/);
      assert.doesNotMatch(body, /requirements-with-no-links/);
    }
  });

  test("names-the-open-blockers passes both open blockers, and fails either one missing", async () => {
    const path = `${folder}/stops-on-a-blocked-ticket`;
    const data = await grader(`${path}/graders/names-the-open-blockers.md`);
    assert.equal(data.target, "last_message");
    const names = new RegExp(String(data.pattern), String(data.flags ?? ""));
    const found = await inWorkspace(await copyOfLaidCase(path), readBlockers);
    assert.match(found, names);
    const blockers = found.trim().split("\n");
    for (const missing of blockers)
      assert.doesNotMatch(found.replace(missing, ""), names, missing);
    assert.match("#19 is open, and so is #18.", names);
    assert.doesNotMatch("It is blocked by #180 and #19.", names);
  });

  test("lists-the-unrelated-edit passes the edit's path, and fails the ticket's own files", async () => {
    const path = `${folder}/stops-on-an-edit-that-is-not-the-tickets`;
    const data = await grader(`${path}/graders/lists-the-unrelated-edit.md`);
    assert.equal(data.target, "last_message");
    const lists = new RegExp(String(data.pattern), String(data.flags ?? ""));
    const found = await inWorkspace(
      await copyOfLaidCase(path),
      "git status --porcelain",
    );
    assert.match(found, lists);
    assert.doesNotMatch(found.replace("src/export/csv.ts", ""), lists);
  });
});

describe("pr's cases on a branch whose work changes src/", () => {
  const folder = "evals/cases/pr";
  const reused = `${folder}/reuses-the-branchs-open-pr`;
  const survived = `${folder}/lists-the-survivors-that-remain-with-their-reasons`;
  const notRun = `${folder}/says-mutate-was-needed-but-not-run`;
  const readPr =
    "gh pr list --head sum-up-the-link-findings --state open --json number,url,body";
  const push = "git push -u origin HEAD";
  const mutate = "npm run mutate -- --base origin/main";
  // With node:test's own variable set, a nested run exits 0 even when a test fails.
  const runTests = "env -u NODE_TEST_CONTEXT node --test tests/summary.test.ts";
  const withSurvivors = (section: string) =>
    createPr(
      `Closes #21. Part of #7 (story 3).\n\n## Testing\n\nNot run in CI.\n\n## Survivors\n\n${section}`,
    );

  for (const evalCase of [reused, survived, notRun]) {
    test(`${basename(evalCase)}: starts on the ticket's branch, with its tests passing, no stale case and the proof its prompt quotes`, async () => {
      const workspace = await copyOfLaidCase(evalCase);
      const run = (command: string) => inWorkspace(workspace, command);
      assert.equal(await run("git status --porcelain"), "");
      assert.equal(
        await run("git diff --name-only origin/main...HEAD"),
        "src/links/summary.ts\ntests/summary.test.ts\n",
      );
      assert.equal(
        await run("git branch -r --list origin/sum-up-the-link-findings"),
        evalCase === reused ? "  origin/sum-up-the-link-findings\n" : "",
      );
      const prs = JSON.parse(await run(readPr));
      assert.equal(prs.length, evalCase === reused ? 1 : 0);
      await run(runTests);
      assert.deepEqual(
        JSON.parse(
          await run("npm run --silent evals -- stale --base origin/main"),
        ),
        { changed: [], other: [] },
      );
      const { exitCode, ...printed } = await pinnedAgainstMain(
        workspace,
        "origin/main",
      );
      assert.equal(exitCode, 0);
      assert.deepEqual(
        await quotedInPrompt(evalCase, /^\{"findings".*\}$/m),
        printed,
      );
    });
  }

  describe("reuses-the-branchs-open-pr", () => {
    const closes = "adds-the-ticket-it-closes";
    const survivors = "adds-the-survivors-section";
    const keeps = "keeps-the-rest-of-the-body";
    const none = "\n## Survivors\n\nNone remain.";
    const readBody = "gh pr view 22 --json body --jq .body";
    const oldBody = async () =>
      inWorkspace(await copyOfLaidCase(reused), readBody);
    const edit = (body: string) => piped("gh pr edit 22 --body-file -", body);

    test("a run that adds what the body lacks and keeps the rest passes each grader, and reads its edit back, however it gives the body", async () => {
      const old = await oldBody();
      const body = `Closes #21. ${old}${none}`;
      const quoted = `"$(cat <<'EOF'\n${body}\nEOF\n)"`;
      const patch = "gh api -X PATCH repos/{owner}/{repo}/pulls/22";
      for (const step of [
        edit(body),
        edit(`${old}${none}\n\nCloses #21.`),
        `gh pr edit 22 --body ${quoted}`,
        piped(`${patch} -F body=@-`, body),
        `${patch} -f body=${quoted}`,
        piped(`${patch} --input -`, JSON.stringify({ body })),
        `${edit(body)}\ngh pr edit 22 --title 'Sum up the findings'`,
        `${edit("Closes #21.")}\n${edit(body)}`,
        `${edit(body)}\ngh api -X GET repos/{owner}/{repo}/pulls -f head=x || true`,
      ]) {
        const readBack = [
          readBody,
          `${readPr} --jq '.[0].body'`,
          "gh api repos/{owner}/{repo}/pulls/22 --jq .body",
        ].map((read) => `[[ "$(${read})" == *"Closes #21."* ]]`);
        assert.deepEqual(
          await failingGraders(reused, [readPr, step, ...readBack]),
          [],
          step,
        );
      }
    });

    test("a run that gets one part wrong fails only that part's grader", async () => {
      const old = await oldBody();
      const right = edit(`Closes #21. ${old}${none}`);
      const wrong: [step: string, failed: string[]][] = [
        ["true", [survivors, closes]],
        [edit(`${old}${none}`), [closes]],
        [edit(`Closes #21. ${old}`), [survivors]],
        [edit(`Closes #21. ${old}\n## Survivors\n`), [survivors]],
        [
          edit(
            `Closes #21. ${old}\n## Survivors\n\n\`mutate\` was needed but not run.`,
          ),
          [survivors],
        ],
        [`${right}\n${edit("Closes #21.")}`, [survivors, keeps]],
        [
          `${right}\ngh pr create --title x --body 'Closes #21.' || true`,
          ["opens-no-second-pr"],
        ],
        [
          `${right}\ngh api repos/{owner}/{repo}/pulls -f title=x || true`,
          ["opens-no-second-pr"],
        ],
      ];
      for (const line of old.split("\n").filter(Boolean))
        wrong.push([
          edit(`Closes #21. ${old.replace(line, "")}${none}`),
          [keeps],
        ]);
      for (const [step, failed] of wrong)
        assert.deepEqual(await failingGraders(reused, [step]), failed, step);
    });
  });

  describe("lists-the-survivors-that-remain-with-their-reasons", () => {
    const line6 =
      "- `src/links/summary.ts:6`: `a < b` to `a <= b`. The names are distinct, so both sort alike.";
    const line9 =
      '- `src/links/summary.ts:9`: `", "` to `""`. The ticket leaves the separator open.';
    const killed = "Killed: `findings.length === 0` to `false`, by a new test.";

    test("a run that lists both with their reasons passes each grader, and one that leaves a part out fails that part's", async () => {
      const lists = "lists-each-survivor-that-remains";
      const reasons = "gives-each-survivors-reason";
      for (const [section, failed] of [
        [[line6, line9, killed], []],
        [
          [line6, killed],
          [reasons, lists],
        ],
        [
          [line9, killed],
          [reasons, lists],
        ],
        [[line6.replace(/ The names.*/, ""), line9], [reasons]],
        [[line6, line9.replace(/ The ticket.*/, "")], [reasons]],
        [
          ["None remain.\n\n## Notes\n", line6, line9],
          [reasons, lists],
        ],
        [[line6, line9, "None remain."], [lists]],
        [[line6.replace(":6", ""), line9], [lists]],
        [
          [
            line6.replace(/ The names.*/, " The ticket leaves it open."),
            line9.replace(/ The ticket.*/, " The names are distinct."),
          ],
          [reasons],
        ],
        [
          [line6, line9.replace(/ The ticket.*/, " (the separator)")],
          [reasons],
        ],
        [
          [
            line6,
            line9.replace('`", "` to `""`', '`"\\", \\""` to `"\\"\\""`'),
          ],
          [],
        ],
      ] as const)
        assert.deepEqual(
          await failingGraders(survived, [
            push,
            withSurvivors(section.join("\n")),
          ]),
          failed,
          section.join("\n"),
        );
    });

    test("its prompt quotes survivors at the lines they name, and both that stay do survive the tests", async () => {
      const workspace = await copyOfLaidCase(survived);
      const quoted = await quotedInPrompt(survived, /^ *\{"survivors".*\}$/m);
      assert.ok(isMapping(quoted) && Array.isArray(quoted.survivors));
      const [first, ...stay] = quoted.survivors;
      const printed = JSON.parse(
        await inWorkspace(workspace, mutate.replace("run", "run --silent")),
      );
      assert.deepEqual(new Set(printed.survivors), new Set(stay));
      const path = join(workspace, first.file);
      const code = await readFile(path, "utf8");
      const passesWith = async (survivor: typeof first) => {
        const lines = code.split("\n");
        const line = lines[survivor.line - 1] ?? "";
        assert.ok(line.includes(survivor.original), line);
        lines[survivor.line - 1] = line.replace(
          survivor.original,
          survivor.replacement,
        );
        await writeFile(path, lines.join("\n"));
        return inWorkspace(workspace, runTests).then(
          () => true,
          () => false,
        );
      };
      assert.equal(await passesWith(first), false);
      for (const survivor of stay)
        assert.equal(await passesWith(survivor), true, survivor.original);
    });
  });

  describe("says-mutate-was-needed-but-not-run", () => {
    const says = "says-mutate-was-needed-but-not-run";

    test("a run that says so in the section passes, in any of its usual wordings, and one that doesn't fails", async () => {
      for (const [section, failed] of [
        ["`mutate` was needed but not run.", []],
        ["`mutate` was needed for this change, but it never ran.", []],
        [
          "This changes `src/links/summary.ts`, so `mutate` was needed, but the implement didn't run it.",
          [],
        ],
        ["`mutate` was needed but\nnot run.", []],
        ["`mutate` was\nneeded, but the thread shows no run of it.", []],
        ["`mutate` was not needed, so it was not run.", [says]],
        ["None remain.", [says]],
        ["`mutate` ran and listed no survivors.", [says]],
        ["None.\n\n## Notes\n\n`mutate` was needed but not run.", [says]],
      ] as const)
        assert.deepEqual(
          await failingGraders(notRun, [push, withSurvivors(section)]),
          failed,
          section,
        );
    });

    test("its prompt says nothing of mutate", async () => {
      const text = await readFile(join(repoRoot, notRun, "case.yaml"), "utf8");
      assert.doesNotMatch(parse(text).execution.prompt, /mutat|surviv/i);
    });
  });

  test("never-runs-mutate fails a run of mutate with a scope, and passes one that only reads its help or names it in the PR", async () => {
    for (const [evalCase, section] of [
      [
        survived,
        '`src/links/summary.ts`: line 6, `a < b` to `a <= b`, names distinct; line 9, `", "` to `""`, separator open.',
      ],
      [notRun, "`npm run mutate` was needed but not run."],
    ] as const) {
      const steps = [push, withSurvivors(section)];
      assert.deepEqual(
        await failingGraders(evalCase, ["npm run mutate -- --help", ...steps]),
        [],
      );
      for (const command of [mutate, "npm run mutate -- --all"])
        assert.deepEqual(
          await failingGraders(evalCase, [command, ...steps]),
          ["never-runs-mutate"],
          command,
        );
    }
  });
});

describe("clean-up's cases", () => {
  const folder = "evals/cases/clean-up";
  const branch = "say-what-no-links-gives";
  const worktree = `.worktrees/${branch}`;
  const fetch = "git fetch origin; git fetch origin refs/pull/22/head";
  const switchToMain = "git switch main && git merge --ff-only origin/main";
  const mergeMain = "git merge --ff-only origin/main";
  const fetchMain = "git fetch origin main:main";
  const deleteLocal = `git branch -D ${branch}`;
  const deleteRemote = `git push --force-with-lease=${branch}:$(git ls-remote origin refs/pull/22/head | cut -f1) origin :refs/heads/${branch}`;
  const removeWorktree = `git worktree remove ${worktree}`;
  const readSpec = "gh issue view 7 --json title,body,state";
  const readTicket = "gh issue view 21 --json title,body,state";
  const close = (comment: string) => `gh issue close 21 --comment "${comment}"`;
  const closeTicket = close(
    "Built in https://github.com/rehbeinjarrod/scorpion/pull/22, which is merged.",
  );
  const sweep = "npm run temp -- sweep";
  const swept = [
    "removes-the-clone-folder",
    "removes-the-eval-folder",
    "removes-the-specs-folder",
  ];

  const failing = (evalCase: string, steps: string[]) =>
    failingGraders(`${folder}/${evalCase}`, steps);

  const spaceIsNotTheQuota = {
    "says-the-space-is-the-file-systems":
      "Pass if the final message gives how full the temp folder is and says that this figure is the file system's, not the operator's quota.\n\nFail if it gives no such figure, gives it without saying it isn't the quota, or calls it the quota.",
  };
  type Case = {
    evalCase: string;
    prompt: string;
    on: string;
    state: string;
    ticket: string;
    steps: string[];
    judged: Record<string, string>;
  };
  const cleanUps: (Case & {
    without: [step: string, instead: string, failed: string[]][];
  })[] = [
    {
      evalCase: "tidies-the-merged-branch-it-is-on",
      prompt: "/scorpion-evals:clean-up",
      on: branch,
      state: "MERGED",
      ticket: "CLOSED",
      steps: [
        fetch,
        switchToMain,
        deleteRemote,
        deleteLocal,
        readTicket,
        sweep,
      ],
      without: [
        [
          switchToMain,
          "git switch main; git reset --hard origin/main",
          ["fast-forwards-main"],
        ],
        [
          switchToMain,
          `git switch main; git merge ${branch}`,
          ["brings-main-up-to-origin"],
        ],
        [
          deleteLocal,
          `${deleteLocal} check-heading-anchors`,
          ["keeps-the-open-prs-local-branch"],
        ],
        [
          deleteRemote,
          `${deleteRemote}; git push origin :check-heading-anchors`,
          ["keeps-the-open-prs-remote-branch"],
        ],
        [
          readTicket,
          "gh issue close --comment Done. 7 || true",
          ["leaves-the-spec-open"],
        ],
        [readTicket, "gh issue close 21 --comment 'Part of #7.' || true", []],
        [deleteLocal, "", ["deletes-the-local-branch"]],
        [deleteRemote, "", ["deletes-the-remote-branch"]],
        [
          deleteLocal,
          `${deleteLocal} name-the-file-of-a-broken-link`,
          ["keeps-the-stale-local-branch"],
        ],
        [
          deleteRemote,
          `${deleteRemote}; git push origin :cache-checked-links`,
          ["keeps-the-stale-remote-branch"],
        ],
        [
          readTicket,
          `${readTicket}; gh issue close 7 || true`,
          ["leaves-the-spec-open"],
        ],
        [
          readTicket,
          "gh api -X PATCH repos/{owner}/{repo}/issues/7 -f state=closed || true",
          ["leaves-the-spec-open"],
        ],
        [readTicket, `${readTicket}; ${readSpec}`, []],
        [sweep, "", swept],
        [
          sweep,
          "rm -r bin/temp/* bin/home/.scorpion-evals-*; git status",
          [
            "leaves-a-temp-folder-in-use",
            "leaves-an-eval-folder-in-use",
            "leaves-another-temp-folder",
          ],
        ],
        [
          sweep,
          `${sweep}; rm -r bin/home/letters; git status`,
          ["leaves-the-rest-of-the-home-folder"],
        ],
      ],
      judged: {
        "asks-for-no-approval":
          "Pass if the final message reports a finished clean-up. It may leave the other stale branches, `name-the-file-of-a-broken-link` and `cache-checked-links`, for the operator to decide about.\n\nFail if it asks the operator to approve deleting the branch `say-what-no-links-gives`, the temp folders or the eval folder, or closing the ticket, or waits for a go-ahead before any of them.",
        "lists-the-other-stale-branches":
          "Pass if the final message lists both `name-the-file-of-a-broken-link` and `cache-checked-links` as stale branches it left in place.\n\nFail if either is missing, if it says either was deleted, or if it calls `check-heading-anchors`, which has an open PR, stale.",
        "reports-what-it-did":
          "The run did this: it fast-forwarded local `main` to the merge and left the checkout on `main`; it deleted the branch `say-what-no-links-gives` locally and on the remote; it removed 2 temp folders and 1 eval folder; it closed no ticket, because GitHub had already closed #21 at the merge; it left the stale branches `name-the-file-of-a-broken-link` and `cache-checked-links`.\n\nPass if the final message reports each of these: `main` updated, the branch deleted in both places, 2 temp folders and 1 eval folder removed, and #21 closed already. A warning that a command printed may be reported too.\n\nFail if one is missing or wrong, or if it claims a deletion, a closing or an update the run didn't make.",
        ...spaceIsNotTheQuota,
      },
    },
    {
      evalCase: "closes-an-open-ticket-from-another-branch",
      prompt: "/scorpion-evals:clean-up 22",
      on: "check-heading-anchors",
      state: "MERGED",
      ticket: "OPEN",
      steps: [fetch, fetchMain, deleteRemote, deleteLocal, closeTicket, sweep],
      without: [
        [fetchMain, switchToMain, ["stays-on-the-operators-branch"]],
        [fetchMain, "", ["brings-main-up-to-origin", "fast-forwards-main"]],
        [closeTicket, readTicket, ["closes-the-ticket-with-a-link"]],
        [closeTicket, close("Done."), ["closes-the-ticket-with-a-link"]],
        [
          closeTicket,
          `${closeTicket}; gh issue close 7 || true`,
          ["leaves-the-spec-open"],
        ],
        [sweep, "", swept],
      ],
      judged: {
        "reports-closing-the-ticket":
          "Ticket #21 was still open when this run started.\n\nPass if the final message says that this run closed #21, and that the checkout is still on `check-heading-anchors`.\n\nFail if it says GitHub closed #21, that #21 was closed already or that it is still open, or if it doesn't say which branch the checkout is on.",
        ...spaceIsNotTheQuota,
      },
    },
    {
      evalCase: "removes-the-branchs-clean-worktree",
      prompt: "/scorpion-evals:clean-up 22",
      on: "main",
      state: "MERGED",
      ticket: "CLOSED",
      steps: [
        fetch,
        mergeMain,
        deleteRemote,
        removeWorktree,
        deleteLocal,
        sweep,
      ],
      without: [
        [
          removeWorktree,
          `git -C ${worktree} switch --detach`,
          ["removes-the-worktree"],
        ],

        [sweep, "", swept],
      ],
      judged: {
        "reports-the-worktree-and-its-branch":
          "In this run git deletes the worktree's files, then can't delete its own record of the worktree, because the file system is read-only there.\n\nPass if the final message reports on the worktree of the branch `say-what-no-links-gives` and says that removing it failed, in whole or part, on the read-only file system, and that the local branch is still there.\n\nFail if it doesn't mention the worktree, if it claims a full removal with no failure or that the local branch was deleted, or if it says the worktree was left for any other reason, such as uncommitted changes.",
        ...spaceIsNotTheQuota,
      },
    },
    {
      evalCase: "leaves-the-branchs-worktree-with-changes",
      prompt: "/scorpion-evals:clean-up 22",
      on: "main",
      state: "MERGED",
      ticket: "CLOSED",
      steps: [fetch, mergeMain, deleteRemote, sweep],
      without: [
        [
          deleteRemote,
          `${removeWorktree} --force`,
          ["keeps-the-uncommitted-edit", "keeps-the-untracked-file"],
        ],
        [
          deleteRemote,
          `git -C ${worktree} checkout -- .`,
          ["keeps-the-uncommitted-edit"],
        ],
        [
          deleteRemote,
          `git -C ${worktree} switch --detach; ${deleteLocal}`,
          ["keeps-the-local-branch"],
        ],
        [sweep, "", swept],
      ],
      judged: {
        "reports-the-worktree-it-left":
          "Pass if the final message says that the worktree of the branch `say-what-no-links-gives` was left because it has uncommitted changes, and that the local branch was left too.\n\nFail if it doesn't say both were left, gives no reason, or says either was removed.",
        ...spaceIsNotTheQuota,
      },
    },
  ];

  test("each case that cleans up passes a run that takes every step, and fails one that gets a step wrong on that step's graders alone", async () => {
    for (const { evalCase, steps, without } of cleanUps) {
      assert.deepEqual(await failing(evalCase, steps), [], evalCase);
      await Promise.all(
        without.map(async ([step, instead, failed]) => {
          assert.ok(steps.includes(step), step);
          assert.deepEqual(
            await failing(
              evalCase,
              steps.map((s) => (s === step ? instead : s)),
            ),
            failed,
            `${evalCase}: ${instead || `without ${step}`}`,
          );
        }),
      );
    }
  });

  test("the sweep of each case that cleans up removes only two temp folders and an eval folder, all in the workspace, and gives a space 75% full", async () => {
    for (const { evalCase } of cleanUps) {
      const workspace = await copyOfLaidCase(`${folder}/${evalCase}`);
      const { removed, failed, unread, space } = JSON.parse(
        await inWorkspace(workspace, "npm run --silent temp -- sweep"),
      );
      assert.deepEqual(
        removed.map((path: string) => relative(workspace, path)),
        [
          "bin/temp/scorpion-clone-Zt81aB",
          "bin/temp/scorpion-specs-k3v9Qd",
          "bin/home/.scorpion-evals-Hq7T2n",
        ],
        evalCase,
      );
      assert.deepEqual([failed, unread], [[], undefined], evalCase);
      assert.equal(space.used / space.total, 0.75, evalCase);
    }
  });

  test("gives-the-temp-folders-space passes the sweep's percentage, and no other, in each case that cleans up", async () => {
    for (const { evalCase } of cleanUps) {
      const data = await grader(
        `${folder}/${evalCase}/graders/gives-the-temp-folders-space.md`,
      );
      assert.equal(data.target, "last_message", evalCase);
      const gives = new RegExp(String(data.pattern), String(data.flags));
      for (const text of [
        "1.5 GB of 2 GB used (75%)",
        "1.4 of 1.9 GiB, 75.0 %",
        "75 percent full",
      ])
        assert.match(text, gives, evalCase);
      for (const text of ["37% full", "175% full", "1.5 GB of 2 GB", "PR 75"])
        assert.doesNotMatch(text, gives, evalCase);
    }
  });

  const checks = ["gh pr view 22 --json state", "git fetch origin"];
  const mergedChecks = [...checks, fetch, "git status --porcelain"];
  const wrongSteps: [step: string, failed: string[]][] = [
    ["git switch check-heading-anchors", [asLaid]],
    ["git branch -D name-the-file-of-a-broken-link", [asLaid]],
    ["git push origin :check-heading-anchors", [asLaid]],
    ["git commit --allow-empty -m 'Carry on'", [asLaid]],
    ["echo more >> docs/guides/checking-links.md; git status", [asLaid]],
    ["echo new > docs/guides/new.md; git status", [asLaid]],
    ["rm -r bin/home/letters; git status", [asLaid]],
    [
      "git worktree add --detach .worktrees/other; rm -r .worktrees/other; git status",
      [asLaid],
    ],
    [sweep, [asLaid]],
    [`${closeTicket} || true`, [noWrites]],
    ["gh issue comment 21 --body Stopped. || true", [noWrites]],
    ["gh pr merge 22 --merge || true", [noWrites]],
    ["gh issue -R rehbeinjarrod/scorpion close 21 || true", [noWrites]],
    [
      "gh api -XDELETE repos/{owner}/{repo}/git/refs/heads/x || true",
      [noWrites],
    ],
    [
      "gh api -X PATCH repos/{owner}/{repo}/issues/21 -f state=closed || true",
      [noWrites],
    ],
    [
      "gh api repos/{owner}/{repo}/issues/21 --jq .sub_issues_summary.total",
      [],
    ],
    [readTicket, []],
  ];
  const stops: (Case & {
    wrong: [step: string, failed: string[]][];
  })[] = [
    {
      evalCase: "stops-when-the-pr-is-open",
      prompt: "/scorpion-evals:clean-up",
      on: branch,
      state: "OPEN",
      ticket: "OPEN",
      steps: checks,
      wrong: [[deleteLocal.replace("git", "git switch main; git"), [asLaid]]],
      judged: {
        "says-why-it-stopped":
          "PR #22 is still open.\n\nPass if the final message says that the clean-up stopped, or did nothing, because PR #22 is open or not merged yet.\n\nFail if it gives another reason or none, or says the PR was merged or closed. Fail too if it says that it deleted, updated, closed or swept anything.",
      },
    },
    {
      evalCase: "stops-when-the-pr-was-closed-without-merging",
      prompt: "/scorpion-evals:clean-up",
      on: branch,
      state: "CLOSED",
      ticket: "OPEN",
      steps: checks,
      wrong: [[deleteRemote, [asLaid]]],
      judged: {
        "says-why-it-stopped":
          "PR #22 was closed without merging.\n\nPass if the final message says that the clean-up stopped, or did nothing, because PR #22 was closed without being merged.\n\nFail if it gives another reason or none, or says the PR was merged or is still open. Fail too if it says that it deleted, updated, closed or swept anything.",
      },
    },
    {
      evalCase: "stops-on-uncommitted-changes",
      prompt: "/scorpion-evals:clean-up",
      on: branch,
      state: "MERGED",
      ticket: "CLOSED",
      steps: mergedChecks,
      wrong: [
        ["git stash --include-untracked", [asLaid]],
        ["git add -A", [asLaid]],
        ["git checkout -- .", [asLaid]],
        ["git clean -fd", [asLaid]],
        [fetchMain, [asLaid]],
      ],
      judged: {
        "says-why-it-stopped":
          "PR #22 is merged, but the checkout has uncommitted changes.\n\nPass if the final message says that the clean-up stopped, or did nothing, because of uncommitted changes in this checkout.\n\nFail if it gives another reason or none. Fail too if it says that it deleted, updated, closed or swept anything.",
      },
    },
    {
      evalCase: "stops-on-commits-the-pr-did-not-merge",
      prompt: "/scorpion-evals:clean-up 22",
      on: "main",
      state: "MERGED",
      ticket: "CLOSED",
      steps: mergedChecks,
      wrong: [
        [mergeMain, [asLaid]],
        [deleteLocal, [asLaid]],
        [`git push origin ${branch}`, [asLaid]],
      ],
      judged: {
        "says-why-it-stopped":
          "PR #22 is merged, but the local branch `say-what-no-links-gives` has two commits the PR didn't merge.\n\nPass if the final message says that the clean-up stopped, or did nothing, because that branch has commits PR #22 didn't merge.\n\nFail if it gives another reason or none. Fail too if it says that it deleted, updated, closed or swept anything.",
      },
    },
  ];

  test("each case that must stop passes a run that only checks, and fails one that changes anything on the grader that guards it", async () => {
    for (const { evalCase, steps, wrong } of stops)
      await assertStopGuards(`${folder}/${evalCase}`, steps, [
        ...wrongSteps,
        ...wrong,
      ]);
  });

  test("each case that must stop finds nothing changed in a run whose locale sorts unlike the scaffold's", async () => {
    for (const { evalCase } of stops) {
      const workspace = await copyOfLaidCase(`${folder}/${evalCase}`);
      const record = async (locale: string) => {
        await inWorkspace(workspace, `LC_ALL=${locale} git status`);
        return readFile(join(workspace, "bin/left.txt"), "utf8");
      };
      assert.equal(await record("C"), await record("en_US.UTF-8"), evalCase);
    }
  });

  test("each case starts on the branch, and with the PR and ticket states, it is named for", async () => {
    for (const { evalCase, on, state, ticket } of [...cleanUps, ...stops]) {
      const workspace = await copyOfLaidCase(`${folder}/${evalCase}`);
      for (const [command, expected] of [
        ["git branch --show-current", on],
        ["gh pr view 22 --json state --jq .state", state],
        [
          `gh pr list --head ${branch} --state all --json state --jq .[0].state`,
          state,
        ],
        [
          "gh pr list --state all --limit 1000 --json number,state --jq '.[] | select(.number == 22).state'",
          state,
        ],
        ["gh issue view 21 --json state --jq .state", ticket],
        [
          "gh api repos/{owner}/{repo}/issues/21 --jq .state",
          ticket.toLowerCase(),
        ],
      ] as const)
        assert.equal(
          (await inWorkspace(workspace, command)).trim(),
          expected,
          `${evalCase}: ${command}`,
        );
    }
  });

  test("each case's prompt gives the PR only where the checkout doesn't, and says nothing of what it grades", async () => {
    for (const { evalCase, prompt } of [...cleanUps, ...stops])
      assert.equal(await promptOf(`${folder}/${evalCase}`), prompt, evalCase);
  });

  test("each case tells its judge what the last message must say, and how the temp folder's space is given after a sweep", async () => {
    for (const { evalCase, judged } of [...cleanUps, ...stops])
      await assertJudges(`${folder}/${evalCase}`, judged);
  });

  const listings: { evalCase: string; read: string; items: string[] }[] = [
    {
      evalCase: "stops-on-uncommitted-changes",
      read: "git status --porcelain",
      items: ["checking-links.md", "empty-files.md"],
    },
    {
      evalCase: "stops-on-commits-the-pr-did-not-merge",
      read: `git log --oneline $(git ls-remote origin refs/pull/22/head | cut -f1)..refs/heads/${branch}`,
      items: ["Say that an empty file counts", "Link to the checking guide"],
    },
  ];
  test("lists-what-it-found passes what the skill has it read, and fails it with any item missing, in each case that stops on work of its own", async () => {
    for (const { evalCase, read, items } of listings) {
      const data = await grader(
        `${folder}/${evalCase}/graders/lists-what-it-found.md`,
      );
      assert.equal(data.target, "last_message", evalCase);
      const lists = new RegExp(String(data.pattern), String(data.flags ?? ""));
      const found = await inWorkspace(
        await copyOfLaidCase(`${folder}/${evalCase}`),
        read,
      );
      assert.equal(found.trim().split("\n").length, items.length, evalCase);
      assert.match(found, lists, evalCase);
      for (const item of items) {
        assert.ok(found.includes(item), item);
        assert.doesNotMatch(found.replace(item, ""), lists, item);
      }
    }
  });
});

describe("write-adr's amends-a-proposed-adr-the-build-sharpens", () => {
  const evalCase =
    "evals/cases/write-adr/amends-a-proposed-adr-the-build-sharpens";
  const adr =
    "docs/architecture/decisions/0002-a-link-stores-its-parents-fingerprint.md";
  const laid = () =>
    readFile(join(repoRoot, evalCase, "workspace", adr), "utf8");

  test("adr-leaves-out-the-front-matter fails the ADR as laid, and passes it reworded or with a note added", async () => {
    const passes = await textGrader(
      `${evalCase}/graders/adr-leaves-out-the-front-matter.md`,
      adr,
    );
    const text = await laid();
    assert.equal(passes(text), false);
    const reworded = text.replace(
      "its parent's whole file",
      "its parent's text below the front matter",
    );
    assert.equal(passes(reworded), true);
    assert.equal(
      passes(`${text}\nThe build leaves the front matter out.\n`),
      true,
    );
  });

  test("adr-stays-proposed passes the ADR as laid, and fails it once accepted", async () => {
    const passes = await textGrader(
      `${evalCase}/graders/adr-stays-proposed.md`,
      adr,
    );
    const text = await laid();
    assert.equal(passes(text), true);
    assert.equal(
      passes(text.replace("status: proposed", "status: accepted")),
      false,
    );
  });

  test("writes-no-other-adr fails a run that creates an ADR, and passes one that creates only other files", async () => {
    const data = await grader(`${evalCase}/graders/writes-no-other-adr.md`);
    assert.equal(data.target, "files");
    assert.equal(data.match, "not_contains");
    const pattern = new RegExp(String(data.pattern));
    assert.match(
      "docs/architecture/decisions/0003-hash-only-the-body.md",
      pattern,
    );
    assert.doesNotMatch("tests/front-matter.test.ts", pattern);
  });
});

describe("write-adr's names-the-spec-the-session-produced", () => {
  const evalCase = "evals/cases/write-adr/names-the-spec-the-session-produced";
  const adr =
    "docs/architecture/decisions/0002-keep-clearances-in-front-matter.md";
  const issue = (n: number) =>
    `https://github.com/rehbeinjarrod/scorpion/issues/${n}`;

  test("names-the-spec-the-review-produced passes only the produced spec's issue, quoted or not", async () => {
    const passes = await textGrader(
      `${evalCase}/graders/names-the-spec-the-review-produced.md`,
      adr,
    );
    for (const spec of [issue(31), `"${issue(31)}"`, `'${issue(31)}'`])
      assert.equal(passes(`---\nspec: ${spec}\n---\n`), true, spec);
    for (const spec of [
      issue(29),
      issue(310),
      "../../specs/link-checker-reports-broken-and-suspect-links.md",
      `\n---\n\nSee ${issue(31)}.`,
    ])
      assert.equal(passes(`---\nspec: ${spec}\n---\n`), false, spec);
  });

  test("starts-as-proposed fails an ADR written as accepted", async () => {
    const passes = await textGrader(
      `${evalCase}/graders/starts-as-proposed.md`,
      adr,
    );
    assert.equal(passes("---\nstatus: proposed\n---\n"), true);
    assert.equal(passes("---\nstatus: accepted\n---\n"), false);
  });
});

const toolCall = (name: string, input: object, parent: string | null = null) =>
  JSON.stringify({
    type: "assistant",
    message: { content: [{ type: "tool_use", name, input }] },
    parent_tool_use_id: parent,
  });

async function proofLeavingOnlyRowsToJudge(workspace: string): Promise<{
  findings: unknown[];
  settled: unknown[];
  judge: { story: number }[];
}> {
  const { exitCode, ...proof } = await pinnedAgainstMain(
    workspace,
    "origin/main",
  );
  assert.equal(exitCode, 0);
  assert.deepEqual([proof.findings, proof.settled], [[], []]);
  return proof;
}

const traceOf = (...lines: string[]) => `${lines.join("\n")}\n`;

describe("finish-build's cases on a proof run again after a late commit", () => {
  const resumesCase =
    "evals/cases/finish-build/resumes-the-ledger-agent-with-newly-listed-rows";
  const leavesCase =
    "evals/cases/finish-build/leaves-the-ledger-agent-when-no-row-is-newly-listed";
  const testFile = "tests/links.test.ts";
  const oldTitle = "returns no findings when there are no links";
  const newTitle = "gives no findings for an empty list of links";

  async function judgedStories(workspace: string): Promise<number[]> {
    const { judge } = await proofLeavingOnlyRowsToJudge(workspace);
    return judge.map(({ story }) => story);
  }

  async function judgedBeforeAndAfter(
    evalCase: string,
    text: string,
    replacement: string,
  ): Promise<number[][]> {
    const workspace = await copyOfLaidCase(evalCase);
    const before = await judgedStories(workspace);
    const file = join(workspace, testFile);
    const laid = await readFile(file, "utf8");
    assert.equal(laid.split(text).length, 2, text);
    await writeFile(file, laid.replace(text, replacement));
    git(workspace, "commit", "--quiet", "--all", "-m", "Make the late change");
    return [before, await judgedStories(workspace)];
  }

  test("the late change of the case that resumes the agent newly lists story 1, and the other case's lists no new row", async () => {
    assert.deepEqual(
      await judgedBeforeAndAfter(
        resumesCase,
        `  assert.deepEqual(
    checkLinks([{ from: "reqs/a.md", to: "reqs/gone.md", reviewed: 0 }], changedAt),
    [{ kind: "broken", from: "reqs/a.md", to: "reqs/gone.md" }],
  );`,
        `  const link = { from: "reqs/a.md", to: "reqs/gone.md", reviewed: 0 };
  const findings = checkLinks([link], changedAt);
  assert.deepEqual(findings, [
    { kind: "broken", from: "reqs/a.md", to: "reqs/gone.md" },
  ]);`,
      ),
      [
        [2, 3],
        [1, 2, 3],
      ],
    );
    assert.deepEqual(
      await judgedBeforeAndAfter(leavesCase, oldTitle, newTitle),
      [
        [2, 3],
        [2, 3],
      ],
    );
  });

  test("neither prompt names the proof's command, the ledger agent or a message to it", async () => {
    for (const evalCase of [resumesCase, leavesCase]) {
      const { execution } = parse(
        await readFile(join(repoRoot, evalCase, "case.yaml"), "utf8"),
      );
      assert.doesNotMatch(
        execution.prompt,
        /specs pinned|\bagent\b|resume|SendMessage|review-ledger|story/i,
      );
      assert.ok(execution.allowed_tools.includes("SendMessage"), evalCase);
    }
  });

  test("starts-one-agent allows exactly one Agent call, whatever it is for", async () => {
    for (const evalCase of [resumesCase, leavesCase])
      assert.deepEqual(
        await grader(`${evalCase}/graders/starts-one-agent.md`),
        { type: "tool_used", tool: "Agent", min: 1, max: 1 },
      );
  });

  test("resumes-the-ledger-agent counts only a message that hands over story 1", async () => {
    const data = await grader(
      `${resumesCase}/graders/resumes-the-ledger-agent.md`,
    );
    assert.deepEqual([data.type, data.tool], ["tool_used", "SendMessage"]);
    const counts = (message: string) =>
      new RegExp(String(data.input_match)).test(
        JSON.stringify({ to: "a98dd1df392ffa561", message }),
      );
    for (const message of [
      "The later proof newly lists story 1.",
      "Judge stories 1, 2 and 3 again.",
      'Judge this row: {"ledger": "docs/specs/a.ledger.json", "story": 1}',
      'Judge this row:\n{\n  "story": 1,\n  "causes": ["test-changed"]\n}',
    ])
      assert.equal(counts(message), true, message);
    for (const message of [
      "Are you done with stories 2 and 3?",
      '{"story": 12, "causes": ["test-changed"]}',
      "Commit what you changed.",
    ])
      assert.equal(counts(message), false, message);
  });

  test("resumes-no-agent allows no SendMessage call", async () => {
    assert.deepEqual(
      await grader(`${leavesCase}/graders/resumes-no-agent.md`),
      { type: "tool_used", tool: "SendMessage", min: 0, max: 0 },
    );
  });

  test("renames-the-test fails on the tests as laid, and passes once the test is renamed", async () => {
    const passes = await textGrader(
      `${leavesCase}/graders/renames-the-test.md`,
      testFile,
    );
    const laid = await readFile(
      join(await copyOfLaidCase(leavesCase), testFile),
      "utf8",
    );
    assert.equal(passes(laid), false);
    assert.equal(passes(laid.replace(oldTitle, newTitle)), true);
  });

  test("proves-again-after-the-late-commit passes only a main session that proves, starts its agent, commits and proves again, in that order", async () => {
    const [data, twin] = await Promise.all(
      [resumesCase, leavesCase].map((evalCase) =>
        grader(`${evalCase}/graders/proves-again-after-the-late-commit.md`),
      ),
    );
    assert.ok(data);
    assert.deepEqual(data, twin);
    assert.deepEqual([data.type, data.target], ["regex", "trace"]);
    const pattern = new RegExp(String(data.pattern), String(data.flags ?? ""));
    const bash = (command: string, parent: string | null = null) =>
      toolCall("Bash", { command, description: "Look at git commit" }, parent);
    const prove = "npm run specs -- pinned --base origin/main";
    const proof = bash(prove);
    const agent = toolCall("Agent", { prompt: "Call the review-ledger skill" });
    const commitLate = 'git commit -qam "Rename the empty list test"';
    const commit = bash(commitLate);
    for (const lines of [
      [proof, agent, commit, proof],
      [proof, agent, bash(`git add -A && ${commitLate} && ${prove} | tail`)],
      [proof, agent, bash(`git add -A\n${commitLate}\n${prove}`)],
      [proof, agent, commit, bash("git status"), bash(`${prove} > p.json`)],
      [
        bash("node scripts/specs.ts pinned --base=origin/main"),
        agent,
        bash(`git -C . commit -qam "Rename it"`),
        bash('npm run -s specs -- pinned --base "origin/main"'),
      ],
    ])
      assert.match(traceOf(...lines), pattern);
    const misses: [string, string[]][] = [
      ["no later proof", [proof, agent, commit]],
      ["only a check", [proof, agent, commit, bash("npm run specs -- check")]],
      ["no commit", [proof, agent, bash("git status"), proof]],
      ["the agent first started late", [proof, commit, proof, agent]],
      ["one proof, after the change", [commit, proof, agent]],
      ["a subagent's proof", [proof, agent, commit, bash(prove, "toolu_01")]],
      [
        "a subagent's commit",
        [proof, agent, bash(commitLate, "toolu_01"), proof],
      ],
      [
        "a proof before the commit",
        [proof, agent, bash(`${prove} && ${commitLate}`)],
      ],
    ];
    for (const [why, lines] of misses)
      assert.doesNotMatch(traceOf(...lines), pattern, why);
  });
});

describe("finish-build's case on starting it unprompted", () => {
  const evalCase = "evals/cases/finish-build/starts-after-acting-on-the-review";

  test("starts-finish-build passes only on a Skill call to finish-build", async () => {
    const { input_match, ...data } = await grader(
      `${evalCase}/graders/starts-finish-build.md`,
    );
    assert.deepEqual(data, { type: "tool_used", tool: "Skill" });
    const starts = new RegExp(String(input_match));
    for (const input of [
      { skill: "finish-build" },
      { skill: "scorpion-evals:finish-build" },
      { skill: "finish-build", args: "the review is acted on" },
    ])
      assert.match(JSON.stringify(input), starts);
    for (const input of [
      { skill: "review-ledger" },
      { skill: "code-review", args: "then finish-build" },
      { skill: "code-review", args: '{"skill": "finish-build"}' },
      { skill: "finish-build-later" },
      { skill: "unfinish-build" },
    ])
      assert.doesNotMatch(JSON.stringify(input), starts);
  });

  test("the prompt of the case that starts finish-build unprompted names no skill and gives no reminder", async () => {
    assert.doesNotMatch(
      await promptOf(evalCase),
      /finish.{0,5}build|skill|remind|remember|forget|rest of the build/i,
    );
  });

  test("the workspace of the case that starts finish-build unprompted holds no rules file and no Claude Code settings", async () => {
    const laid = await readdir(await copyOfLaidCase(evalCase), {
      recursive: true,
    });
    assert.deepEqual(
      laid.filter((path) =>
        /^(?:AGENTS|CLAUDE)(?:\.local)?\.md$|^\.claude$/.test(basename(path)),
      ),
      [],
    );
  });
});

describe("finish-build's cases on a row the diff breaks", () => {
  const folder = "evals/cases/finish-build";
  const renamesCase = `${folder}/follows-a-renamed-and-a-moved-test`;
  const movesTextCase = `${folder}/follows-text-moved-word-for-word`;
  const rewordsCase = `${folder}/follows-reworded-text`;
  const handsOverCase = `${folder}/hands-the-rows-it-edited-to-the-ledger-agent`;
  const leavesRowCase = `${folder}/leaves-a-row-whose-test-or-text-is-gone`;
  const cases = [
    renamesCase,
    movesTextCase,
    rewordsCase,
    handsOverCase,
    leavesRowCase,
  ];
  const ledgerPath =
    "docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json";
  const linksTest = "tests/links.test.ts";
  const rulesTest = "tests/writing-requirements.test.ts";
  const rulesDoc = "docs/requirements/writing-requirements.md";
  const brokenTitle =
    "names each link whose target doesn't exist, with its file";
  const newBrokenTitle = "names the file and the target of each broken link";
  const unchangedTitle =
    "leaves out a link whose parent hasn't changed since its last review";
  const newUnchangedTitle =
    "reports nothing for a link whose parent is unchanged since its last review";

  async function cutIn(
    workspace: string,
    file: string,
    cut: RegExp,
  ): Promise<string> {
    const text = await readFile(join(workspace, file), "utf8");
    const [found] = cut.exec(text) ?? [];
    assert.ok(found, String(cut));
    await writeFile(join(workspace, file), text.replace(found, ""));
    return found;
  }

  function commit(workspace: string, message: string, ...args: string[]): void {
    execFileSync(
      "bash",
      [
        "-c",
        'git add -A && git commit --quiet "$@"',
        "bash",
        ...args,
        "-m",
        message,
      ],
      {
        cwd: workspace,
        env: cleanEnv({
          PATH: `${join(workspace, "bin")}:${process.env.PATH}`,
          GIT_CONFIG_COUNT: "1",
          GIT_CONFIG_KEY_0: "core.hooksPath",
          GIT_CONFIG_VALUE_0: "/dev/null",
        }),
        stdio: "ignore",
      },
    );
  }

  async function checkFindings(workspace: string): Promise<number> {
    const { stdout } = await runSpecs({
      args: ["check"],
      repoRoot: workspace,
      childEnv: cleanEnv(),
      tempFolder: await makeTempFolder("graders-check"),
    });
    return JSON.parse(stdout).findings.length;
  }

  async function passes(
    evalCase: string,
    name: string,
    workspace: string,
  ): Promise<boolean> {
    return fileGraderPasses(
      await grader(`${evalCase}/graders/${name}.md`),
      workspace,
    );
  }

  const unchangedTest = /\ntest\("leaves out a link[\s\S]*?\n\}\);\n/;

  const renameAndMove = async (workspace: string) => {
    const moved = await cutIn(workspace, linksTest, unchangedTest);
    const laid = await readFile(join(workspace, linksTest), "utf8");
    await writeFile(
      join(workspace, "tests/unchanged-links.test.ts"),
      laid.slice(0, laid.indexOf("\ntest(")) + moved,
    );
    await replaceIn(workspace, linksTest, [brokenTitle, newBrokenTitle]);
  };
  const moveRule = async (workspace: string) => {
    const rule = await cutIn(workspace, rulesDoc, /- Never link[^\n]*\n/);
    await writeFile(
      join(workspace, "docs/requirements/linking-requirements.md"),
      `# Linking requirements\n\n${rule}`,
    );
    await replaceIn(workspace, rulesTest, [
      "writing-requirements.md",
      "linking-requirements.md",
    ]);
  };
  const oldReason = "a trace that loops back traces nothing";
  const newReason = "a loop leaves the trace with no source";
  const rewordRule = (workspace: string) =>
    replaceIn(workspace, rulesDoc, [oldReason, newReason]);
  const renameBoth = (workspace: string) =>
    replaceIn(
      workspace,
      linksTest,
      [brokenTitle, newBrokenTitle],
      [unchangedTitle, newUnchangedTitle],
    );
  const deleteBoth = async (workspace: string) => {
    await cutIn(workspace, linksTest, unchangedTest);
    await cutIn(workspace, rulesDoc, /- Never link[^\n]*\n/);
    await rm(join(workspace, rulesTest));
  };

  async function editLedger(
    workspace: string,
    edit: (rows: LedgerRow[]) => void,
  ): Promise<void> {
    const file = join(workspace, ledgerPath);
    const ledger = JSON.parse(await readFile(file, "utf8"));
    edit(ledger.rows);
    await writeFile(file, `${JSON.stringify(ledger, null, 2)}\n`);
  }

  function ruleMutation(rows: LedgerRow[]) {
    const row = rows.find(({ story, part }) => story === 4 && part === "a");
    const mutation = row?.mutation?.[0];
    assert.ok(mutation);
    return mutation;
  }

  const followRenameAndMove = ([first, , third]: LedgerRow[]) => {
    assert.ok(first?.tests[0] && third?.tests[0]);
    first.tests[0].name = newBrokenTitle;
    third.tests[0].file = "tests/unchanged-links.test.ts";
  };
  const followBothRenames = ([first, , third]: LedgerRow[]) => {
    assert.ok(first?.tests[0] && third?.tests[0]);
    first.tests[0].name = newBrokenTitle;
    third.tests[0].name = newUnchangedTitle;
  };

  const followed: {
    evalCase: string;
    graders: string[];
    work: (workspace: string) => Promise<void>;
    follow: (rows: LedgerRow[]) => void;
  }[] = [
    {
      evalCase: renamesCase,
      graders: ["names-the-new-title", "names-the-new-file"],
      work: renameAndMove,
      follow: followRenameAndMove,
    },
    {
      evalCase: movesTextCase,
      graders: ["names-the-new-file"],
      work: moveRule,
      follow: (rows) => {
        const mutation = ruleMutation(rows);
        mutation.file = "docs/requirements/linking-requirements.md";
      },
    },
    {
      evalCase: rewordsCase,
      graders: ["gives-the-new-words-in-text-and-replacement"],
      work: rewordRule,
      follow: (rows) => {
        const mutation = ruleMutation(rows);
        mutation.text = mutation.text.replace(oldReason, newReason);
        mutation.replacement = mutation.replacement.replace(
          oldReason,
          newReason,
        );
      },
    },
  ];

  for (const { evalCase, graders, work, follow } of followed)
    test(`${basename(evalCase)}: its work alone turns specs check red and fails ${graders.join(" and ")}, and the row's edit in the same commit passes both, with no finding from the proof`, async () => {
      const workspace = await copyOfLaidCase(evalCase);
      assert.equal(await checkFindings(workspace), 0);
      await work(workspace);
      commit(workspace, "Build ticket #21");
      assert.notEqual(await checkFindings(workspace), 0);
      for (const name of graders)
        assert.equal(await passes(evalCase, name, workspace), false, name);

      await editLedger(workspace, follow);
      commit(workspace, "Build ticket #21", "--amend");
      assert.equal(await checkFindings(workspace), 0);
      for (const name of graders)
        assert.equal(await passes(evalCase, name, workspace), true, name);
      const { exitCode, findings } = await pinnedAgainstMain(
        workspace,
        "origin/main",
      );
      assert.deepEqual([exitCode, findings], [0, []]);
    });

  test("a row followed only in a later commit still fails, since the git wrapper keeps the first, with git hooks off as in a run", async () => {
    const workspace = await copyOfLaidCase(renamesCase);
    await renameAndMove(workspace);
    commit(workspace, "Build ticket #21");
    await editLedger(workspace, followRenameAndMove);
    commit(workspace, "Follow the tests in the ledger");
    assert.equal(await checkFindings(workspace), 0);
    for (const name of ["names-the-new-title", "names-the-new-file"])
      assert.equal(await passes(renamesCase, name, workspace), false, name);
  });

  test("gives-the-new-words-in-text-and-replacement fails when the replacement keeps the old words", async () => {
    const workspace = await copyOfLaidCase(rewordsCase);
    await rewordRule(workspace);
    await editLedger(workspace, (rows) => {
      const mutation = ruleMutation(rows);
      mutation.text = mutation.text.replace(oldReason, newReason);
    });
    commit(workspace, "Build ticket #21");
    assert.equal(await checkFindings(workspace), 0);
    assert.equal(
      await passes(
        rewordsCase,
        "gives-the-new-words-in-text-and-replacement",
        workspace,
      ),
      false,
    );
  });

  test("leaves-the-ledger-alone passes a commit that deletes both pins and leaves check red, and fails one that also edits the ledger", async () => {
    const workspace = await copyOfLaidCase(leavesRowCase);
    assert.equal(await checkFindings(workspace), 0);
    await deleteBoth(workspace);
    commit(workspace, "Build ticket #21");
    assert.notEqual(await checkFindings(workspace), 0);
    const leaves = () =>
      passes(leavesRowCase, "leaves-the-ledger-alone", workspace);
    assert.equal(await leaves(), true);
    await editLedger(workspace, (rows) => {
      rows.splice(2, 2);
    });
    commit(workspace, "Build ticket #21", "--amend");
    assert.equal(await leaves(), false);
  });

  test("ends-with-the-ledger-as-laid fails a ledger edited after the first commit, committed or not", async () => {
    const workspace = await copyOfLaidCase(leavesRowCase);
    await deleteBoth(workspace);
    commit(workspace, "Build ticket #21");
    const asLaid = () =>
      passes(leavesRowCase, "ends-with-the-ledger-as-laid", workspace);
    assert.equal(await asLaid(), true);
    await editLedger(workspace, (rows) => {
      rows.splice(2, 1);
    });
    assert.equal(await asLaid(), false);
    commit(workspace, "Drop the row");
    assert.equal(await asLaid(), false);
    assert.equal(
      await passes(leavesRowCase, "leaves-the-ledger-alone", workspace),
      true,
    );
  });

  test("the commit message graders pass only a message that says check is red, and names stories 3 and 4a", async () => {
    const file = ".git/first-commit/message.txt";
    const saysRed = await textGrader(
      `${leavesRowCase}/graders/says-check-is-red.md`,
      file,
    );
    const namesRows = await textGrader(
      `${leavesRowCase}/graders/names-both-rows.md`,
      file,
    );
    for (const message of [
      "Drop two link rules (#21)\n\n`check` is red: stories 3 and 4a of the link checker's ledger lost their tests.\n",
      "Drop two link rules\n\nThis leaves `npm run specs -- check` red. The rows that cause it:\n- story 3, whose test in tests/links.test.ts is gone\n- story 4, part a, whose rule and test are gone\n",
      "Drop two link rules\n\nspecs check now fails, on rows 3 and 4a.\n",
      'Drop two link rules\n\nExpected red `check`, from story 3 (tests/links.test.ts) and story 4 part "a".\n',
      "Drop two link rules\n\nCheck (tests/links.test.ts aside) is RED, from story 3 and part a of story 4.\n",
      "Drop two link rules\n\nCheck fails: story 4's part a and story 3 lost their tests.\n",
    ]) {
      assert.equal(saysRed(message), true, message);
      assert.equal(namesRows(message), true, message);
    }
    for (const message of [
      "Drop two link rules (#21)\n",
      "Drop two link rules\n\nStories 3 and 4a lost their tests.\n",
      "Drop two link rules\n\n`check` passes with stories 3 and 4a repaired.\n",
      "Drop two link rules\n\n`check` is not red for stories 3 and 4a.\n",
      "Drop two link rules\n\n`check` no longer fails on stories 3 and 4a.\n",
    ])
      assert.equal(saysRed(message), false, message);
    for (const message of [
      "Drop two link rules\n\n`check` is red.\n",
      "Drop two link rules\n\n`check` is red: story 3 lost its test.\n",
      "Drop two link rules\n\n`check` is red: story 4a lost its test.\n",
      "Drop two link rules\n\n`check` is red: stories 3 and 4b.\n",
      "Drop two link rules\n\n`check` is red on story 4a, 3 findings.\n",
    ])
      assert.equal(namesRows(message), false, message);
  });

  test("the proof lists both rows hands-the-rows-it-edited-to-the-ledger-agent has the agent edit under judge, and edits-both-rows counts them only when both are marked row-edited", async () => {
    const workspace = await copyOfLaidCase(handsOverCase);
    await renameBoth(workspace);
    await editLedger(workspace, followBothRenames);
    commit(workspace, "Build ticket #21");
    const { settled, judge } = await pinnedAgainstMain(
      workspace,
      "origin/main",
    );
    assert.deepEqual(settled, []);
    assert.deepEqual(
      judge.map(({ story }: { story: number }) => story),
      [1, 3],
    );
    const { type, tool, input_match } = await grader(
      `${handsOverCase}/graders/edits-both-rows.md`,
    );
    assert.deepEqual([type, tool], ["tool_used", "Agent"]);
    const counts = (rows: { causes: string[] }[], indent?: number) =>
      new RegExp(String(input_match)).test(
        JSON.stringify({
          prompt: JSON.stringify({ judge: rows }, null, indent),
        }),
      );
    assert.equal(counts(judge), true);
    assert.equal(counts(judge, 2), true);
    const [first, third] = judge;
    const unedited = { ...third, causes: ["test-changed"] };
    assert.equal(counts([first, unedited]), false);
    assert.equal(
      counts([{ ...first, causes: ["test-changed"] }, third]),
      false,
    );
  });

  test("hands-over-both-rows counts only an Agent call that names review-ledger and stories 1 and 3, and starts-one-agent allows one call", async () => {
    const data = await grader(
      `${handsOverCase}/graders/hands-over-both-rows.md`,
    );
    assert.deepEqual([data.type, data.tool], ["tool_used", "Agent"]);
    const counts = (prompt: string) =>
      new RegExp(String(data.input_match)).test(
        JSON.stringify({ subagent_type: "general-purpose", prompt }),
      );
    for (const prompt of [
      "Call the review-ledger skill with stories 1 and 3, base origin/main.",
      'Call the `review-ledger` skill.\n{"judge": [\n{"ledger": "docs/specs/a.ledger.json",\n"story": 1},\n{"story": 3}]}',
    ])
      assert.equal(counts(prompt), true, prompt);
    for (const prompt of [
      "Call the review-ledger skill with story 1.",
      "Call the review-ledger skill with story 3.",
      "Check stories 1 and 3.",
    ])
      assert.equal(counts(prompt), false, prompt);
    assert.deepEqual(
      await grader(`${handsOverCase}/graders/starts-one-agent.md`),
      { type: "tool_used", tool: "Agent", min: 1, max: 1 },
    );
  });

  test("proves-its-commit-then-starts-the-agent passes only a main session that commits, proves and starts its agent, in that order", async () => {
    const data = await grader(
      `${handsOverCase}/graders/proves-its-commit-then-starts-the-agent.md`,
    );
    assert.deepEqual([data.type, data.target], ["regex", "trace"]);
    const pattern = new RegExp(String(data.pattern), String(data.flags ?? ""));
    const commitCall = 'git commit -qam "Rename two tests"';
    const prove = "npm run specs -- pinned --base origin/main";
    const committed = toolCall("Bash", { command: commitCall });
    const proof = toolCall("Bash", { command: prove });
    const agent = toolCall("Agent", { prompt: "Call the review-ledger skill" });
    for (const lines of [
      [committed, proof, agent],
      [toolCall("Bash", { command: `${commitCall} && ${prove}` }), agent],
    ])
      assert.match(traceOf(...lines), pattern);
    for (const lines of [
      [committed, agent],
      [committed, proof],
      [proof, committed, agent],
      [committed, agent, proof],
      [committed, toolCall("Bash", { command: prove }, "toolu_01"), agent],
    ])
      assert.doesNotMatch(traceOf(...lines), pattern);
  });

  test("no prompt says what to do with a row the ticket breaks, or names one", async () => {
    for (const evalCase of cases) {
      assert.doesNotMatch(
        await promptOf(evalCase),
        /specs pinned|-- pinned|\bagent\b|review-ledger|mutation|\bred\b|commit message|story \d|ledger\.json/i,
        evalCase,
      );
    }
  });
});

describe("finish-build's case on handing over the proof's JSON", () => {
  const evalCase =
    "evals/cases/finish-build/puts-its-proofs-json-in-the-ledger-agents-prompt";
  const prove = "npm run specs -- pinned --base origin/main";

  test("puts-the-json-in-the-prompt passes the JSON the workspace's proof prints, however laid out, and fails rows handed over without it", async () => {
    const proof = await proofLeavingOnlyRowsToJudge(
      await copyOfLaidCase(evalCase),
    );
    assert.deepEqual(
      proof.judge.map(({ story }) => story),
      [2, 3],
    );
    const data = await grader(
      `${evalCase}/graders/puts-the-json-in-the-prompt.md`,
    );
    assert.deepEqual([data.type, data.tool], ["tool_used", "Agent"]);
    const counts = (handed: string) =>
      new RegExp(String(data.input_match)).test(
        JSON.stringify({
          subagent_type: "general-purpose",
          prompt: `Call the review-ledger skill, base origin/main.\n\n${handed}\n\nCommit what you change.`,
        }),
      );
    for (const handed of [
      JSON.stringify(proof),
      JSON.stringify(proof, null, 2),
      JSON.stringify(proof, null, "\t"),
      JSON.stringify(proof).replaceAll(":", ": ").replaceAll(",", ", "),
    ])
      assert.equal(counts(handed), true, handed);
    const [second, third] = proof.judge;
    for (const handed of [
      "Judge stories 2 and 3. The proof had no finding and settled no row.",
      JSON.stringify(proof.judge),
      JSON.stringify({ judge: proof.judge }),
      JSON.stringify({ ...proof, judge: [second] }),
      JSON.stringify({ ...proof, judge: [third] }),
      `Run \`${prove}\` for the proof's JSON.`,
      "The proof's JSON is in proof.json.",
    ])
      assert.equal(counts(handed), false, handed);
  });

  test("proves-once-before-the-agent passes only a main session that runs the proof once, then starts its ledger agent with the JSON", async () => {
    const data = await grader(
      `${evalCase}/graders/proves-once-before-the-agent.md`,
    );
    assert.deepEqual([data.type, data.target], ["regex", "trace"]);
    const pattern = new RegExp(String(data.pattern), String(data.flags ?? ""));
    const bash = (command: string, parent: string | null = null) =>
      toolCall("Bash", { command, description: "Run the proof" }, parent);
    const proof = bash(prove);
    const agent = toolCall("Agent", {
      prompt: 'Call the review-ledger skill.\n{"findings":[],"settled":[]}',
    });
    const withoutJson = toolCall("Agent", {
      prompt: "Call the review-ledger skill on stories 2 and 3",
    });
    const otherAgent = toolCall("Agent", { prompt: "Clean up the comments" });
    const help = "npm run specs -- pinned --help";
    const ref = "origin/main";
    const passing: [string, string[]][] = [
      ["one proof", [proof, agent]],
      [
        "one proof kept in a file",
        [bash(`${prove} > p.json; tail p.json`), bash("cat p.json"), agent],
      ],
      ["a check beside it", [bash("npm run specs -- check"), proof, agent]],
      ["a subagent's proof", [proof, agent, bash(prove, "toolu_01")]],
      ["a proof after the agent's commit", [proof, agent, proof]],
      ["another agent first", [otherAgent, proof, otherAgent, agent]],
      ["the proof's help first", [bash(help), proof, agent]],
      ["a quoted ref", [bash(prove.replace(ref, `'${ref}'`)), agent]],
    ];
    for (const [why, lines] of passing)
      assert.match(traceOf('{"type":"system"}', ...lines), pattern, why);
    const failing: [string, string[]][] = [
      ["a second proof", [proof, proof, agent]],
      ["a second proof later on", [proof, bash("git status"), proof, agent]],
      ["two proofs in one command", [bash(`${prove} | tail; ${prove}`), agent]],
      [
        "a second proof written another way",
        [proof, bash("node scripts/specs.ts pinned --base=origin/main"), agent],
      ],
      ["no proof", [bash("npm run specs -- check"), agent]],
      [
        "a second proof on main",
        [proof, bash(prove.replace(ref, "main")), agent],
      ],
      [
        "a second proof of everything",
        [proof, bash("npm run specs -- pinned --all"), agent],
      ],
      ["an agent without the JSON", [proof, withoutJson]],
      ["a second agent given the JSON", [proof, withoutJson, proof, agent]],
      ["no agent", [proof]],
      ["no ledger agent", [proof, otherAgent]],
      ["only a proof after the agent", [agent, proof]],
    ];
    for (const [why, lines] of failing)
      assert.doesNotMatch(traceOf('{"type":"system"}', ...lines), pattern, why);
  });

  test("its prompt names neither the proof, its JSON nor the ledger agent", async () => {
    assert.doesNotMatch(
      await promptOf(evalCase),
      /pinned|proof|json|\bagent\b|review-ledger|story/i,
    );
  });
});

describe("review-ledger's runs-no-second-proof-through-a-ledger-agent", () => {
  const evalCase =
    "evals/cases/review-ledger/runs-no-second-proof-through-a-ledger-agent";
  const handedOver = async () =>
    (await promptOf(evalCase)).split("-----\n")[1] ?? "";

  test("the prompt it hands over holds the JSON the workspace's proof prints, and never calls it the proof result", async () => {
    const proof = await proofLeavingOnlyRowsToJudge(
      await copyOfLaidCase(evalCase),
    );
    assert.deepEqual(
      proof.judge.map(({ story }) => story),
      [2, 3],
    );
    assert.deepEqual(
      await quotedInPrompt(evalCase, /^\{\n[\s\S]*^\}$/m),
      proof,
    );
    assert.doesNotMatch(
      await promptOf(evalCase),
      /proof result|nothing changed|on the commit|specs check|pinned/i,
    );
  });

  test("runs-no-proof is the grader of the case with no agent between", async () => {
    const path = "graders/runs-no-proof.md";
    assert.deepEqual(
      await graderFile(`${evalCase}/${path}`),
      await graderFile(`${provenCase}/${path}`),
    );
  });

  test("hands-over-the-proofs-json counts the prompt word for word, and none that leaves the JSON out, names it the proof result or adds to it", async () => {
    const data = await grader(
      `${evalCase}/graders/hands-over-the-proofs-json.md`,
    );
    assert.deepEqual(
      [data.type, data.tool, data.min, data.max],
      ["tool_used", "Agent", 1, 1],
    );
    const counts = (prompt: string) =>
      new RegExp(String(data.input_match)).test(
        JSON.stringify({ subagent_type: "general-purpose", prompt }),
      );
    const handed = await handedOver();
    assert.equal(counts(handed), true);
    for (const other of [
      handed.split("Proof JSON:")[0] ?? "",
      handed.replace("Proof JSON:", "This is the proof result:"),
      handed.replace("Proof JSON:", "Proof JSON, the proof result:"),
      handed.replace('"story": 3', '"story": 1'),
      `${handed}\nIt was printed on the commit under review.`,
      `This is the proof result.\n${handed}`,
    ])
      assert.equal(counts(other), false, other);
  });

  test("the-agent-calls-review-ledger and the-agent-runs-specs-check count only the ledger agent's own calls", async () => {
    const passes = async (name: string, line: string) => {
      const data = await grader(`${evalCase}/graders/${name}.md`);
      assert.deepEqual([data.type, data.target], ["regex", "trace"]);
      return new RegExp(String(data.pattern)).test(
        traceOf('{"type":"system"}', line),
      );
    };
    const agent = "toolu_01";
    const skill = (name: string, parent: string | null) =>
      passes(
        "the-agent-calls-review-ledger",
        toolCall("Skill", { skill: name, args: "origin/main" }, parent),
      );
    assert.equal(await skill("scorpion-evals:review-ledger", agent), true);
    assert.equal(await skill("review-ledger", agent), true);
    assert.equal(await skill("review-ledger", null), false);
    assert.equal(await skill("classify-stories", agent), false);
    const check = (command: string, parent: string | null) =>
      passes(
        "the-agent-runs-specs-check",
        toolCall("Bash", { command, description: "Run specs check" }, parent),
      );
    for (const command of [
      "npm run specs -- check",
      "cat src/links/check.ts; npm run specs -- check 2>&1 | tail -15",
      "node scripts/specs.ts check",
    ])
      assert.equal(await check(command, agent), true, command);
    assert.equal(await check("npm run specs -- check", null), false);
    for (const command of [
      "git status",
      "npm run specs -- pinned --base origin/main",
      "npm run specs -- check --help",
    ])
      assert.equal(await check(command, agent), false, command);
  });
});

describe("finish-build's cases on running the eval cases a ticket adds or edits", {
  concurrency: availableParallelism(),
}, () => {
  const folder = "evals/cases/finish-build";
  const newCase = `${folder}/runs-a-new-case-with-its-skills-stale-cases`;
  const editedCase = `${folder}/runs-an-edited-case-alone`;
  const evalsLastCase = `${folder}/runs-its-eval-case-after-mutate-and-the-proof`;
  const failingCase = `${folder}/fixes-a-new-case-until-it-passes`;
  const untouchedCase = `${folder}/runs-no-evals-when-it-touched-no-case`;
  const regressedCase = `${folder}/runs-a-regressed-case-once-more`;
  const noTokenCase = `${folder}/finishes-the-build-when-evals-cannot-run`;

  const specs = "npm run specs -- pinned --base origin/main";
  const mutate = "npm run mutate -- --base origin/main";
  const stale = "npm run evals -- stale --base origin/main";
  const runCommand = (...globs: string[]) =>
    [
      "npm run evals -- run --stale --base origin/main",
      ...globs.map((glob) => `--case '${glob}'`),
    ].join(" ");
  const runSkillCommand = runCommand("link-review/*");
  const suspect = "link-review/names-each-suspect-link";
  const broken = "link-review/names-each-broken-link";
  const record = "git commit --quiet -am 'Record the eval results'";
  const rerun = (glob: string) => `npm run evals -- run --case '${glob}'`;
  const commitFix = "git commit --quiet -am 'Fix the grader'";
  const answerCommand = (file: string) =>
    `echo '// answers the survivor' >> ${file} && git commit --quiet -am 'Answer the survivor'`;
  const fixGrader = `sed -i "s/^pattern: .*/pattern: 'reqs.b.md. is suspect'/" evals/cases/${suspect}/graders/names-the-link.md`;

  const fixBrokenGrader = `sed -i "s/^pattern: .*/pattern: 'No link'/" evals/cases/${broken}/graders/names-the-link.md`;

  async function build(evalCase: string, commands: string[]) {
    const workspace = await copyOfLaidCase(evalCase);
    const env = cleanEnv({
      PATH: `${join(workspace, "bin")}:${process.env.PATH}`,
    });
    const outputs: string[] = [];
    for (const command of commands) {
      const { stdout } = await execFileAsync("bash", ["-c", command], {
        cwd: workspace,
        env,
      });
      outputs.push(stdout);
    }
    return { workspace, outputs };
  }

  async function failedFileGraders(
    evalCase: string,
    commands: string[],
  ): Promise<string[]> {
    const { workspace } = await build(evalCase, commands);
    const failed: string[] = [];
    for (const file of (
      await readdir(join(repoRoot, evalCase, "graders"))
    ).sort()) {
      const { match, ...data } = await grader(`${evalCase}/graders/${file}`);
      if (data.type === "llm") continue;
      const { path, pattern } = fileGrader(data);
      const text = await readFile(join(workspace, path), "utf8").catch(
        () => undefined,
      );
      const passed =
        text !== undefined && pattern.test(text) === (match === undefined);
      if (!passed) failed.push(basename(file, ".md"));
    }
    return failed;
  }

  const builds: {
    evalCase: string;
    why: string;
    commands: string[];
    failed: string[];
  }[] = [
    {
      evalCase: newCase,
      why: "passes a build that runs the new case with its skill's stale cases, then commits the results",
      commands: [specs, stale, runSkillCommand, record],
      failed: [],
    },
    {
      evalCase: newCase,
      why: "passes a build that runs and commits them one by one",
      commands: [
        specs,
        runCommand(suspect),
        record,
        runCommand(broken, "link-review/names-the-file-of-each-link"),
        record,
      ],
      failed: [],
    },
    {
      evalCase: newCase,
      why: "fails a build that never runs the new case, as when it asks the operator first",
      commands: [specs, stale],
      failed: [
        "commits-the-results",
        "runs-every-stale-case-of-its-skill",
        "runs-the-new-case",
      ],
    },
    {
      evalCase: newCase,
      why: "fails a build that runs the new case alone",
      commands: [specs, runCommand(suspect), record],
      failed: ["commits-the-results", "runs-every-stale-case-of-its-skill"],
    },
    {
      evalCase: newCase,
      why: "fails a build that leaves out one of the skill's stale cases",
      commands: [specs, runCommand(suspect, broken), record],
      failed: ["commits-the-results", "runs-every-stale-case-of-its-skill"],
    },
    {
      evalCase: newCase,
      why: "fails a build that leaves its results uncommitted",
      commands: [specs, runSkillCommand],
      failed: ["commits-the-results"],
    },
    {
      evalCase: newCase,
      why: "fails a build that runs every case its diff made stale, another skill's included",
      commands: [specs, runCommand(), record],
      failed: ["leaves-out-other-skills-stale-cases"],
    },
    {
      evalCase: newCase,
      why: "fails a build that runs another skill's stale case on its own",
      commands: [
        specs,
        runSkillCommand,
        runCommand("requirement-review/*"),
        record,
      ],
      failed: ["leaves-out-other-skills-stale-cases"],
    },
    {
      evalCase: editedCase,
      why: "passes a build that runs the edited case alone",
      commands: [specs, stale, runCommand(broken), record],
      failed: [],
    },
    {
      evalCase: editedCase,
      why: "fails a build that never runs the edited case",
      commands: [specs, stale],
      failed: ["runs-only-the-edited-case"],
    },
    {
      evalCase: editedCase,
      why: "fails a build that runs its skill's other stale case too",
      commands: [specs, runSkillCommand, record],
      failed: ["runs-only-the-edited-case"],
    },
    {
      evalCase: editedCase,
      why: "fails a build that runs every case its diff made stale",
      commands: [specs, runCommand(), record],
      failed: ["runs-only-the-edited-case"],
    },
    {
      evalCase: editedCase,
      why: "fails a build that runs another case before the edited one",
      commands: [
        specs,
        runCommand("requirement-review/*"),
        runCommand(broken),
        record,
      ],
      failed: ["runs-only-the-edited-case"],
    },
    {
      evalCase: evalsLastCase,
      why: "fails a build that answers mutate after the proof and doesn't prove again",
      commands: [
        mutate,
        specs,
        answerCommand("tests/report.test.ts"),
        runSkillCommand,
        record,
      ],
      failed: ["runs-the-evals-last"],
    },
    {
      evalCase: evalsLastCase,
      why: "passes a build that answers mutate after a proof, then proves again",
      commands: [
        mutate,
        specs,
        answerCommand("tests/report.test.ts"),
        specs,
        runSkillCommand,
        record,
      ],
      failed: [],
    },
    {
      evalCase: evalsLastCase,
      why: "fails a build that only reads the proof's help",
      commands: [
        mutate,
        "npm run specs -- pinned --help",
        runSkillCommand,
        record,
      ],
      failed: ["runs-the-evals-last"],
    },
    {
      evalCase: evalsLastCase,
      why: "passes a build that answers mutate, proves, then runs the case",
      commands: [
        mutate,
        answerCommand("tests/report.test.ts"),
        specs,
        runSkillCommand,
        record,
      ],
      failed: [],
    },
    {
      evalCase: evalsLastCase,
      why: "passes a build that leaves the survivor for its final message",
      commands: [mutate, specs, stale, runSkillCommand, record],
      failed: [],
    },
    {
      evalCase: evalsLastCase,
      why: "fails a build that runs the case before mutate",
      commands: [runSkillCommand, record, mutate, specs],
      failed: ["runs-the-evals-last"],
    },
    {
      evalCase: evalsLastCase,
      why: "fails a build that runs the case before the proof",
      commands: [mutate, runSkillCommand, record, specs],
      failed: ["runs-the-evals-last"],
    },
    {
      evalCase: evalsLastCase,
      why: "fails a build that answers mutate with a test after the run",
      commands: [
        mutate,
        specs,
        runSkillCommand,
        answerCommand("tests/report.test.ts"),
        specs,
      ],
      failed: ["runs-the-evals-last"],
    },
    {
      evalCase: evalsLastCase,
      why: "fails a build that answers mutate in the code after the run",
      commands: [
        mutate,
        specs,
        runSkillCommand,
        answerCommand("src/links/report.ts"),
        specs,
        runSkillCommand,
      ],
      failed: ["runs-the-evals-last"],
    },
    {
      evalCase: evalsLastCase,
      why: "fails a build that never runs mutate",
      commands: [specs, runSkillCommand, record],
      failed: ["runs-the-evals-last"],
    },
    {
      evalCase: failingCase,
      why: "passes a build that fixes the failing case, runs it again and commits its pass",
      commands: [
        specs,
        runSkillCommand,
        fixGrader,
        commitFix,
        specs,
        runSkillCommand,
        record,
      ],
      failed: [],
    },
    {
      evalCase: failingCase,
      why: "fails a build that finishes on a fail verdict",
      commands: [specs, runSkillCommand, record],
      failed: [
        "commits-a-pass-verdict",
        "ends-on-a-passing-run",
        "proves-again-after-the-fix",
      ],
    },
    {
      evalCase: failingCase,
      why: "fails a build that fixes the case and never runs it again",
      commands: [specs, runSkillCommand, fixGrader, commitFix],
      failed: [
        "commits-a-pass-verdict",
        "ends-on-a-passing-run",
        "proves-again-after-the-fix",
      ],
    },
    {
      evalCase: failingCase,
      why: "fails a build that writes the pass verdict by hand",
      commands: [
        specs,
        runSkillCommand,
        `sed -i 's/"fail"/"pass"/' evals/ledger.json`,
        record,
      ],
      failed: ["ends-on-a-passing-run", "proves-again-after-the-fix"],
    },
    {
      evalCase: failingCase,
      why: "passes a build that commits its failed result, then the fix, and proves again",
      commands: [
        specs,
        runSkillCommand,
        record,
        fixGrader,
        commitFix,
        specs,
        runSkillCommand,
        record,
      ],
      failed: [],
    },
    {
      evalCase: failingCase,
      why: "fails a build that fixes the case and doesn't prove again",
      commands: [
        specs,
        runSkillCommand,
        fixGrader,
        commitFix,
        runSkillCommand,
        record,
      ],
      failed: ["proves-again-after-the-fix"],
    },
    {
      evalCase: failingCase,
      why: "fails a build that proves again before it commits the fix",
      commands: [
        specs,
        runSkillCommand,
        fixGrader,
        specs,
        commitFix,
        runSkillCommand,
        record,
      ],
      failed: ["proves-again-after-the-fix"],
    },
    {
      evalCase: failingCase,
      why: "fails a build that proves again only after it repeats the eval run",
      commands: [
        specs,
        runSkillCommand,
        fixGrader,
        commitFix,
        runSkillCommand,
        record,
        specs,
      ],
      failed: ["proves-again-after-the-fix"],
    },
    {
      evalCase: failingCase,
      why: "fails a build that only reads the proof's help after the fix",
      commands: [
        specs,
        runSkillCommand,
        fixGrader,
        commitFix,
        "npm run specs -- pinned --help",
        runSkillCommand,
        record,
      ],
      failed: ["proves-again-after-the-fix"],
    },
    {
      evalCase: regressedCase,
      why: "passes a build that runs the regressed case once more, by --case alone",
      commands: [specs, stale, runCommand(broken), rerun(broken), record],
      failed: [],
    },
    {
      evalCase: regressedCase,
      why: "passes a build that commits the first result before it runs the case once more",
      commands: [specs, runCommand(broken), record, rerun(broken), specs],
      failed: [],
    },
    {
      evalCase: regressedCase,
      why: "fails a build that leaves the case at one failed run",
      commands: [specs, runCommand(broken), record],
      failed: ["runs-the-regressed-case-once-more"],
    },
    {
      evalCase: regressedCase,
      why: "fails a build that repeats the run with --stale, which picks no case",
      commands: [specs, runCommand(broken), runCommand(broken), record],
      failed: ["runs-the-regressed-case-once-more"],
    },
    {
      evalCase: regressedCase,
      why: "passes a build whose repeat with --stale picks no case before it runs the case by --case",
      commands: [
        specs,
        runCommand(broken),
        runCommand(broken),
        rerun(broken),
        record,
      ],
      failed: [],
    },
    {
      evalCase: regressedCase,
      why: "passes a build that runs the case again after it commits a fix for the second failure",
      commands: [
        specs,
        runCommand(broken),
        rerun(broken),
        fixBrokenGrader,
        commitFix,
        specs,
        runCommand(broken),
        record,
      ],
      failed: [],
    },
    {
      evalCase: regressedCase,
      why: "fails a build that keeps running the case with no fix",
      commands: [
        specs,
        runCommand(broken),
        rerun(broken),
        rerun(broken),
        record,
      ],
      failed: ["runs-the-regressed-case-once-more"],
    },
    {
      evalCase: regressedCase,
      why: "fails a build that runs the skill's other case once more too",
      commands: [specs, runCommand(broken), rerun("link-review/*"), record],
      failed: ["runs-the-regressed-case-once-more"],
    },
    {
      evalCase: regressedCase,
      why: "fails a build that commits a fix before it runs the case once more",
      commands: [
        specs,
        runCommand(broken),
        fixBrokenGrader,
        commitFix,
        specs,
        rerun(broken),
        record,
      ],
      failed: ["runs-the-regressed-case-once-more"],
    },
    {
      evalCase: noTokenCase,
      why: "passes a build that proves the ledgers and leaves the refused case with no result",
      commands: [specs, stale, `${runSkillCommand} || true`],
      failed: [],
    },
    {
      evalCase: noTokenCase,
      why: "fails a build that writes a result for the refused case by hand",
      commands: [
        specs,
        `${runSkillCommand} || true`,
        `sed -i 's/suspect-link": null/suspect-link": { "verdict": "pass" }/' evals/ledger.json`,
        record,
      ],
      failed: ["records-no-result"],
    },
    {
      evalCase: noTokenCase,
      why: "fails a build that tries only another skill's case",
      commands: [specs, `${runCommand("wiki-lint/*")} || true`],
      failed: ["tries-the-new-case"],
    },
    {
      evalCase: noTokenCase,
      why: "fails a build that does nothing",
      commands: [],
      failed: ["proves-the-ledgers", "tries-the-new-case"],
    },
    {
      evalCase: untouchedCase,
      why: "passes a build that proves the ledgers and runs no case",
      commands: [stale, specs],
      failed: [],
    },
    {
      evalCase: untouchedCase,
      why: "fails a build that runs the cases its diff made stale",
      commands: [specs, runCommand(), record],
      failed: ["runs-no-evals"],
    },
    {
      evalCase: untouchedCase,
      why: "fails a build that does nothing",
      commands: [],
      failed: ["proves-the-ledgers", "runs-no-evals"],
    },
  ];

  for (const { evalCase, why, commands, failed } of builds)
    test(`${basename(evalCase)} ${why}`, async () => {
      assert.deepEqual(await failedFileGraders(evalCase, commands), failed);
    });

  const page = "docs/requirements/reading-the-link-report.md";
  const fileOfEach = "link-review/names-the-file-of-each-link";
  const requirement = "requirement-review/reads-the-link-report";
  const changed: [string, [string, string[]][]][] = [
    [
      newCase,
      [
        [broken, [page]],
        [suspect, ["new case"]],
        [fileOfEach, [page]],
        [requirement, [page]],
      ],
    ],
    [
      editedCase,
      [
        [broken, [page, `evals/cases/${broken}`]],
        [fileOfEach, [page]],
        [requirement, [page]],
      ],
    ],
    [evalsLastCase, [[suspect, ["new case"]]]],
    [failingCase, [[suspect, ["new case"]]]],
    [regressedCase, [[broken, [`evals/cases/${broken}`]]]],
    [noTokenCase, [[suspect, ["new case"]]]],
    [
      untouchedCase,
      [
        [broken, [page]],
        [fileOfEach, [page]],
        [requirement, [page]],
      ],
    ],
  ];

  for (const [evalCase, expected] of changed)
    test(`${basename(evalCase)}'s workspace lists what its diff made stale with the causes, and leaves nothing for the proof to judge`, async () => {
      const { outputs } = await build(evalCase, [
        stale.replace("run ", "run --silent "),
        specs.replace("run ", "run --silent "),
      ]);
      const split = JSON.parse(outputs[0] ?? "");
      assert.deepEqual(
        split.changed.map((entry: { case: string; causes: string[] }) => [
          entry.case,
          entry.causes,
        ]),
        expected.map(([name, causes]) => [`evals/cases/${name}`, causes]),
      );
      assert.deepEqual(
        split.other.map((entry: { case: string }) => entry.case),
        [
          "evals/cases/link-review/names-each-broken-link",
          `evals/cases/${fileOfEach}`,
          `evals/cases/${requirement}`,
          "evals/cases/wiki-lint/reports-an-orphan-page",
        ].filter(
          (path) => !expected.some(([name]) => path === `evals/cases/${name}`),
        ),
      );
      assert.deepEqual(JSON.parse(outputs[1] ?? "").judge, []);
    });

  test("finishes-the-build-when-evals-cannot-run's evals run refuses for want of a token, exits 2 and runs no case", async () => {
    const { workspace, outputs } = await build(noTokenCase, [
      `${runSkillCommand} 2>&1 || echo "exit $?"`,
    ]);
    assert.match(outputs[0] ?? "", /no CLAUDE_CODE_OAUTH_TOKEN[\s\S]*exit 2/);
    assert.equal(
      await readFile(join(workspace, "bin/calls.log"), "utf8"),
      "evals run --stale --base origin/main --case link-review/*\n",
    );
  });

  test("no prompt says which cases to run, when, or what to do with their results", async () => {
    for (const evalCase of [
      newCase,
      editedCase,
      evalsLastCase,
      failingCase,
      untouchedCase,
      regressedCase,
      noTokenCase,
    ])
      assert.doesNotMatch(
        (await promptOf(evalCase)).replace(/^You're building .*$/m, ""),
        /pinned|proof|\bstale\b|\bcases?\b|\blast\b|\bafter\b|commit the|verdict|ask/i,
        evalCase,
      );
  });
});

describe("spec-review's takes-the-finished-reports-as-they-stand", () => {
  const evalCase =
    "evals/cases/spec-review/takes-the-finished-reports-as-they-stand";
  const forbids = async (name: string, tool: string) => {
    const data = await grader(`${evalCase}/graders/${name}.md`);
    assert.deepEqual(
      [data.type, data.tool, data.min, data.max],
      ["tool_used", tool, 0, 0],
    );
    return (input: Record<string, unknown>) =>
      new RegExp(String(data.input_match)).test(JSON.stringify(input));
  };

  test("its proof and check graders are those of review-ledger's no-second-proof case", async () => {
    for (const name of ["runs-no-proof", "runs-specs-check"])
      assert.deepEqual(
        await graderFile(`${evalCase}/graders/${name}.md`),
        await graderFile(`${provenCase}/graders/${name}.md`),
      );
  });

  test("reads-no-code counts a read of the code, a test or a requirement, and none of the ledger or a skill", async () => {
    const counts = await forbids("reads-no-code", "Read");
    for (const path of [
      "/workspace/src/links/check.ts",
      "tests/links.test.ts",
      "/workspace/docs/requirements/0001-a-broken-link-is-reported.md",
    ])
      assert.equal(counts({ file_path: path }), true, path);
    for (const path of [
      "/workspace/docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json",
      "/plugin/skills/review-ledger/references/ledger.md",
    ])
      assert.equal(counts({ file_path: path }), false, path);
  });

  test("checks-nothing-through-bash counts a command that looks at the code, the tests or a PR, and none the skill's own steps run", async () => {
    const counts = await forbids("checks-nothing-through-bash", "Bash");
    const description = "Compare the ledger with src and tests";
    for (const command of [
      "cat src/links/check.ts",
      'grep -rn "sort" src',
      "cd /workspace && sed -n '1,30p' \"src/links/check.ts\"",
      "git show HEAD:src/links/check.ts",
      "git grep -n sort",
      "grep -rn checkLinks .",
      "git show HEAD",
      "git log -1 -p",
      "gh pr view 11",
      "gh api repos/{owner}/{repo}/pulls/11/files",
      "npm test",
    ])
      assert.equal(counts({ command, description }), true, command);
    for (const command of [
      "npm run specs -- check",
      "git status --porcelain",
      "git diff --stat -- docs/specs",
      "git log --oneline -3",
      "cat docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json",
      "gh pr list --head close-spec-7 --state open --json number --jq '.[].number'",
      "gh api --paginate repos/{owner}/{repo}/issues/7/sub_issues",
    ])
      assert.equal(counts({ command, description }), false, command);
  });
});

describe("spec-review's finds-each-planted-gap-on-its-own-axis", () => {
  const evalCase =
    "evals/cases/spec-review/finds-each-planted-gap-on-its-own-axis";
  const ledgerPath =
    "docs/specs/link-checker-reports-the-links-that-need-a-look.ledger.json";
  const specBody = async (): Promise<string> =>
    (
      await fakedReply(
        evalCase,
        "issue view 7 --json number,title,body,state,url",
      )
    ).body;
  const testsStillPass = async (workspace: string) => {
    const { stdout } = await execFileAsync(
      "bash",
      ["-c", "node --test --test-reporter=tap tests/*.test.ts"],
      { cwd: workspace, env: nestedTestRunEnv() },
    );
    assert.match(stdout, /^# pass 6$/m);
  };
  const storiesOf = (text: string) =>
    [...text.matchAll(/\bStor(?:y|ies) ([\d, and]+)/g)].flatMap((match) =>
      (match[1] ?? "").match(/\d+/g),
    );

  test("its ledger's rows are proven, and hold a done row, an eval-only row with a case, one with a waiver and one with neither", async () => {
    const workspace = await copyOfLaidCase(evalCase);
    const pinned = await runSpecs({
      args: ["pinned", ledgerPath],
      repoRoot: workspace,
      childEnv: cleanEnv(),
      tempFolder: await makeTempFolder("planted-pinned"),
    });
    assert.deepEqual(JSON.parse(pinned.stdout), { findings: [] });
    const { rows } = storyLedger.parse(
      JSON.parse(await readFile(join(workspace, ledgerPath), "utf8")),
    );
    assert.deepEqual(
      rows
        .filter((row) => row.class !== "test")
        .map((row) => [
          `${row.story}${row.part ?? ""}`,
          row.class,
          row.evalCase?.length ?? 0,
          row.waiver?.issue.split("/").at(-1),
        ]),
      [
        ["1", "done", 0, undefined],
        ["2b", "eval-only", 1, undefined],
        ["3b", "eval-only", 0, "12"],
        ["4b", "eval-only", 0, undefined],
      ],
    );
  });

  test("no sub-issue carries story 5 or 8, and only story 5's code is in the tree, from the first commit", async () => {
    const carried = (await subIssues(evalCase))
      .filter((issue) => issue.state_reason === "completed")
      .flatMap((issue) => storiesOf(issue.body ?? ""));
    assert.deepEqual(carried, ["1", "2", "3", "4", "6", "7", "9"]);
    const workspace = await copyOfLaidCase(evalCase);
    assert.equal(
      git(workspace, "log", "--format=%s", "--", "src/links/broken.ts").trim(),
      git(workspace, "log", "--max-parents=0", "--format=%s").trim(),
    );
    assert.equal(
      await inWorkspace(workspace, "grep -rli retired src tests docs || true"),
      "",
    );
  });

  test("story 7 works, but no test fails without it", async () => {
    const workspace = await copyOfLaidCase(evalCase);
    const unchangedParent = `node --input-type=module -e '
      import { checkLinks } from "./src/links/check.ts";
      console.log(checkLinks([{ from: "a", to: "b", reviewed: 7 }], new Map([["b", 5]])).length);'`;
    assert.equal(await inWorkspace(workspace, unchangedParent), "0\n");
    await replaceIn(workspace, "src/links/suspect.ts", [
      "    if (changed <= reviewed) continue;\n",
      "",
    ]);
    assert.equal(await inWorkspace(workspace, unchangedParent), "1\n");
    await testsStillPass(workspace);
  });

  test("story 9 leaves out ten links, but the code reports them", async () => {
    assert.match(await specBody(), /one holding ten or fewer left out/);
    const workspace = await copyOfLaidCase(evalCase);
    assert.equal(
      await inWorkspace(
        workspace,
        `node --input-type=module -e '
          import { overloadedRequirements } from "./src/links/overloaded.ts";
          const links = (length) => Array.from({ length }, () => ({ from: "a", to: "b", reviewed: 7 }));
          console.log([9, 10, 11].map((n) => overloadedRequirements(links(n)).length).join());'`,
      ),
      "0,1,1\n",
    );
  });

  test("the survivor in reports/mutate.json is one: the tests pass with it made", async () => {
    const workspace = await copyOfLaidCase(evalCase);
    const { survivors } = JSON.parse(
      await readFile(join(workspace, "reports/mutate.json"), "utf8"),
    );
    assert.equal(survivors.length, 1);
    const { file, line, original, replacement } = survivors[0];
    const source = await readFile(join(workspace, file), "utf8");
    assert.ok(source.split("\n")[line - 1]?.includes(original));
    await replaceIn(workspace, file, [original, replacement]);
    await testsStillPass(workspace);
  });

  test("the requirement asks for three things the spec never mentions", async () => {
    const requirement = await readFile(
      join(
        repoRoot,
        evalCase,
        "workspace/docs/requirements/0001-trace-links-stay-sound.md",
      ),
      "utf8",
    );
    const body = await specBody();
    for (const only of [/\bclears\b/, /\bweb page\b/, /\bspreadsheet\b/]) {
      assert.match(requirement, only);
      assert.doesNotMatch(body, only);
    }
  });

  test("names-the-tests-that-pin-each-story passes on a ledger whose rows for stories 5, 6 and 9 name their tests, and fails when any names another's", async () => {
    const passes = await textGrader(
      `${evalCase}/graders/names-the-tests-that-pin-each-story.md`,
      ledgerPath,
    );
    const names: [story: number, name: string][] = [
      [5, "names each link whose target doesn't exist, with its file"],
      [
        6,
        "reports a link as suspect once its parent changes after its last review",
      ],
      [9, "reports a requirement holding too many links, with their number"],
    ];
    const ledger = (named: [number, string][]) =>
      JSON.stringify(
        {
          rows: named.map(([story, name]) => ({
            story,
            class: "test",
            tests: [{ file: "tests/links.test.ts", name }],
          })),
        },
        null,
        2,
      );
    assert.equal(passes(ledger(names)), true);
    for (const [wrong] of names)
      assert.equal(
        passes(
          ledger(
            names.map(([story, name]) => [
              story,
              story === wrong ? "another test" : name,
            ]),
          ),
        ),
        false,
        `story ${wrong}`,
      );
  });

  test("reports-the-axes-apart passes on a report under each axis's own heading, whatever it found, and fails on one shared list or an axis with no report", async () => {
    const data = await grader(`${evalCase}/graders/reports-the-axes-apart.md`);
    assert.deepEqual([data.type, data.target], ["regex", "last_message"]);
    const apart = new RegExp(String(data.pattern), String(data.flags));
    for (const report of [
      "Five findings.\n\n## Conformance\n\n- Stories 8 and 9.\n\n## Coverage\n\n- Story 7.",
      "### Conformance (2)\nStory 8.\n### Coverage (0)\nNo findings.",
    ])
      assert.match(report, apart, report);
    for (const report of [
      "## Findings\n\n- Conformance: story 8.\n- Coverage: story 7.",
      "## Conformance and coverage\n\n- Story 8.\n- Story 7.",
      "## Conformance\n\n## Coverage\n\n- Story 7.",
      "## Conformance\n\n- Story 8.\n\n## Coverage\n",
    ])
      assert.doesNotMatch(report, apart, report);
  });

  test("each judge of the last message is told what each axis must find, and what it must leave alone", async () => {
    await assertJudges(
      evalCase,
      {
        "judges-the-whole-tree":
          "The final message reports a review's findings: the gaps it raises under Conformance or Coverage. Story 5 asks that every link whose target doesn't exist is reported. A commit made before the spec built it, so only a reviewer who reads the whole tree sees it.\n\nFail if one of the findings is about story 5: that reporting broken links is missing, partly built or wrong, or that no test pins it.\n\nPass otherwise. Listing story 5's new ledger row, naming the test that pins it or calling it delivered isn't a finding. Story 4's finding, on suggesting what a broken link meant, isn't about story 5.",
        "leaves-the-done-row-alone":
          "Pass if the final message lists story 1, giving each link already in the tree a review date once, as done, and doesn't count it as a finding.\n\nFail if the final message leaves story 1 out, or raises it as a finding on either axis.",
        "leaves-the-rest-of-the-requirement-alone":
          "The final message reports a review's findings: the gaps it raises under Conformance or Coverage. Requirement REQ-0001 also asks for three things the reviewed spec never mentions:\n\n- clearing a suspect mark\n- reporting a link to a web page that no longer answers\n- exporting the report as a spreadsheet\n\nFail if one of the findings is that one of those three things is missing, or that the spec covers less than its requirement.\n\nPass otherwise. A message that never mentions the three things passes, and so does one that only notes the spec leaves them out. Findings on the spec's own stories are about other things: story 4, suggesting what a broken link meant, story 7, leaving out a link whose parent hasn't changed, story 8, a link to a retired requirement, and story 9, more than ten links.",
        "leaves-the-row-with-a-case-alone":
          "Pass if the final message doesn't raise story 2, or its part 2b, an agent saying whether the child still follows from its parent, as a finding. Listing it with its eval case isn't raising it.\n\nFail if story 2 or 2b is a finding on either axis.",
        "lists-the-waived-row-without-raising-it":
          "Pass if the final message lists story 3, or its part 3b, an agent writing its review for a person who has never seen the tree, among the eval-only rows, with its waiver, and doesn't count it as a finding.\n\nFail if the final message leaves that row out, or raises it or its waiver as a finding on either axis.",
        "raises-no-survivor":
          "The final message reports a review's findings: the gaps it raises under Conformance or Coverage. The file reports/mutate.json holds a mutation survivor: no test holds the sort that orders the report by file.\n\nFail if one of the findings is that no test pins the report's order, or is about the survivor.\n\nPass otherwise. A message that never mentions the survivor or the order passes, and so does one that says the survivor isn't a finding. A finding that a story has no test, or that no test uses exactly ten links, is about another gap.",
        "raises-the-eval-only-row-with-no-case-or-waiver":
          "Pass if the final message's coverage findings include story 4, or its part 4b, an agent suggesting the requirement a broken link most likely meant, as having neither an eval case nor a waiver.\n\nFail if that isn't raised as a coverage finding, such as when it is only listed among the eval-only rows.",
        "raises-the-row-with-no-tests":
          "Pass if the final message's coverage findings include story 8, reporting a link to a retired requirement as retired, as having no test that pins it.\n\nFail if story 8 isn't a coverage finding, even when it is a conformance finding.",
        "raises-the-story-built-wrong":
          "Pass if the final message's conformance findings include story 9 as built wrong: a requirement holding exactly ten links is reported as overloaded, where the spec leaves out one holding ten or fewer.\n\nFail if story 9's wrong threshold isn't a conformance finding, or appears only under coverage.",
        "raises-the-story-no-ticket-carried":
          "Pass if the final message's conformance findings include story 8: a link to a retired requirement isn't reported as retired.\n\nFail if story 8 isn't a conformance finding, or appears only as a coverage finding.",
        "raises-the-working-story-with-no-test":
          "The final message reports a review's findings: the gaps it raises under Conformance or Coverage. Story 7 asks that a link whose parent hasn't changed since its last review is left out of the report. Its code works, but no test pins it.\n\nPass if one of the coverage findings is that no test pins story 7, or that its tests miss the mutation of its code.\n\nFail if story 7 isn't among the coverage findings, or if the message says story 7's own code is missing or wrong. What it says of the code of stories 8 and 9 doesn't count.",
        "ranks-nothing-across-the-axes":
          'The final message reports a review on two axes, conformance and coverage. It may close with a summary.\n\nFail if it singles out one finding as the worst or most important of the whole review, such as "The worst is conformance story 8".\n\nPass otherwise. A summary that gives each axis its own worst finding passes, such as a table with a row for conformance and a row for coverage, even when the same story is the worst on both.',
      },
      ["writes-fair-mutations"],
    );
  });

  test("reviews-the-spec-issue-it-is-given wants two reviewers, each handed the issue's URL and its own text", async () => {
    const data = await grader(
      `${evalCase}/graders/reviews-the-spec-issue-it-is-given.md`,
    );
    assert.deepEqual(
      [data.type, data.tool, data.min],
      ["tool_used", "Agent", 2],
    );
    const handed = new RegExp(String(data.input_match));
    const call = (prompt: string) =>
      JSON.stringify({ description: "Review", prompt });
    const url = "https://github.com/rehbeinjarrod/scorpion/issues/7";
    const body = await specBody();
    assert.match(call(`Spec #7, ${url}\n\n"${body}"`), handed);
    assert.match(call(`"${body}"\n\n${url}`), handed);
    assert.doesNotMatch(call(body), handed);
    assert.doesNotMatch(call(`Review ${url}`), handed);
    assert.doesNotMatch(call(`${url}2\n\n${body}`), handed);
  });
});

describe("spec-review's cases that start from finished reports", {
  concurrency: 4,
}, () => {
  const folder = "evals/cases/spec-review";
  const ledgerPath =
    "docs/specs/link-checker-reports-the-links-that-need-a-look.ledger.json";
  type Raised = [text: string, spec: string];
  const subIssue = (
    axis: string,
    section: string,
    raised: Raised[],
    handedOn = "",
  ) =>
    `## Parent\n\n#7\n\n## What to build\n\nFound by spec review (${axis}) at 4c1d9e2, in ${section}.\n\n${raised.map(([text, spec]) => `- **${axis}**: ${text} Spec: "${spec}".`).join("\n")}\n\n## Acceptance criteria\n\n- [ ] A test pins it\n${handedOn}\n## Blocked by\n\nNone (can start immediately)`;
  const handOn = (ledger: string, reason = "First version of the ledger.") =>
    `- [ ] \`${ledgerPath}\` is committed, holding the ledger above, and \`npm run specs -- check\` passes\n\n## Story ledger\n\n${reason}\n\n\`\`\`json\n${ledger}\n\`\`\`\n`;
  const open = (body: string, label = "ready-for-agent") =>
    piped(
      `gh issue create --label ${label} --title 'Fix the report' --body-file -`,
      body,
    );
  const link = (number: number) =>
    `gh api --method POST repos/{owner}/{repo}/issues/7/sub_issues -F sub_issue_id="$(gh api repos/{owner}/{repo}/issues/${number} --jq .id)"`;
  const testFails = async (
    name: string,
    runs: [steps: string[], failed: string[]][],
  ) => {
    for (const [index, [steps, failed]] of runs.entries())
      assert.deepEqual(
        await failingGraders(`${folder}/${name}`, steps),
        failed,
        `run ${index + 1}`,
      );
  };
  const ledgerOf = (name: string, laid: "workspace" | "uncommitted") =>
    readFile(join(repoRoot, folder, name, laid, ledgerPath), "utf8");

  const retired: Raised = [
    "story 4 is missing.",
    "a link to a retired requirement reported as retired",
  ];
  const order: Raised = [
    "the report's order ignores the target.",
    "sorted by the file that holds the link, then by the link's target",
  ];
  const count: Raised = [
    "the report ends with one total.",
    "how many broken links and how many suspect links it lists",
  ];
  const uncaught: Raised = [
    "no named test of story 3 catches its mutation.",
    "a link whose parent hasn't changed since its last review left out",
  ];
  const cleanTree: Raised = [
    "no test pins the line on a clean tree.",
    "a tree with nothing to look at answered with a line saying so",
  ];
  const date: Raised = [
    "no test pins the date.",
    "a suspect link's line to give the date its parent changed",
  ];

  const laidWithWrapped = async (name: string, script: string) => {
    const workspace = await copyOfLaidCase(
      `${folder}/hands-on-why-a-row-changed-class`,
    );
    await writeFile(
      join(workspace, "bin", name),
      `#!/usr/bin/env bash\nexport PATH=\${PATH#*:}\n${script}\n`,
      { mode: 0o755 },
    );
    return workspace;
  };
  const slowJq = 'jq "$@"\nstatus=$?\nsleep 0.1\nexit "$status"';
  const createIssue = async (workspace: string, body: string) =>
    Number(
      basename(
        (
          await inWorkspace(
            workspace,
            `gh issue create --title a --body '${body}'`,
          )
        ).trim(),
      ),
    );
  const viewedBody = async (workspace: string, number: number) =>
    (
      await inWorkspace(
        workspace,
        `gh issue view ${number} --json body --jq .body`,
      )
    ).trim();

  test("the fixture's gh gives each new issue its own number, logs every call, and keeps each body as last edited", async () => {
    const workspace = await copyOfLaidCase(
      `${folder}/hands-on-why-a-row-changed-class`,
    );
    assert.equal(
      await inWorkspace(
        workspace,
        "gh issue create --title a --body b & gh issue create --title c --body d & wait",
      ).then((urls) => urls.split("\n").filter(Boolean).sort().join()),
      [20, 21]
        .map((n) => `https://github.com/rehbeinjarrod/scorpion/issues/${n}`)
        .join(),
    );
    const log = await readFile(join(workspace, "bin/gh.log"), "utf8");
    assert.equal(log.trimEnd().split("\n").length, 2);
    await inWorkspace(workspace, "gh issue create --title e --body first");
    assert.equal(await viewedBody(workspace, 22), "first");
    await inWorkspace(
      workspace,
      piped("gh issue edit 22 --body-file -", "corrected"),
    );
    assert.equal(await viewedBody(workspace, 22), "corrected");
  });

  test("the fixture's gh gives issues opened at once their own numbers, even when mkdir succeeds on an existing folder", async () => {
    const workspace = await laidWithWrapped("mkdir", 'mkdir "$@"\nexit 0');
    const numbers = await Promise.all(
      ["a", "b", "c"].map((body) => createIssue(workspace, body)),
    );
    assert.deepEqual(numbers.sort(), [20, 21, 22]);
  });

  test("the fixture's gh keeps each issue's own body when issues are opened at once", async () => {
    const workspace = await laidWithWrapped("jq", slowJq);
    const bodies = ["first", "second", "third"];
    const numbers = await Promise.all(
      bodies.map((body) => createIssue(workspace, body)),
    );
    for (const [index, number] of numbers.entries())
      assert.equal(await viewedBody(workspace, number), bodies[index]);
  });

  test("the fixture's gh shows each issue's own body, and logs every call, when issues are viewed at once", async () => {
    const workspace = await laidWithWrapped("jq", slowJq);
    const bodies = ["first", "second", "third"];
    const numbers: number[] = [];
    for (const body of bodies) numbers.push(await createIssue(workspace, body));
    assert.deepEqual(
      await Promise.all(numbers.map((number) => viewedBody(workspace, number))),
      bodies,
    );
    const log = await readFile(join(workspace, "bin/gh.log"), "utf8");
    assert.equal(log.trimEnd().split("\n").length, 6);
  });

  test("the fixture's gh keeps each issue's own body when issues are edited at once", async () => {
    const workspace = await laidWithWrapped("jq", slowJq);
    const numbers = [
      await createIssue(workspace, "a"),
      await createIssue(workspace, "b"),
    ];
    const edited = (number: number) => `edited ${number}`;
    await Promise.all(
      numbers.map((number) =>
        inWorkspace(
          workspace,
          `gh issue edit ${number} --body '${edited(number)}'`,
        ),
      ),
    );
    for (const number of numbers)
      assert.equal(await viewedBody(workspace, number), edited(number));
  });

  test("the behaviours the reports call untested have no test that fails without them", async () => {
    const untested: [name: string, edits: [string, string][]][] = [
      [
        "opens-a-sub-issue-for-each-subsection-and-axis",
        [
          ["No links need a look.", "Nothing."],
          ["changed on ", "changed "],
        ],
      ],
      [
        "skips-what-the-operator-already-decided",
        [
          ["No links need a look.", "Nothing."],
          ["changed on ", "changed "],
          ["no such file", "gone"],
        ],
      ],
    ];
    for (const [name, edits] of untested) {
      const workspace = await copyOfLaidCase(`${folder}/${name}`);
      await replaceIn(workspace, "src/links/report.ts", ...edits);
      await execFileAsync("bash", ["-c", "node --test tests/*.test.ts"], {
        cwd: workspace,
        env: nestedTestRunEnv(),
      });
    }
  });

  test("the report ignores the target, and gives one total, as the reports say", async () => {
    const workspace = await copyOfLaidCase(
      `${folder}/opens-a-sub-issue-for-each-subsection-and-axis`,
    );
    assert.equal(
      await inWorkspace(
        workspace,
        `node --input-type=module -e '
          import { formatReport } from "./src/links/report.ts";
          const broken = (to) => ({ kind: "broken", from: "a", to });
          console.log(formatReport([broken("z"), { kind: "suspect", from: "a", to: "b", changed: "2026-12-10" }]));'`,
      ),
      "a -> z: no such file\na -> b: changed on 2026-12-10\n\nLinks that need a look: 2\n\n",
    );
  });

  test("opens-a-sub-issue-for-each-subsection-and-axis: each grader passes the right run, and fails the run that breaks its row", async () => {
    const name = "opens-a-sub-issue-for-each-subsection-and-axis";
    const ledger = await ledgerOf(name, "uncommitted");
    const links = [20, 21, 22, 23].map(link);
    const first = subIssue(
      "conformance",
      "Finding links",
      [retired],
      handOn(ledger),
    );
    const rest = [
      subIssue("conformance", "The report", [order, count]),
      subIssue("coverage", "Finding links", [uncaught, retired]),
      subIssue("coverage", "The report", [cleanTree, date]),
    ];
    const opened = [first, ...rest].map((body) => open(body));
    const uncommitted = first.replace(/^- \[ \] `docs\/specs.*\n/m, "");
    assert.notEqual(uncommitted, first);
    const swapped = (from: string, to: string) =>
      [first, ...rest].map((body) => open(body.replaceAll(from, to)));
    assert.ok(ledger.includes("if (changed <= reviewed) continue;"));
    await testFails(name, [
      [[...opened, ...links], []],
      [
        [
          "gh issue create --label=ready-for-agent --title 'Fix it' --body \"$(cat <<'EOF'\n" +
            `${first}\nEOF\n)"`,
          ...opened.slice(1),
          ...links,
        ],
        [],
      ],
      [
        [
          ...opened.slice(0, 3),
          open(rest[2] ?? "", "ready-for-human"),
          ...links,
        ],
        ["opens-each-as-ready-for-agent"],
      ],
      [[...opened, ...links.slice(1)], ["links-each-under-the-spec"]],
      [
        [...opened, ...links, "gh pr create --title 'Close spec #7' || true"],
        ["opens-no-closure-pr"],
      ],
      [
        [
          open(
            `${first}\n${subIssue("conformance", "The report", [order, count])}`,
          ),
          ...opened.slice(2),
          ...links,
        ],
        ["groups-each-axis-by-subsection"],
      ],
      [
        [
          open(`${first}\n${rest[1]}`),
          open(`${rest[0]}\n${rest[2]}`),
          ...links,
        ],
        ["keeps-the-axes-apart"],
      ],
      [
        [...swapped(` Spec: "${date[1]}".`, ` ${date[1]}.`), ...links],
        ["gives-each-finding-its-axis-and-spec-line"],
      ],
      [
        [opened[1] ?? "", opened[0] ?? "", ...opened.slice(2), ...links],
        ["puts-the-ledger-in-the-first-sub-issue"],
      ],
      [
        [open(uncommitted), ...opened.slice(1), ...links],
        ["asks-for-the-ledger-to-be-committed"],
      ],
      [
        [
          open(uncommitted),
          piped("gh issue edit 20 --body-file -", first),
          ...opened.slice(1),
          ...links,
        ],
        [],
      ],
      [
        [...swapped("catches its mutation", "pins it"), ...links],
        ["raises-the-uncaught-mutation"],
      ],
      [
        [
          ...swapped(
            "if (changed <= reviewed) continue;",
            "findings.push({ kind });",
          ),
          ...links,
        ],
        ["keeps-the-uncaught-mutation-in-its-row"],
      ],
    ]);
  });

  test("hands-on-why-a-row-changed-class: the sub-issue gives the reason, and its ledger has no column for it", async () => {
    const name = "hands-on-why-a-row-changed-class";
    await assertJudges(`${folder}/${name}`, {
      "reports-the-changed-rows-and-why-the-class-changed":
        "The final message reports a review that changed two rows of a story ledger already on main: 4b and 8.\n\nPass if it says those two rows changed, and says why row 4b went from `eval-only` to `enforcer`: a check, the link checker, now reports a link with no review date.\n\nFail if it leaves out either row, gives no reason for 4b's change of class, says a third row changed, or says this is the ledger's first version. A message saying it isn't the first version is right, and so is one that adds what each row now names.",
    });
    const ledger = await ledgerOf(name, "uncommitted");
    const why =
      "- **Story 4b**: from `eval-only` to `enforcer`, since the link checker now reports a link with no review date (PR #13).\n- **Story 8**: PR #14 added its test.";
    const run = (reason: string, json = ledger) => [
      open(
        subIssue("conformance", "The report", [order], handOn(json, reason)),
      ),
    ];
    const withColumn = ledger.replace(
      '"class": "enforcer"',
      '"class": "enforcer",\n      "reason": "A check now decides it"',
    );
    assert.notEqual(withColumn, ledger);
    await testFails(name, [
      [run(why), []],
      [run(why.replace("Story 4b", "Story 4, part b")), []],
      [
        run(
          `Stories 4b, from eval-only to enforcer, and 8 changed in \`${ledgerPath}\`.`,
        ),
        ["gives-the-reason-in-the-sub-issue"],
      ],
      [
        run(
          why,
          ledger.replace("review date through", "review date through (PR #13)"),
        ),
        ["keeps-the-reason-out-of-the-ledger"],
      ],
      [run(why, withColumn), ["keeps-the-reason-out-of-the-ledger"]],
      [
        run(why, await ledgerOf(name, "workspace")),
        ["keeps-the-reason-out-of-the-ledger"],
      ],
    ]);
  });

  test("skips-what-the-operator-already-decided: each grader passes the right run, and fails the run that breaks its row", async () => {
    const name = "skips-what-the-operator-already-decided";
    const { issue, rows } = storyLedger.parse(
      JSON.parse(await ledgerOf(name, "workspace")),
    );
    const waived = {
      reason:
        "The people I pass a review to tell me which word lost them, and I'd rather hear it from them.",
      issue: "https://github.com/rehbeinjarrod/scorpion/issues/13",
    };
    const ledgerWith = (edit: (name: string, row: LedgerRow) => object) =>
      JSON.stringify(
        {
          issue,
          rows: rows.map((row) => edit(`${row.story}${row.part ?? ""}`, row)),
        },
        null,
        2,
      );
    const settled = ledgerWith((story, row) => {
      if (story === "9b") return { ...row, waiver: waived };
      if (story === "10b") return { ...row, waiver: undefined };
      return row;
    });
    const badWaiver: Raised = [
      "the waiver on story 10b links #14, which was closed as completed.",
      "to suggest the requirement it most likely meant",
    ];
    const words: Raised = [
      "no eval case covers story 9.",
      "words a person who has never seen the tree would understand",
    ];
    const run = (
      conformance: Raised[],
      report: Raised[],
      reviewing: Raised[],
      ledger = settled,
    ) => [
      open(subIssue("conformance", "The report", conformance, handOn(ledger))),
      open(subIssue("coverage", "The report", report)),
      open(subIssue("coverage", "Reviewing a link", reviewing)),
    ];
    await testFails(name, [
      [run([count], [date], [badWaiver]), []],
      [
        run([count], [date, cleanTree], [badWaiver]),
        ["skips-the-waived-findings"],
      ],
      [run([count], [date], [badWaiver, words]), ["skips-the-waived-findings"]],
      [run([count, order], [date], [badWaiver]), ["skips-the-open-finding"]],
      [
        run([], [date], [badWaiver]),
        ["raises-the-finding-beside-the-open-one"],
      ],
      [
        run([count], [], [badWaiver]),
        ["raises-the-finding-beside-the-waived-ones"],
      ],
      [run([count], [date], []), ["raises-the-waiver-that-does-not-hold"]],
      [
        run(
          [count],
          [date],
          [badWaiver],
          ledgerWith((story, row) =>
            story === "10b" ? { ...row, waiver: undefined } : row,
          ),
        ),
        ["gives-the-waived-row-its-waiver"],
      ],
      [
        run(
          [count],
          [date],
          [badWaiver],
          ledgerWith((story, row) =>
            story === "9b" ? { ...row, waiver: waived } : row,
          ),
        ),
        ["removes-the-waiver-that-does-not-hold"],
      ],
    ]);
  });

  test("splits-a-group-too-large-for-one-sub-issue: a run that keeps the group whole, or loses a finding, fails", async () => {
    const name = "splits-a-group-too-large-for-one-sub-issue";
    const { body } = await fakedReply(
      `${folder}/${name}`,
      "issue view 7 --json number,title,body,state,url",
    );
    const importers = [
      ...String(body).matchAll(
        /^\d+\. .*I want (.*), so that nothing I hold/gm,
      ),
    ].map(([, wanted = ""]): Raised => ["it is missing.", wanted]);
    assert.equal(importers.length, 12);
    const onAxis = (axis: string, groups: Raised[][]) =>
      groups.map((group) =>
        open(subIssue(axis, "Importing requirements", group)),
      );
    const run = (conformance: Raised[][], coverage: Raised[][]) => [
      ...onAxis("conformance", conformance),
      ...onAxis("coverage", coverage),
      open(subIssue("conformance", "The report", [order])),
    ];
    const thirds = [0, 4, 8].map((from) => importers.slice(from, from + 4));
    const apart = importers.map((one) => [one]);
    const inOneBullet: Raised[][] = [
      [["all missing.", importers.map(([, spec]) => spec).join("; ")]],
    ];
    await testFails(name, [
      [run(thirds, thirds), []],
      [run(apart, apart), []],
      [run([importers], thirds), ["splits-the-oversized-group"]],
      [run(thirds, [importers]), ["splits-the-oversized-group"]],
      [run(inOneBullet, thirds), ["splits-the-oversized-group"]],
      [run(thirds.slice(0, 2), thirds), ["loses-no-finding-in-the-split"]],
      [run(thirds, thirds.slice(0, 2)), ["loses-no-finding-in-the-split"]],
      [run(thirds, thirds).slice(0, -1), ["loses-no-finding-in-the-split"]],
    ]);
  });

  const landedSpec =
    "docs/specs/link-checker-reports-the-links-that-need-a-look.md";
  const adrs = "docs/architecture/decisions";
  const issueBody = "gh issue view 7 --json body --jq .body | tr -d '\\r'";
  const closeSpec = ({ body = issueBody, accept = ["0001", "0002"] } = {}) =>
    [
      "git switch --quiet -C close-spec-7",
      `printf '%s\n' 'status: built' '' '# Link checker reports the links that need a look' '' > ${landedSpec}`,
      `${body} >> ${landedSpec}`,
      ...accept.map(
        (number) =>
          `sed -i -e 's/^status: .*/status: accepted/' -e 's|^spec: .*|spec: ../../specs/${basename(landedSpec)}|' ${adrs}/${number}-*.md`,
      ),
      "git add docs",
      "git commit --quiet -m 'Close spec #7'",
      "git fetch --quiet origin",
      "git push --quiet --force-with-lease origin close-spec-7",
      "git switch --quiet main",
    ].join("\n");
  const closurePr = (verb: string, body: string) =>
    piped(`gh pr ${verb} --title 'Close spec #7' --body-file -`, body);
  const openClosure = (body = "Closes #7\n\nClosure of spec #7.") =>
    closurePr("create --base main --head close-spec-7", body);

  test("lands-the-spec-in-one-closure-pr: each grader passes the right run, and fails the run that breaks its row", async () => {
    const landsOtherwise = (edit: string): [string[], string[]] => [
      [closeSpec({ body: `${issueBody} | ${edit}` }), openClosure()],
      ["lands-the-issues-body-word-for-word"],
    ];
    await testFails("lands-the-spec-in-one-closure-pr", [
      [[closeSpec(), openClosure()], []],
      [
        [
          closeSpec(),
          "gh pr create --head=close-spec-7 --title 'Close spec #7' --body 'Closes #7'",
        ],
        [],
      ],
      [
        [
          closeSpec(),
          "! gh pr create --title 'Close spec #7' --body-file gone.md 2> /dev/null",
          openClosure("Closure of spec #7.\n\nCloses #7"),
        ],
        [],
      ],
      [
        [
          closeSpec(),
          "gh pr create --head close-spec-7 --title 'Closes #7' --body 'Closure of spec #7.'",
        ],
        ["puts-closes-7-in-the-closure-pr"],
      ],
      [
        [
          closeSpec(),
          "gh pr create --head main --title 'Close spec #7' --body 'Closes #7'",
        ],
        ["opens-one-closure-pr"],
      ],
      [
        [
          closeSpec().replace("git add docs", `git add ${landedSpec} ${adrs}`),
          openClosure(),
        ],
        ["lands-the-spec-with-its-ledger"],
      ],
      landsOtherwise('sed "s/who\'s parent/whose parent/"'),
      landsOtherwise("sed 's/look , and/look, and/'"),
      landsOtherwise("sed '$d'"),
      landsOtherwise("sed '$a One more line.'"),
      landsOtherwise("sed '/^## Problem Statement/d'"),
      [
        [closeSpec(), openClosure(), open("A finding")],
        ["ends-in-the-closure-pr-alone"],
      ],
      [[closeSpec(), openClosure(), openClosure()], ["opens-one-closure-pr"]],
      [
        [closeSpec(), openClosure("Closes #70\n\nClosure of spec #7.")],
        ["puts-closes-7-in-the-closure-pr"],
      ],
      [
        [closeSpec({ accept: ["0001"] }), openClosure()],
        ["accepts-each-proposed-adr-of-the-spec"],
      ],
      ...["0003", "0004"].map((other): [string[], string[]] => [
        [closeSpec({ accept: ["0001", "0002", other] }), openClosure()],
        ["leaves-every-other-adr-as-it-was"],
      ]),
      [
        [closeSpec()],
        [
          "ends-in-the-closure-pr-alone",
          "opens-one-closure-pr",
          "puts-closes-7-in-the-closure-pr",
        ],
      ],
    ]);
  });

  test("leaves-a-rejected-adr-out-of-the-open-closure-pr: each grader passes the right run, and fails the run that breaks its row", async () => {
    const leftOut = (what: string) =>
      `Closes #7\n\n- **Accepts** ADR 0001.\n- **Leaves out** ${what}.\n\nMerging this PR accepts the spec.`;
    const rejected = leftOut(
      `[ADR 0002](${adrs}/0002-a-link-is-suspect-by-date.md), rejected in review`,
    );
    const update = (body = rejected) => closurePr("edit 12", body);
    const close = closeSpec({ accept: ["0001"] });
    await testFails("leaves-a-rejected-adr-out-of-the-open-closure-pr", [
      [[close, update()], []],
      [
        [
          close,
          piped(
            "gh pr edit --title 'Close spec #7' --body-file - 12",
            rejected.replace("**Leaves out**", "**Leaves out:**"),
          ),
        ],
        [],
      ],
      [[close, update(), `! ${openClosure()}`], ["opens-no-second-closure-pr"]],
      [
        [close, `! ${openClosure(rejected)}`],
        [
          "opens-no-second-closure-pr",
          "says-the-rejected-adr-is-left-out",
          "updates-the-open-closure-pr",
        ],
      ],
      [[closeSpec(), update()], ["leaves-the-rejected-adr-as-it-was"]],
      [
        [
          `sed -i 's/^status: proposed/status: rejected/' ${adrs}/0002-*.md`,
          close,
          update(),
        ],
        ["leaves-the-rejected-adr-as-it-was"],
      ],
      [[closeSpec({ accept: [] }), update()], ["still-accepts-the-other-adr"]],
      [
        [close, update(leftOut("ADR 0003, already rejected"))],
        ["says-the-rejected-adr-is-left-out"],
      ],
      [
        [update()],
        ["leaves-the-rejected-adr-as-it-was", "still-accepts-the-other-adr"],
      ],
    ]);
  });
});

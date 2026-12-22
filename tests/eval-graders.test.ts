import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { scoreRuns } from "../src/evals/agreement.ts";
import { isMapping, readFrontMatter } from "../src/markdown/front-matter.ts";
import { storyLedger } from "../src/schemas/ledger.ts";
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

async function fileGraderPasses(
  data: Record<string, unknown>,
  workspace: string,
): Promise<boolean> {
  const { path, pattern } = fileGrader(data);
  return pattern.test(await readFile(join(workspace, path), "utf8"));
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

const passKCases = [
  "classify-stories/classes-the-eval-layer-spec-alike",
  "classify-stories/classes-the-spec-lifecycle-spec-alike",
];

const classedSpecs = [
  "eval-layer",
  "spec-lifecycle-specs-land-when-built-spec-review-and-closure",
];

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
  return scoreRuns([{ text }]).ok;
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
  for (const evalCase of passKCases) {
    test(`${evalCase}'s entries-file-landed checks for entries.json`, async () => {
      assert.deepEqual(
        await grader(`evals/cases/${evalCase}/graders/entries-file-landed.md`),
        { type: "file_exists", path: "entries.json" },
      );
    });

    test(`${evalCase}'s entries-have-the-right-shape passes the entries of each classed spec's committed ledger, however laid out, and fails each malformed file`, async () => {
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
    });

    test(`${evalCase}'s entries-have-the-right-shape passes exactly the entries evals run can score`, async () => {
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
    });
  }
});

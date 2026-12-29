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

async function closureRepo(
  changes: Record<string, string>,
  mainLater: Record<string, string> = { "src/later.ts": "later\n" },
  landedOnMain: Record<string, string> = landedFixtures(),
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
    ...landedOnMain,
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
    repoRoot: cwd,
    childEnv: cleanEnv(),
  });
  const findings: Finding[] =
    result.stdout === "" ? [] : JSON.parse(result.stdout).findings;
  return { ...result, findings };
}

const oldRow = {
  story: 10,
  class: "test",
  clause: 2,
  tests: [{ file: "tests/old.test.ts", name: "does the old thing" }],
  deletion: "the old thing undone",
  mutation: [{ file: "src/old.ts", text: "old", replacement: "" }],
  evalCase: null,
};

const keptRow = { ...oldRow, story: 11 };

const oldLedger = {
  issue: "https://github.com/o/r/issues/7",
  rows: [oldRow, keptRow],
};

const inFlightLedger = {
  issue: "https://github.com/o/r/issues/1",
  rows: [{ ...oldRow, story: 1 }],
};

const successor = { issue: "https://github.com/o/r/issues/1", story: 1 };

const supersededRow = {
  ...oldRow,
  tests: [],
  mutation: null,
  evalCase: null,
  supersededBy: successor,
};

function landedFixtures(): Record<string, string> {
  return {
    "docs/specs/old.md": "old spec\n",
    "docs/specs/old.ledger.json": ledgerText(oldLedger),
    "docs/specs/thing.ledger.json": ledgerText(inFlightLedger),
  };
}

function ledgerText(ledger: unknown): string {
  return `${JSON.stringify(ledger, null, 2)}\n`;
}

function oldLedgerWith(...rows: unknown[]): Record<string, string> {
  return {
    "docs/specs/old.ledger.json": ledgerText({ ...oldLedger, rows }),
  };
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

  test("reports a closure branch that lands no spec in docs/specs/", async () => {
    const { "docs/specs/thing.md": _, ...landsNoSpec } = landing;
    const changes: [string, Record<string, string>][] = [
      ["nothing changed", {}],
      ["only its ledger and an ADR", landsNoSpec],
      [
        "a new ledger beside no spec",
        { "docs/specs/other.ledger.json": ledgerText(oldLedger) },
      ],
      [
        "a doc in a folder under docs/specs/",
        { ...landsNoSpec, "docs/specs/notes/thing.md": "spec\n" },
      ],
    ];
    for (const [change, files] of changes) {
      const cwd = await closureRepo(files);
      const result = await closure(cwd, "--base", "main");
      assert.equal(result.exitCode, 1, change);
      assert.deepEqual(
        result.findings.filter((f) => f.rule === "closure-no-spec"),
        [
          {
            rule: "closure-no-spec",
            file: "docs/specs/",
            message:
              "A closure lands its spec as a new file, docs/specs/<slug>.md; this branch adds none since its merge base with main.",
          },
        ],
        change,
      );
    }
  });

  test("reports a changed requirement, a research-wiki file and a source file", async () => {
    const cwd = await closureRepo({
      ...landing,
      "docs/architecture/AGENTS.md": "rules\n",
      "docs/requirements/thing.ledger.json": ledgerText(oldLedger),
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
        ["closure-path", "docs/requirements/thing.ledger.json"],
        ["closure-path", "docs/requirements/thing.md"],
        ["closure-path", "docs/research/wiki/page.md"],
        ["closure-path", "src/thing.ts"],
      ],
    );
    assert.equal(
      result.findings[4]?.message,
      "A closure may change only docs/specs/ and docs/architecture/decisions/; this branch changes src/thing.ts since its merge base with main.",
    );
  });

  test("diffs against the merge base, so changes main made since are not the branch's", async () => {
    const cwd = await closureRepo(landing, { "src/thing.ts": "on main\n" });
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(result.findings, []);
  });

  test("reports a file moved into an allowed folder from outside", async () => {
    const cwd = await closureRepo(landing);
    git(cwd, "mv", "src/thing.ts", "docs/specs/thing.ts");
    git(cwd, "commit", "--quiet", "-m", "move");
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(
      result.findings.map((f) => f.file),
      ["src/thing.ts"],
    );
  });

  test("a folder whose name only starts like an allowed one is not allowed", async () => {
    const cwd = await closureRepo({
      ...landing,
      "docs/specs-old/x.md": "x\n",
    });
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(
      result.findings.map((f) => f.file),
      ["docs/specs-old/x.md"],
    );
  });

  test("passes a closure branch that marks another ledger's row superseded, dropping its tests, mutation and eval case", async () => {
    const cwd = await closureRepo({
      ...landing,
      ...oldLedgerWith(supersededRow, keptRow),
    });
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("passes a closure branch that marks an eval-only row superseded, leaving the case it named as it is", async () => {
    const evalRow = {
      ...oldRow,
      class: "eval-only",
      clause: 4,
      tests: [],
      mutation: null,
      evalCase: ["evals/cases/thing/does-it"],
    };
    const cwd = await closureRepo(
      {
        ...landing,
        ...oldLedgerWith({
          ...evalRow,
          evalCase: null,
          supersededBy: successor,
        }),
      },
      undefined,
      {
        ...landedFixtures(),
        ...oldLedgerWith(evalRow),
        "evals/cases/thing/does-it/case.yaml":
          "tags: [spec:old, story:10, spec:thing, story:1]\n",
      },
    );
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("passes a closure branch that marks a waived row superseded only when it drops the waiver", async () => {
    const waivedRow = {
      ...oldRow,
      class: "eval-only",
      clause: 4,
      tests: [],
      mutation: null,
      evalCase: null,
    };
    const waiver = {
      reason: "A run has no tools for it",
      issue: "https://github.com/o/r/issues/7",
    };
    const outcomes = [
      { after: { ...waivedRow, supersededBy: successor }, exitCode: 0 },
      { after: waivedRow, exitCode: 1 },
    ];
    for (const { after, exitCode } of outcomes) {
      const cwd = await closureRepo(
        { ...landing, ...oldLedgerWith(after) },
        undefined,
        { ...landedFixtures(), ...oldLedgerWith({ ...waivedRow, waiver }) },
      );
      const result = await closure(cwd, "--base", "main");
      assert.equal(result.exitCode, exitCode, result.stdout);
    }
  });

  test("passes a closure branch that rewrites its own ledger, already on main beside no landed spec", async () => {
    const cwd = await closureRepo({
      ...landing,
      "docs/specs/thing.ledger.json": ledgerText({
        ...inFlightLedger,
        rows: [{ ...oldRow, story: 1, deletion: "rewritten" }],
      }),
    });
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(result.findings, []);
  });

  test("passes a closure branch that accepts an ADR already on main", async () => {
    const cwd = await closureRepo(
      { ...landing, "docs/architecture/decisions/0008-old.md": "accepted\n" },
      undefined,
      {
        ...landedFixtures(),
        "docs/architecture/decisions/0008-old.md": "proposed\n",
      },
    );
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(result.findings, []);
  });

  test("reports each changed landed spec, and a deleted one", async () => {
    const cwd = await closureRepo({
      ...landing,
      "docs/specs/old.md": "old spec, changed\n",
    });
    const changed = await closure(cwd, "--base", "main");
    assert.equal(changed.exitCode, 1);
    assert.deepEqual(
      changed.findings.map((f) => [f.rule, f.file]),
      [["closure-landed-spec", "docs/specs/old.md"]],
    );
    assert.equal(
      changed.findings[0]?.message,
      "A closure may not change a landed spec, or any other file already in docs/specs/ but a ledger; this branch changes docs/specs/old.md since its merge base with main.",
    );

    git(cwd, "rm", "--quiet", "docs/specs/old.md", "docs/specs/AGENTS.md");
    git(cwd, "commit", "--quiet", "-m", "drop the old spec and the rules");
    const deleted = await closure(cwd, "--base", "main");
    assert.deepEqual(
      deleted.findings.map((f) => [f.rule, f.file]),
      [
        ["closure-landed-spec", "docs/specs/AGENTS.md"],
        ["closure-landed-spec", "docs/specs/old.md"],
      ],
    );
  });

  test("reports a row of another ledger that changes otherwise than by being marked superseded", async () => {
    const changes: [string, unknown][] = [
      ["a changed deletion", { ...oldRow, deletion: "something else" }],
      [
        "superseded, with a changed deletion",
        { ...supersededRow, deletion: "something else" },
      ],
      [
        "tests dropped, not superseded",
        { ...supersededRow, supersededBy: undefined },
      ],
      ["a changed class", { ...supersededRow, class: "done", clause: 0 }],
    ];
    for (const [change, row] of changes) {
      const cwd = await closureRepo({
        ...landing,
        ...oldLedgerWith(row, keptRow),
      });
      const result = await closure(cwd, "--base", "main");
      assert.equal(result.exitCode, 1, change);
      assert.deepEqual(
        result.findings.map((f) => [f.rule, f.file, f.property]),
        [["closure-ledger-row", "docs/specs/old.ledger.json", "rows.0"]],
        change,
      );
      assert.equal(
        result.findings[0]?.message,
        "A closure may change another spec's ledger only by marking a row superseded, giving it supersededBy with no tests or waiver and null mutation and evalCase; this branch changes story 10's row otherwise since its merge base with main.",
        change,
      );
    }
  });

  test("reports a row already superseded on main that names another successor", async () => {
    const cwd = await closureRepo(
      {
        ...landing,
        ...oldLedgerWith(
          { ...supersededRow, supersededBy: { ...successor, story: 2 } },
          keptRow,
        ),
      },
      undefined,
      { ...landedFixtures(), ...oldLedgerWith(supersededRow, keptRow) },
    );
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.property]),
      [["closure-ledger-row", "rows.0"]],
    );
  });

  test("reports another ledger whose rows are added, removed or whose issue changes, or that is deleted, added or not JSON", async () => {
    const changes: [string, Record<string, string>, string][] = [
      [
        "a row added",
        oldLedgerWith(oldRow, keptRow, { ...oldRow, story: 12 }),
        "adds or removes rows",
      ],
      ["a row removed", oldLedgerWith(keptRow), "adds or removes rows"],
      [
        "the issue changed",
        {
          "docs/specs/old.ledger.json": ledgerText({
            ...oldLedger,
            issue: successor.issue,
          }),
        },
        "changes the issue",
      ],
      ["not JSON", { "docs/specs/old.ledger.json": "{" }, "isn't a ledger"],
      [
        "superseded, keeping its tests",
        oldLedgerWith({ ...oldRow, supersededBy: successor }, keptRow),
        "isn't a ledger",
      ],
      [
        "added beside no spec this closure lands",
        { "docs/specs/other.ledger.json": ledgerText(oldLedger) },
        "a ledger beside no spec it lands",
      ],
    ];
    for (const [change, files, says] of changes) {
      const cwd = await closureRepo({ ...landing, ...files });
      const result = await closure(cwd, "--base", "main");
      assert.equal(result.exitCode, 1, change);
      assert.deepEqual(
        result.findings.map((f) => f.rule),
        ["closure-ledger"],
        change,
      );
      assert.ok(
        result.findings[0]?.message.includes(says),
        `${change}: ${result.findings[0]?.message}`,
      );
    }

    const cwd = await closureRepo(landing);
    git(cwd, "rm", "--quiet", "docs/specs/old.ledger.json");
    git(cwd, "commit", "--quiet", "-m", "drop the old ledger");
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [["closure-ledger", "docs/specs/old.ledger.json"]],
    );
    assert.match(result.findings[0]?.message ?? "", /deletes/);
  });

  test("reports a change to a ledger that isn't one on main", async () => {
    const cwd = await closureRepo(
      { ...landing, ...oldLedgerWith(oldRow) },
      undefined,
      {
        ...landedFixtures(),
        "docs/specs/old.ledger.json": "{}\n",
      },
    );
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [["closure-ledger", "docs/specs/old.ledger.json"]],
    );
  });

  test("a changed landed spec doesn't make its ledger the branch's own", async () => {
    const cwd = await closureRepo({
      ...landing,
      "docs/specs/old.md": "old spec, changed\n",
      ...oldLedgerWith({ ...oldRow, deletion: "rewritten" }, keptRow),
    });
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [
        ["closure-ledger-row", "docs/specs/old.ledger.json"],
        ["closure-landed-spec", "docs/specs/old.md"],
      ],
    );
  });

  test("a ledger whose own spec was already landed on main is another ledger", async () => {
    const cwd = await closureRepo({
      "docs/specs/new.md": "new spec\n",
      "docs/specs/old.ledger.json": "{}\n",
    });
    const result = await closure(cwd, "--base", "main");
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [["closure-ledger", "docs/specs/old.ledger.json"]],
    );
  });

  test("exits 2 with usage when --base is missing", async () => {
    const cwd = await closureRepo(landing);
    const result = await closure(cwd);
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /--base/);
    assert.match(
      result.stderr,
      /outside docs\/specs\/ and docs\/architecture\/decisions\//,
    );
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
      repoRoot: cwd,
      childEnv: { PATH: await makeTempFolder("no-git") },
    });
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /ENOENT/);
  });
});

describe("a closure that supersedes a landed story", () => {
  const oldIssue = "https://github.com/o/r/issues/7";
  const newIssue = "https://github.com/o/r/issues/8";

  function spec(title: string, issue: string, stories: string[]) {
    return [
      "---",
      "type: spec",
      "status: built",
      "date: 2026-12-05",
      `issue: "${issue}"`,
      "tags: [spec]",
      "---",
      "",
      `# ${title}`,
      "",
      "## User Stories",
      "",
      ...stories.map(
        (story, i) => `${i + 1}. As the operator, I want ${story}.`,
      ),
      "",
    ].join("\n");
  }

  const pinnedRow = (story: number) => ({
    story,
    class: "test",
    clause: 2,
    tests: [{ file: "tests/old.test.ts", name: "does the old thing" }],
    deletion: "the old thing undone",
    mutation: [{ file: "src/old.ts", text: "old", replacement: "" }],
    evalCase: null,
  });

  const doneRow = {
    story: 1,
    class: "done",
    clause: 0,
    tests: [],
    deletion: "PR #1",
    mutation: null,
    evalCase: null,
  };

  test("lands its spec and ledger and marks the superseded row in one change, passing specs check and closure", async () => {
    const cwd = await closureRepo(
      {
        "docs/specs/new-spec.md": `${spec("New spec", newIssue, ["the new thing"])}\n## Supersedes\n\n- [Old spec](${oldIssue}) story 2: by story 1\n`,
        "docs/specs/new-spec.ledger.json": ledgerText({
          issue: newIssue,
          rows: [doneRow],
        }),
        "docs/specs/old-spec.ledger.json": ledgerText({
          issue: oldIssue,
          rows: [
            pinnedRow(1),
            {
              ...pinnedRow(2),
              tests: [],
              mutation: null,
              supersededBy: { issue: newIssue, story: 1 },
            },
          ],
        }),
      },
      undefined,
      {
        "docs/specs/old-spec.md": spec("Old spec", oldIssue, [
          "the old thing",
          "the other thing",
        ]),
        "docs/specs/old-spec.ledger.json": ledgerText({
          issue: oldIssue,
          rows: [pinnedRow(1), pinnedRow(2)],
        }),
        "src/old.ts": "old\n",
        "tests/old.test.ts": 'test("does the old thing", () => {});\n',
      },
    );

    const checked = await runSpecs({ args: ["check"], repoRoot: cwd });
    assert.equal(
      checked.stdout,
      `${JSON.stringify({ findings: [] }, null, 2)}\n`,
    );
    assert.equal(checked.exitCode, 0);
    const closed = await closure(cwd, "--base", "main");
    assert.deepEqual(closed.findings, []);
    assert.equal(closed.exitCode, 0);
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

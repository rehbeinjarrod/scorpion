import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import type { Finding } from "../src/history/check.ts";
import { runHistory } from "../src/history/cli.ts";
import { adrStates } from "../src/history/moves.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/** Files by path from the repo root; null is a file that isn't there. */
type Files = Record<string, string | null>;

async function commit(cwd: string, files: Files, message: string) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(cwd, path);
    if (content === null) {
      await rm(target, { force: true });
      continue;
    }
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  git(cwd, "add", "--all");
  git(cwd, "commit", "--quiet", "--allow-empty", "-m", message);
}

/**
 * A temporary git repo whose `main` holds `before`, checked out on a branch
 * that commits `after` on top.
 */
async function branchRepo(before: Files, after: Files): Promise<string> {
  const cwd = await makeTempFolder("history");
  git(cwd, "init", "--quiet", "--initial-branch=main");
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "user.email", "test@example.com");
  git(cwd, "config", "commit.gpgsign", "false");
  await commit(cwd, before, "base");
  git(cwd, "switch", "--quiet", "-c", "work");
  await commit(cwd, after, "work");
  return cwd;
}

async function history(cwd: string, ...args: string[]) {
  const result = await runHistory({ args, cwd, env: cleanEnv() });
  const findings: Finding[] =
    result.stdout === "" ? [] : JSON.parse(result.stdout).findings;
  return { ...result, findings };
}

/** Each finding's rule and file, when a branch takes `before` to `after`. */
async function findingsFor(before: Files, after: Files) {
  const cwd = await branchRepo(before, after);
  const { exitCode, findings } = await history(cwd, "check", "--base", "main");
  assert.equal(exitCode, findings.length > 0 ? 1 : 0);
  return findings.map(({ rule, file }) => [rule, file]);
}

const adrPath = "docs/architecture/decisions/0009-thing.md";
const adrFinding = [["adr-history", adrPath]];

const issueUrl = "https://github.com/rehbeinjarrod/scorpion/issues/1";
const landedPath = "../../specs/thing.md";
const body = "# Thing\n\nWe chose [a thing](../../guides/thing.md).\n";

function adrText(status: string, { spec = landedPath, text = body } = {}) {
  return `---
type: adr
status: ${status}
date: 2026-12-04
decision-makers: [Test]
spec: ${spec}
tags: [adr]
---

${text}`;
}

describe("history check: ADRs", () => {
  const statuses: Record<string, string> = {
    proposed: "proposed",
    accepted: "accepted",
    rejected: "rejected",
    superseded: "superseded by ADR-0010",
  };
  // Every other pair fails.
  const allowed: Record<string, string[]> = {
    new: ["proposed"],
    proposed: ["proposed", "accepted", "rejected", "deleted"],
    accepted: ["accepted", "superseded"],
    rejected: ["rejected"],
    superseded: ["superseded"],
  };

  test("only the moves in the spec's table pass, of every pair of statuses, new and deleted included", async () => {
    assert.deepEqual([...adrStates].sort(), Object.keys(statuses).sort());
    // One repo holds an ADR for each pair, so each is judged on its own.
    const before: Files = { "README.md": "repo\n" };
    const after: Files = {};
    const expected: string[] = [];
    for (const from of ["new", ...Object.keys(statuses)]) {
      for (const to of [...Object.keys(statuses), "deleted"]) {
        if (from === "new" && to === "deleted") continue;
        const path = `docs/architecture/decisions/${from}-${to}.md`;
        // The same status needs some change to be in the diff: a link's target.
        const text =
          from === to ? body.replace("guides/thing", "guides/moved") : body;
        before[path] = from === "new" ? null : adrText(statuses[from] ?? "");
        after[path] =
          to === "deleted" ? null : adrText(statuses[to] ?? "", { text });
        if (!allowed[from]?.includes(to)) expected.push(path);
      }
    }
    assert.deepEqual(
      await findingsFor(before, after),
      expected.sort().map((path) => ["adr-history", path]),
    );
  });

  const proposed = adrText("proposed", { spec: issueUrl });

  test("a proposed ADR may be edited, as it stays proposed or is rejected", async () => {
    for (const status of ["proposed", "rejected"]) {
      assert.deepEqual(
        await findingsFor(
          { [adrPath]: proposed },
          { [adrPath]: adrText(status, { text: "# Thing\n\nReworked.\n" }) },
        ),
        [],
        status,
      );
    }
  });

  test("accepting an ADR may change its status and spec lines", async () => {
    assert.deepEqual(
      await findingsFor(
        { [adrPath]: proposed },
        { [adrPath]: adrText("accepted") },
      ),
      [],
    );
  });

  test("accepting an ADR may change nothing but its status and spec lines", async () => {
    const accepted = adrText("accepted");
    for (const after of [
      accepted.replace("We chose", "We didn't choose"),
      accepted.replace("2026-12-04", "2026-12-05"),
      accepted.replace("guides/thing.md", "guides/moved.md"),
      accepted.replace("tags: [adr]", "tags: [adr]\nextra: line"),
      // A line like a front-matter one, but in the body.
      `${accepted}status: accepted\n`,
    ]) {
      assert.deepEqual(
        await findingsFor({ [adrPath]: proposed }, { [adrPath]: after }),
        adrFinding,
        after,
      );
    }
  });

  test("a status line in an ADR's body isn't its status line", async () => {
    const text = `${body}\nstatus: one\n`;
    assert.deepEqual(
      await findingsFor(
        { [adrPath]: adrText("proposed", { text }) },
        {
          [adrPath]: adrText("accepted", { text: text.replace("one", "two") }),
        },
      ),
      adrFinding,
    );
  });

  test("superseding an ADR may change nothing but its status line", async () => {
    const superseded = adrText("superseded by ADR-0010");
    for (const after of [
      superseded.replace("We chose", "We once chose"),
      superseded.replace(landedPath, "../../specs/other.md"),
      superseded.replace("guides/thing.md", "guides/moved.md"),
    ]) {
      assert.deepEqual(
        await findingsFor(
          { [adrPath]: adrText("accepted") },
          { [adrPath]: after },
        ),
        adrFinding,
        after,
      );
    }
  });

  test("a settled ADR can't be edited, but for a link's target", async () => {
    for (const status of ["accepted", "rejected", "superseded by ADR-0010"]) {
      const before = adrText(status);
      const changed = async (after: string) =>
        findingsFor({ [adrPath]: before }, { [adrPath]: after });
      assert.deepEqual(
        await changed(before.replace("guides/thing.md", "guides/moved.md")),
        [],
      );
      assert.deepEqual(
        await changed(before.replace("We chose", "We didn't choose")),
        adrFinding,
      );
      assert.deepEqual(
        await changed(before.replace("2026-12-04", "2026-12-05")),
        adrFinding,
      );
    }
  });

  test("a superseded ADR can't name another ADR instead", async () => {
    assert.deepEqual(
      await findingsFor(
        { [adrPath]: adrText("superseded by ADR-0010") },
        { [adrPath]: adrText("superseded by ADR-0011") },
      ),
      adrFinding,
    );
  });

  test("a settled ADR can't be renamed, but a proposed one can", async () => {
    const renamed = "docs/architecture/decisions/0010-thing.md";
    const rename = (text: string) =>
      findingsFor({ [adrPath]: text }, { [adrPath]: null, [renamed]: text });
    // Its deletion, then the addition of an ADR that isn't proposed.
    assert.deepEqual(await rename(adrText("accepted")), [
      ["adr-history", adrPath],
      ["adr-history", renamed],
    ]);
    assert.deepEqual(await rename(proposed), []);
  });

  test("an ADR whose status can't be read is a finding", async () => {
    for (const after of [
      body,
      adrText("done"),
      adrText("[accepted"),
      "---\n- a\n---\n",
    ]) {
      assert.deepEqual(
        await findingsFor({ [adrPath]: proposed }, { [adrPath]: after }),
        adrFinding,
        after,
      );
    }
  });
});

describe("history check: landed specs", () => {
  const specPath = "docs/specs/thing.md";
  const specFinding = [["landed-spec-history", specPath]];
  const spec = `---
type: spec
status: built
date: 2026-12-04
issue: "${issueUrl}"
tags: [spec]
---

# Thing

See [the guide](../guides/thing.md "Guide"), ![a picture](thing.png), [the
code][code] and <https://example.com/a>.

\`[code](span.md)\`

[code]: ../../src/thing.ts
`;

  const edit = (from: string, to: string) => {
    assert.ok(spec.includes(from), from);
    return findingsFor(
      { [specPath]: spec },
      { [specPath]: spec.replace(from, to) },
    );
  };

  test("a new landed spec may be added", async () => {
    assert.deepEqual(
      await findingsFor({ "README.md": "repo\n" }, { [specPath]: spec }),
      [],
    );
  });

  test("editing a landed spec is a finding", async () => {
    for (const [from, to] of [
      ["See", "Read"],
      ["date: 2026-12-04", "date: 2026-12-05"],
      ["issues/1", "issues/2"],
      ["# Thing\n", "# Thing\n\nMore.\n"],
    ] as const) {
      assert.deepEqual(await edit(from, to), specFinding, from);
    }
  });

  test("deleting or renaming a landed spec is a finding", async () => {
    assert.deepEqual(
      await findingsFor({ [specPath]: spec }, { [specPath]: null }),
      specFinding,
    );
    assert.deepEqual(
      await findingsFor(
        { [specPath]: spec },
        { [specPath]: null, "docs/specs/other.md": spec },
      ),
      specFinding,
    );
  });

  test("changing a link's target in a landed spec passes", async () => {
    for (const [from, to] of [
      ["../guides/thing.md", "../guides/how-to/moved.md#top"],
      ["thing.png", "assets/thing.png"],
      ["../../src/thing.ts", "../../src/moved.ts"],
    ] as const) {
      assert.deepEqual(await edit(from, to), [], from);
    }
  });

  test("changing a link's text, title or label, adding or removing a link, or changing a link shown as text is a finding", async () => {
    for (const [from, to] of [
      ["the guide", "a guide"],
      ['"Guide"', '"Manual"'],
      ["a picture", "a photo"],
      ["[code]: ", "[source]: "],
      ['[the guide](../guides/thing.md "Guide")', "the guide"],
      ["See", "[See](see.md)"],
      ["https://example.com/a", "https://example.com/b"],
      ["span.md", "moved.md"],
    ] as const) {
      assert.deepEqual(await edit(from, to), specFinding, from);
    }
  });

  test("changing a bare URL is a finding when no link follows it", async () => {
    const text = (url: string) => `# Thing\n\nSee <${url}>.\n`;
    assert.deepEqual(
      await findingsFor(
        { [specPath]: text("https://example.com/a") },
        { [specPath]: text("https://example.com/b") },
      ),
      specFinding,
    );
  });

  test("the rules file and the ledgers may change", async () => {
    const paths = [
      "docs/specs/AGENTS.md",
      "docs/specs/thing.ledger.json",
      "docs/architecture/decisions/AGENTS.md",
    ];
    const all = (text: string) =>
      Object.fromEntries(paths.map((path) => [path, text]));
    assert.deepEqual(await findingsFor(all("{}\n"), all("[]\n")), []);
  });
});

describe("history check: the plugin's version", () => {
  const manifestPath = "plugin/.claude-plugin/plugin.json";
  const skillPath = "plugin/skills/thing/SKILL.md";
  const versionFinding = [["plugin-version", manifestPath]];
  const manifest = (version: string) =>
    `${JSON.stringify({ name: "scorpion", version })}\n`;
  const before = {
    [manifestPath]: manifest("0.9.2"),
    [skillPath]: "skill\n",
    "plugin/evals/thing/case.yaml": "case\n",
  };

  test("changing, adding or deleting shipped content without raising the version is a finding", async () => {
    for (const after of [
      { [skillPath]: "changed\n" },
      { "plugin/dist/new.mjs": "new\n" },
      { [skillPath]: null },
      { [manifestPath]: `${manifest("0.9.2")}\n` },
      // Evals are left out only in plugin/evals/ itself.
      { "plugin/evals-old/case.yaml": "case\n" },
    ]) {
      assert.deepEqual(
        await findingsFor(before, after),
        versionFinding,
        JSON.stringify(after),
      );
    }
  });

  test("raising the version, compared as numbers, passes", async () => {
    for (const version of ["0.9.3", "0.9.10", "0.10.0", "1.0.0"]) {
      assert.deepEqual(
        await findingsFor(before, {
          [skillPath]: "changed\n",
          [manifestPath]: manifest(version),
        }),
        [],
        version,
      );
    }
  });

  test("lowering the version, or leaving one that can't be read, is a finding", async () => {
    for (const text of [
      manifest("0.9.1"),
      manifest("0.8.9"),
      manifest("next"),
      "{}\n",
      "not JSON\n",
      null,
    ]) {
      assert.deepEqual(
        await findingsFor(before, { [manifestPath]: text }),
        versionFinding,
        String(text),
      );
    }
  });

  test("a change only in plugin/evals/ or outside the plugin needs no new version", async () => {
    assert.deepEqual(
      await findingsFor(before, {
        "plugin/evals/thing/case.yaml": "changed\n",
        "src/thing.ts": "new\n",
      }),
      [],
    );
  });

  test("a new plugin needs only a version", async () => {
    assert.deepEqual(await findingsFor({ "README.md": "repo\n" }, before), []);
  });
});

describe("history check: the command", () => {
  test("compares with the merge base, so changes main made since aren't the branch's", async () => {
    const cwd = await branchRepo(
      { [adrPath]: adrText("proposed") },
      { "src/thing.ts": "new\n" },
    );
    git(cwd, "switch", "--quiet", "main");
    await commit(cwd, { [adrPath]: adrText("accepted") }, "main moves on");
    git(cwd, "switch", "--quiet", "work");
    const result = await history(cwd, "check", "--base", "main");
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("says in a finding what the branch may not do", async () => {
    const specPath = "docs/specs/thing.md";
    const spec = (text: string) => `---\ntype: spec\n---\n\n${text}`;
    const cases: [Files, Files, string][] = [
      [
        { [adrPath]: adrText("accepted") },
        { [adrPath]: adrText("rejected") },
        "An ADR can't go from accepted to rejected",
      ],
      [
        { [adrPath]: adrText("accepted") },
        { [adrPath]: adrText("accepted", { text: "# Other\n" }) },
        "An ADR that is accepted may change only its links' targets",
      ],
      [
        { [adrPath]: adrText("proposed", { spec: issueUrl }) },
        { [adrPath]: adrText("accepted", { text: "# Other\n" }) },
        "An ADR going from proposed to accepted may change only its `status` and `spec` front-matter lines",
      ],
      [
        { [adrPath]: adrText("accepted") },
        { [adrPath]: adrText("superseded by ADR-0010", { text: "# Other\n" }) },
        "An ADR going from accepted to superseded may change only its `status` front-matter line",
      ],
      [
        { [adrPath]: adrText("unknown") },
        { [adrPath]: adrText("accepted") },
        "An ADR needs a valid status, and this one has none at the merge base",
      ],
      [
        { [adrPath]: adrText("accepted") },
        { [adrPath]: adrText("unknown") },
        "An ADR needs a valid status, and this one has none on this branch",
      ],
      [
        { [specPath]: spec("# Thing\n") },
        { [specPath]: spec("# Other\n") },
        "A landed spec that is landed may change only its links' targets",
      ],
    ];
    for (const [before, after, message] of cases) {
      const cwd = await branchRepo(before, after);
      const { findings } = await history(cwd, "check", "--base", "main");
      assert.deepEqual(
        findings.map((finding) => finding.message),
        [message],
      );
    }
  });

  test("exits 2 with usage on an unknown command or option, or without --base", async () => {
    const cwd = await makeTempFolder("history");
    for (const args of [[], ["nope"], ["check"], ["check", "--nope"]]) {
      const result = await history(cwd, ...args);
      assert.equal(result.exitCode, 2);
      assert.match(result.stderr, /Usage: history check --base <ref>/);
    }
  });

  test("exits 2 naming the ref when git can't find a merge base", async () => {
    const cwd = await branchRepo({ "README.md": "repo\n" }, {});
    const result = await history(cwd, "check", "--base", "origin/nope");
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /origin\/nope/);
  });
});

describe("CI history step", () => {
  test("runs history check against origin/main on pull requests only, with full history", async () => {
    const workflow = parse(
      await readFile(join(repoRoot, ".github", "workflows", "ci.yml"), "utf8"),
    );
    const steps: {
      uses?: string;
      if?: string;
      run?: string;
      with?: Record<string, unknown>;
    }[] = workflow.jobs.check.steps;
    assert.ok("pull_request" in workflow.on);
    const checkout = steps.find((s) => s.uses?.startsWith("actions/checkout"));
    assert.equal(checkout?.with?.["fetch-depth"], 0);
    const step = steps.find((s) => s.run?.includes("history"));
    assert.deepEqual(step, {
      if: "github.event_name == 'pull_request'",
      run: "npm run history -- check --base origin/main",
    });
  });
});

import assert from "node:assert/strict";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, posix } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import type { Finding } from "../src/history/check.ts";
import { runHistory } from "../src/history/cli.ts";
import { adrStates } from "../src/history/moves.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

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
  const result = await runHistory({
    args,
    repoRoot: cwd,
    childEnv: cleanEnv(),
  });
  const findings: Finding[] =
    result.stdout === "" ? [] : JSON.parse(result.stdout).findings;
  return { ...result, findings };
}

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
  const allowed: Record<string, string[]> = {
    new: ["proposed"],
    proposed: ["proposed", "accepted", "rejected", "deleted"],
    accepted: ["accepted", "superseded"],
    rejected: ["rejected"],
    superseded: ["superseded"],
  };

  test("only the moves in the spec's table pass, of every pair of statuses, new and deleted included", async () => {
    assert.deepEqual([...adrStates].sort(), Object.keys(statuses).sort());
    const before: Files = { "README.md": "repo\n" };
    const after: Files = {};
    const expected: string[] = [];
    for (const from of ["new", ...Object.keys(statuses)]) {
      for (const to of [...Object.keys(statuses), "deleted"]) {
        if (from === "new" && to === "deleted") continue;
        const path = `docs/architecture/decisions/${from}-${to}.md`;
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
        await changed(before.replace(landedPath, "../../specs/moved.md")),
        [],
      );
      const named = adrText(status, {
        text: `${body}See notes.md for more.\n`,
      });
      assert.deepEqual(
        await findingsFor(
          { [adrPath]: named },
          { [adrPath]: named.replace("notes.md", "other.md") },
        ),
        adrFinding,
      );
      const undefinedText = adrText(status, {
        text: `${body}It was undefined.\n`,
      });
      assert.deepEqual(
        await findingsFor(
          { [adrPath]: undefinedText },
          { [adrPath]: undefinedText.replace(" undefined", "") },
        ),
        adrFinding,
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

const recordStatuses = ["draft", "approved", "superseded", "retired"];

const allowedRecordMoves: Record<string, string[]> = {
  new: ["draft"],
  draft: ["draft", "approved", "retired", "deleted"],
  approved: ["approved", "superseded", "retired"],
  superseded: ["superseded"],
  retired: ["retired"],
};

const recordBody = `# Thing

## Need

The product [does a thing](../guides/thing.md).

## Rationale

Because it must.
`;

const records = {
  requirement: {
    rule: "requirement-history",
    path: "docs/requirements/0001-thing.md",
    front: `type: requirement
id: REQ-0001
level: solution
category: non-functional
quality: reliability
priority: must
originator: Test
status: STATUS
date: 2026-12-04
derives-from:
  - ../architecture/decisions/0002-thing.md
depends-on:
  - 0002-other.md
rules: [business-rules/0001-rule.md]
tags: [requirement]`,
  },
  "business rule": {
    rule: "business-rule-history",
    path: "docs/requirements/business-rules/0001-rule.md",
    front: `type: business-rule
id: BR-0001
originator: Test
status: STATUS
source: "${issueUrl}"
date: 2026-12-04
tags: [business-rule]`,
  },
} as const;

type RecordKind = keyof typeof records;

function recordText(
  kind: RecordKind,
  status: string,
  { text = recordBody } = {},
) {
  const successor =
    status === "superseded" ? "\nsuperseded-by: 0003-successor.md" : "";
  const front = records[kind].front.replace("STATUS", `${status}${successor}`);
  return `---\n${front}\n---\n\n${text}`;
}

const movedLink = (text: string) =>
  text.replace("guides/thing.md", "guides/moved.md");

async function eachKind(
  check: (record: {
    rule: string;
    path: string;
    finding: string[][];
    text: (status: string, options?: { text?: string }) => string;
    changed: (before: string, after: string) => Promise<string[][]>;
  }) => Promise<void>,
) {
  for (const kind of Object.keys(records) as RecordKind[]) {
    const { rule, path } = records[kind];
    await check({
      rule,
      path,
      finding: [[rule, path]],
      text: (status, options) => recordText(kind, status, options),
      changed: (before, after) =>
        findingsFor({ [path]: before }, { [path]: after }),
    });
  }
}

describe("history check: requirements and business rules", () => {
  test("only the record moves in the spec's table pass, of every pair of statuses, new and deleted included", async () => {
    await eachKind(async ({ rule, path, text }) => {
      const before: Files = { "README.md": "repo\n" };
      const after: Files = {};
      const expected: string[] = [];
      const folder = posix.dirname(path);
      for (const from of ["new", ...recordStatuses]) {
        for (const to of [...recordStatuses, "deleted"]) {
          if (from === "new" && to === "deleted") continue;
          const file = `${folder}/${from}-${to}.md`;
          const body = from === to ? movedLink(recordBody) : recordBody;
          before[file] = from === "new" ? null : text(from);
          after[file] = to === "deleted" ? null : text(to, { text: body });
          if (!allowedRecordMoves[from]?.includes(to)) expected.push(file);
        }
      }
      assert.deepEqual(
        await findingsFor(before, after),
        expected.sort().map((file) => [rule, file]),
      );
    });
  });

  test("a draft record may be edited as it stays a draft, is retired or is deleted", async () => {
    await eachKind(async ({ path, text }) => {
      const reworked = text("draft", { text: "# Thing\n\nReworked.\n" })
        .replace("2026-12-04", "2026-12-05")
        .replace("Test", "Someone");
      for (const after of [
        reworked,
        reworked.replace("status: draft", "status: retired"),
        null,
      ]) {
        assert.deepEqual(
          await findingsFor({ [path]: text("draft") }, { [path]: after }),
          [],
          String(after),
        );
      }
    });
  });

  test("approving a draft record may change nothing but its status line", async () => {
    await eachKind(async ({ finding, text, changed }) => {
      const approved = text("approved");
      assert.deepEqual(await changed(text("draft"), approved), []);
      for (const after of [
        approved.replace("Because it must.", "Because it should."),
        approved.replace("2026-12-04", "2026-12-05"),
        approved.replace("tags:", "extra: line\ntags:"),
        approved.replace("status: approved", "status: approved\n  extra: x"),
        approved.replace("status: approved", "status: approved\n- junk"),
        movedLink(approved),
      ]) {
        assert.deepEqual(await changed(text("draft"), after), finding, after);
      }
    });
  });

  test("superseding an approved record may change its status line and add superseded-by, and nothing else", async () => {
    await eachKind(async ({ finding, text, changed }) => {
      const superseded = text("superseded");
      assert.deepEqual(await changed(text("approved"), superseded), []);
      for (const after of [
        superseded.replace("Because it must.", "Because it did."),
        superseded.replace("Test", "Someone"),
        movedLink(superseded),
      ]) {
        assert.deepEqual(
          await changed(text("approved"), after),
          finding,
          after,
        );
      }
    });
  });

  test("retiring an approved record may change nothing but its status line", async () => {
    await eachKind(async ({ finding, text, changed }) => {
      const retired = text("retired");
      assert.deepEqual(await changed(text("approved"), retired), []);
      for (const after of [
        retired.replace("Because it must.", "Because it did."),
        retired.replace("status: retired", "status: retired\nextra: line"),
        movedLink(retired),
      ]) {
        assert.deepEqual(
          await changed(text("approved"), after),
          finding,
          after,
        );
      }
    });
  });

  test("a superseded or retired record can't be edited, but for a link's target", async () => {
    await eachKind(async ({ finding, text, changed }) => {
      for (const status of ["superseded", "retired"]) {
        const before = text(status);
        assert.deepEqual(await changed(before, movedLink(before)), [], status);
        const successorMoved = before.replace("0003-successor", "0003-moved");
        assert.deepEqual(await changed(before, successorMoved), [], status);
        const quoted = before.replace(
          "status: superseded",
          'status: superseded\nnote: "a.md#top"',
        );
        assert.deepEqual(
          await changed(quoted, quoted.replace("a.md#top", "b.md#end")),
          [],
          status,
        );
        for (const after of [
          before.replace("Because it must.", "Because it did."),
          before.replace("2026-12-04", "2026-12-05"),
          before.replace("tags:", "extra: line\ntags:"),
        ]) {
          assert.deepEqual(await changed(before, after), finding, after);
        }
      }
    });
  });

  test("a settled record can't be renamed, but a draft can", async () => {
    await eachKind(async ({ rule, path, text }) => {
      const renamed = path.replace("0001-", "0002-");
      const rename = (before: string) =>
        findingsFor({ [path]: before }, { [path]: null, [renamed]: before });
      assert.deepEqual(await rename(text("approved")), [
        [rule, path],
        [rule, renamed],
      ]);
      assert.deepEqual(await rename(text("draft")), []);
    });
  });

  test("a record whose status can't be read is a finding", async () => {
    await eachKind(async ({ finding, text, changed }) => {
      for (const after of [
        recordBody,
        text("accepted"),
        text("[approved"),
        "---\n- a\n---\n",
      ]) {
        assert.deepEqual(await changed(text("draft"), after), finding, after);
      }
    });
  });
});

describe("history check: approved records", () => {
  const { rule, path } = records.requirement;
  const approved = recordText("requirement", "approved");
  const changed = (after: string) =>
    findingsFor({ [path]: approved }, { [path]: after });

  test("an approved requirement may change its priority, category, quality and depends-on, and its links' targets", async () => {
    for (const after of [
      approved.replace("priority: must", "priority: should"),
      approved.replace("quality: reliability", "quality: safety"),
      approved
        .replace("category: non-functional", "category: functional")
        .replace("quality: reliability\n", ""),
      approved.replace("  - 0002-other.md", "  - 0002-other.md\n  - 0004-x.md"),
      approved.replace("depends-on:\n  - 0002-other.md\n", ""),
      approved.replace(
        "depends-on:\n  - 0002-other.md",
        "depends-on: [0004-x.md]",
      ),
      movedLink(approved.replace("priority: must", "priority: could")),
      approved.replace("decisions/0002-thing.md", "decisions/0003-thing.md"),
      approved.replace("business-rules/0001", "business-rules/0002"),
    ]) {
      assert.deepEqual(await changed(after), [], after);
    }
  });

  test("an approved requirement may change nothing else", async () => {
    for (const after of [
      approved.replace("Because it must.", "Because it should."),
      approved.replace("Need", "Needs"),
      approved.replace("originator: Test", "originator: Someone"),
      approved.replace("level: solution", "level: transition"),
      approved.replace("  - ../architecture/decisions/0002-thing.md\n", ""),
      approved.replace(
        "0001-rule.md]",
        "0001-rule.md, business-rules/0002.md]",
      ),
      approved.replace("tags: [requirement]", "tags: [requirement, more]"),
      approved.replace("priority: must", "priority: should\nextra: line"),
      `${approved}\npriority: could\n`,
    ]) {
      assert.deepEqual(await changed(after), [[rule, path]], after);
    }
  });

  test("an approved business rule may change only its links' targets", async () => {
    const { rule, path } = records["business rule"];
    const rule0 = recordText("business rule", "approved");
    const changedRule = (after: string) =>
      findingsFor({ [path]: rule0 }, { [path]: after });
    assert.deepEqual(await changedRule(movedLink(rule0)), []);
    const fromAdr = rule0.replace(
      `"${issueUrl}"`,
      "../../architecture/decisions/0002-thing.md",
    );
    assert.deepEqual(
      await findingsFor(
        { [path]: fromAdr },
        { [path]: fromAdr.replace("0002-thing", "0003-thing") },
      ),
      [],
    );
    for (const after of [
      rule0.replace("Because it must.", "Because it should."),
      rule0.replace("originator: Test", "originator: Someone"),
      rule0.replace("issues/1", "issues/2"),
      rule0.replace("tags:", "priority: must\ntags:"),
    ]) {
      assert.deepEqual(await changedRule(after), [[rule, path]], after);
    }
  });

  test("the rules files in docs/requirements/ may change", async () => {
    const paths = [
      "docs/requirements/AGENTS.md",
      "docs/requirements/business-rules/AGENTS.md",
    ];
    const all = (text: string) =>
      Object.fromEntries(paths.map((file) => [file, text]));
    assert.deepEqual(await findingsFor(all("a\n"), all("b\n")), []);
  });
});

describe("history check: a landed spec's requirements", () => {
  const specPath = "docs/specs/thing.md";
  const specFinding = [["landed-spec-history", specPath]];
  const spec = (front: string, prose: string) => `---
type: spec
status: built
date: 2026-12-04
issue: "${issueUrl}"
${front}tags: [spec]
---

# Thing

${prose}

See [the guide](../guides/thing.md).
`;
  const sentence = "It names no requirements.";
  const written = `Written from [an issue](${issueUrl}).`;
  const unlinked = spec("", `${written} ${sentence}`);
  const linked = (...paths: string[]) =>
    `requirements:\n${paths.map((p) => `  - ../requirements/${p}\n`).join("")}`;
  const changed = (before: string, after: string) =>
    findingsFor({ [specPath]: before }, { [specPath]: after });

  test("a landed spec may gain requirements and delete the sentence saying it names none", async () => {
    for (const after of [
      spec(linked("0001-a.md"), `${written} ${sentence}`),
      spec(linked("0001-a.md", "0002-b.md"), written),
      spec("requirements: [../requirements/0001-a.md]\n", written),
      spec(linked("0001-a.md"), written).replace(
        "guides/thing.md",
        "guides/moved.md",
      ),
    ]) {
      assert.deepEqual(await changed(unlinked, after), [], after);
    }
  });

  test("a landed spec may delete the sentence when it is a paragraph of its own", async () => {
    assert.deepEqual(
      await changed(
        spec("", `${written}\n\n${sentence}`),
        spec(linked("0001-a.md"), written),
      ),
      [],
    );
  });

  test("a landed spec may delete the sentence at the start of a line, or in a file with CRLF line endings", async () => {
    const crlf = (text: string) => text.replaceAll("\n", "\r\n");
    for (const [before, after] of [
      [
        spec("", `${written}\n${sentence}\nMore.`),
        spec(linked("0001-a.md"), `${written}\nMore.`),
      ],
      [
        spec("", `${written}\n\n${sentence}\nMore.`),
        spec(linked("0001-a.md"), `${written}\n\nMore.`),
      ],
      [spec("", `${sentence} ${written}`), spec(linked("0001-a.md"), written)],
      [crlf(unlinked), crlf(spec(linked("0001-a.md"), written))],
      [
        crlf(spec("", `${written}\n\n${sentence}`)),
        crlf(spec(linked("0001-a.md"), written)),
      ],
    ] as const) {
      assert.deepEqual(await changed(before, after), [], after);
    }
  });

  test("a landed spec's requirements list may only grow", async () => {
    const before = spec(linked("0001-a.md", "0002-b.md"), written);
    assert.deepEqual(
      await changed(
        before,
        spec(linked("0001-a.md", "0003-c.md", "0002-b.md"), written),
      ),
      [],
    );
    for (const after of [
      spec(linked("0002-b.md", "0001-a.md", "0003-c.md"), written),
      spec(linked("0001-a.md"), written),
      spec(linked("0001-a.md", "0009-b.md"), written),
      spec("", written),
      spec("requirements: none\n", written),
    ]) {
      assert.deepEqual(await changed(before, after), specFinding, after);
    }
  });

  test("any other change to a landed spec gaining requirements is a finding", async () => {
    for (const after of [
      spec(linked("0001-a.md"), `${written} It names one requirement.`),
      spec(linked("0001-a.md"), `${written} ${sentence} ${sentence}`),
      spec(linked("0001-a.md"), "Written from nowhere."),
      spec(linked("0001-a.md"), `${written}\n\n`),
      spec(`${linked("0001-a.md")}extra: line\n`, written),
      spec(linked("0001-a.md"), written).replace("2026-12-04", "2026-12-05"),
    ]) {
      assert.deepEqual(await changed(unlinked, after), specFinding, after);
    }
    assert.deepEqual(
      await changed(spec("", written), spec("", `${written} ${sentence}`)),
      specFinding,
    );
  });
});

describe("history check: a landed spec's Supersedes section", () => {
  const specPath = "docs/specs/thing.md";
  const specFinding = [["landed-spec-history", specPath]];
  const oldIssue = "https://github.com/rehbeinjarrod/scorpion/issues/2";
  const oldLedgerPath = "docs/specs/old.ledger.json";
  const supersededRow = (story: number, by: Record<string, unknown>) => ({
    story,
    class: "test",
    clause: 1,
    tests: [],
    deletion: "Removing it",
    mutation: null,
    evalCase: null,
    supersededBy: { issue: issueUrl, ...by },
  });
  const oldLedger = (...rows: unknown[]) =>
    `${JSON.stringify({ issue: oldIssue, rows }, null, 2)}\n`;
  const baseLedger = oldLedger(
    supersededRow(1, { story: 3 }),
    supersededRow(2, { story: 4, part: "a" }),
  );
  const line = (claim: string, url = oldIssue) => `- [Old](${url}) ${claim}`;
  const spec = (...lines: string[]) => `---
type: spec
status: built
date: 2026-12-04
issue: "${issueUrl}"
tags: [spec]
---

# Thing

## User Stories

1. A story.

${lines.length > 0 ? `## Supersedes\n\n${lines.join("\n")}\n\n` : ""}## Implementation Decisions

Decided.
`;
  const changed = (before: string, after: string, ledgerAfter = baseLedger) =>
    findingsFor(
      { [specPath]: before, [oldLedgerPath]: baseLedger },
      { [specPath]: after, [oldLedgerPath]: ledgerAfter },
    );

  test("a landed spec may gain a Supersedes section, or lines in one, that match a supersededBy at the merge base", async () => {
    const first = line("story 1: by story 3");
    const second = line("story 2: by story 4, part a");
    for (const [before, after] of [
      [spec(), spec(first)],
      [spec(), spec(first, second)],
      [spec(first), spec(first, second)],
      [spec(second), spec(first, second)],
    ] as const) {
      assert.deepEqual(await changed(before, after), [], after);
    }
  });

  test("a section at the end of a landed spec may be added too", async () => {
    const before = spec().replace(
      "## Implementation Decisions\n\nDecided.\n",
      "",
    );
    const after = `${before}\n## Supersedes\n\n${line("story 1: by story 3")}\n`;
    assert.deepEqual(await changed(before, after), []);
  });

  test("a Supersedes line that matches no supersededBy at the merge base is a finding", async () => {
    for (const claim of [
      line("story 1: by story 4"),
      line("story 2: by story 4"),
      line("story 2, part a: by story 4, part a"),
      line("story 1: by story 3", issueUrl),
      line("story 3: by story 3"),
      "- story 1: by story 3",
    ]) {
      assert.deepEqual(await changed(spec(), spec(claim)), specFinding, claim);
    }
  });

  test("a supersededBy added on the branch doesn't let a landed spec claim it", async () => {
    const ledgerAfter = oldLedger(
      supersededRow(1, { story: 3 }),
      supersededRow(2, { story: 4, part: "a" }),
      supersededRow(3, { story: 1 }),
    );
    assert.deepEqual(
      await changed(spec(), spec(line("story 3: by story 1")), ledgerAfter),
      specFinding,
    );
  });

  test("a ledger at the merge base that can't be read is skipped, and any other may hold the match", async () => {
    const otherLedger = `${JSON.stringify({ issue: "https://github.com/rehbeinjarrod/scorpion/issues/3", rows: [] })}\n`;
    assert.deepEqual(
      await findingsFor(
        {
          [specPath]: spec(),
          "docs/specs/another.ledger.json": otherLedger,
          "docs/specs/broken.ledger.json": "{",
          [oldLedgerPath]: baseLedger,
        },
        { [specPath]: spec(line("story 1: by story 3")) },
      ),
      [],
    );
  });

  test("a landed spec with no issue in its front matter can't claim a Supersedes line", async () => {
    const bare = (text: string) => text.replace(/^---[\s\S]*?---\n/, "");
    assert.deepEqual(
      await changed(bare(spec()), bare(spec(line("story 1: by story 3")))),
      specFinding,
    );
  });

  test("a Supersedes section that holds more than lines may stay as it is while the spec gains requirements", async () => {
    const withNote = spec(line("story 1: by story 3")).replace(
      "## Supersedes\n\n",
      "## Supersedes\n\nA note.\n\n",
    );
    const gained = withNote.replace(
      "tags: [spec]",
      "requirements:\n  - ../requirements/0001-a.md\ntags: [spec]",
    );
    assert.deepEqual(await changed(withNote, gained), []);
    assert.deepEqual(
      await changed(withNote, gained.replace("A note.", "Another note.")),
      specFinding,
    );
  });

  test("a Supersedes section may only grow by whole lines, where it is", async () => {
    const first = line("story 1: by story 3");
    const second = line("story 2: by story 4, part a");
    for (const [before, after] of [
      [spec(first, second), spec(first)],
      [spec(first, second), spec(second, first)],
      [spec(first), spec()],
      [spec(first), spec(`${first} Moved.`)],
      [spec(), spec(first).replace(first, `${first}\n\nA paragraph.`)],
      [spec(), spec(first).replace(first, `1. ${first.slice(2)}`)],
      [spec(), spec(first).replace("1. A story.", "1. Another story.")],
      [
        spec(first),
        spec(first)
          .replace(`## Supersedes\n\n${first}\n\n`, "")
          .replace("Decided.\n", `Decided.\n\n## Supersedes\n\n${first}\n`),
      ],
    ] as const) {
      assert.deepEqual(await changed(before, after), specFinding, after);
    }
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
        "An ADR that is accepted may only change its links' targets",
      ],
      [
        { [adrPath]: adrText("proposed", { spec: issueUrl }) },
        { [adrPath]: adrText("accepted", { text: "# Other\n" }) },
        "An ADR going from proposed to accepted may only change its `status` and `spec` front-matter entries",
      ],
      [
        { [adrPath]: adrText("accepted") },
        { [adrPath]: adrText("superseded by ADR-0010", { text: "# Other\n" }) },
        "An ADR going from accepted to superseded may only change its `status` front-matter entry",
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
        'A landed spec that is landed may only add to its `requirements` list, add lines matching a `supersededBy` at the merge base to its `Supersedes` section, delete the sentence "It names no requirements." and change its links\' targets',
      ],
      [
        { [records.requirement.path]: recordText("requirement", "approved") },
        {
          [records.requirement.path]: recordText("requirement", "approved", {
            text: "# Other\n",
          }),
        },
        "A requirement that is approved may only change its `priority`, `category`, `quality` and `depends-on` front-matter entries and its links' targets",
      ],
      [
        { [records.requirement.path]: recordText("requirement", "approved") },
        { [records.requirement.path]: recordText("requirement", "draft") },
        "A requirement can't go from approved to draft",
      ],
      [
        {
          [records["business rule"].path]: recordText(
            "business rule",
            "approved",
          ),
        },
        {
          [records["business rule"].path]: recordText(
            "business rule",
            "superseded",
            { text: "# Other\n" },
          ),
        },
        "A business rule going from approved to superseded may only change its `status` and `superseded-by` front-matter entries",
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

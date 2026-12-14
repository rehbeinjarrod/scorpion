import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { runWiki } from "../src/wiki/cli.ts";
import type { AreaTouch } from "../src/wiki/review.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";
import { makeTestWiki, markdown } from "./helpers/test-wiki.ts";

const today = "2026-12-04";

function page(
  { status = "current", date = "2026-11-01", extra = "" } = {},
  body = "# Page\n",
) {
  return markdown(
    `
type: wiki
kind: concept
status: ${status}
date: ${date}
updated: ${date}
sources: []
raw: [../raw/2026-11-01-one.md]
tags: []
${extra}
`,
    body,
  );
}

async function review(cwd: string, ...args: string[]) {
  const result = await runWiki({
    args: ["review", "--date", today, ...args],
    cwd,
  });
  return { ...result, json: JSON.parse(result.stdout || "null") };
}

function touchLabel(touch: AreaTouch): string {
  return touch.by === "entry" ? touch.heading : touch.by;
}

describe("wiki review", () => {
  test("lists drafts with the unwatched ingests since their last review, in the older wording", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": page({ status: "draft" }),
      "areas/b.md": page(
        { status: "draft" },
        "# B\n\nA finding.\n\n> Disputed 2026-12-01: [newer](https://example.com) says otherwise.\n",
      ),
      "resources/c.md": page(),
      "log.md": `# Research log

## [2026-11-01] ingest | One

Sorted as new. Started by the model, so its pages are drafts.

- **Source**: [One](raw/2026-11-01-one.md)
- **Pages**: [A](areas/a.md) (new)

## [2026-11-08] review | Weekly review

- **Pages**: [A](areas/a.md) (updated)

## [2026-11-20] ingest | Two

Sorted as update. Started by the model, so its pages are drafts.

- **Source**: [Two](raw/2026-11-20-two.md)
- **Pages**: [A](areas/a.md) (updated), [B](areas/b.md) (new)

## [2026-11-21] lint | Whole wiki

- **Pages**: [A](areas/a.md) (updated)

## [2026-12-01] ingest | Three

Sorted as update. Started by the human.

- **Source**: [Three](raw/2026-12-01-three.md)
- **Pages**: [B](areas/b.md) (updated)

## [2026-12-02] ingest | Four

Sorted as disputed. Started by the model, so its pages are drafts.

- **Source**: [Four](raw/2026-12-02-four.md)
- **Pages**: [B](areas/b.md) (updated)
`,
    });
    const result = await review(cwd);
    assert.equal(result.exitCode, 0);
    assert.equal(result.stderr, "");
    assert.deepEqual(result.json.drafts, [
      {
        page: "areas/a.md",
        disputedLine: false,
        undoableIngests: [
          { line: 14, heading: "## [2026-11-20] ingest | Two" },
        ],
      },
      {
        page: "areas/b.md",
        disputedLine: true,
        undoableIngests: [
          { line: 14, heading: "## [2026-11-20] ingest | Two" },
          { line: 32, heading: "## [2026-12-02] ingest | Four" },
        ],
      },
    ]);
  });

  test("lists the ingests of an unwatched ingest's drafts in either wording, never a watched one's", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": page({ status: "draft" }),
      "log.md": `# Research log

## [2026-11-20] ingest | Unwatched

Sorted as new. Unwatched, so its pages are drafts.

- **Source**: [Unwatched](raw/2026-11-20-unwatched.md)
- **Pages**: [A](areas/a.md) (new)

## [2026-11-21] ingest | Watched

Sorted as update. Watched by the operator.

- **Source**: [Watched](raw/2026-11-21-watched.md)
- **Pages**: [A](areas/a.md) (updated)

## [2026-11-22] ingest | Older wording

Sorted as update. Started by the model, so its pages are drafts.

- **Source**: [Older wording](raw/2026-11-22-older.md)
- **Pages**: [A](areas/a.md) (updated)
`,
    });
    const { json } = await review(cwd);
    assert.deepEqual(json.drafts, [
      {
        page: "areas/a.md",
        disputedLine: false,
        undoableIngests: [
          { line: 3, heading: "## [2026-11-20] ingest | Unwatched" },
          { line: 17, heading: "## [2026-11-22] ingest | Older wording" },
        ],
      },
    ]);
  });

  test("lists disputed pages, but not current, superseded or archived ones, nor archived drafts", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": page({ status: "disputed" }),
      "resources/b.md": page({ status: "superseded" }),
      "resources/c.md": page(),
      "archives/d.md": page({
        status: "disputed",
        extra: "archived: 2026-11-02",
      }),
      "archives/e.md": page({
        status: "draft",
        extra: "archived: 2026-11-02",
      }),
    });
    const { json } = await review(cwd);
    assert.deepEqual(json.drafts, []);
    assert.deepEqual(json.disputed, [{ page: "areas/a.md" }]);
  });

  test("lists every project with its objective", async () => {
    const cwd = await makeTestWiki({
      "projects/a.md": page({ extra: 'objective: "Issue #12"' }),
      "projects/b.md": page(),
      "projects/c.md": page({ extra: "objective: 12" }),
      "areas/d.md": page({ extra: "objective: Not a project" }),
    });
    const { json } = await review(cwd);
    assert.deepEqual(json.projects, [
      { page: "projects/a.md", objective: "Issue #12" },
      { page: "projects/b.md", objective: null },
      { page: "projects/c.md", objective: null },
    ]);
  });

  test("says in its help that it lists every project's objective", async () => {
    const cwd = await makeTempFolder("wiki-review-help");
    const { exitCode, stdout } = await runWiki({
      args: ["review", "--help"],
      cwd,
    });
    assert.equal(exitCode, 0);
    assert.match(stdout.replace(/\s+/g, " "), /every project's objective/);
  });

  test("dates each area by its last ingest or filed query, stale from 90 days", async () => {
    const cwd = await makeTestWiki({
      "areas/fresh.md": page(),
      "areas/queried.md": page(),
      "areas/stale.md": page(),
      "areas/edge.md": page(),
      "areas/unlogged.md": page({ date: "2026-10-01" }),
      "areas/old-unlogged.md": page({ date: "2026-01-01" }),
      "resources/r.md": page(),
      "log.md": `# Research log

## [2026-06-01] ingest | Old

- **Pages**: [Stale](areas/stale.md) (new), [Fresh](areas/fresh.md) (new), [Queried](areas/queried.md) (new)

## [2026-09-05] ingest | Edge

- **Pages**: [Edge](areas/edge.md) (new)

## [2026-09-06] ingest | Recent

- **Pages**: [Fresh](areas/fresh.md) (updated)

## [2026-10-01] query | Filed answer

- **Pages**: [Queried](areas/queried.md) (updated)

## [2026-11-01] lint | Whole wiki

- **Pages**: [Stale](areas/stale.md) (updated)

## [2026-11-02] move | Stale

- **Pages**: [Stale](areas/stale.md) (updated)

## [2026-11-03] review | Weekly review

- **Pages**: [Stale](areas/stale.md) (updated)
`,
    });
    const { json } = await review(cwd);
    assert.deepEqual(json.areas, [
      {
        page: "areas/edge.md",
        touch: {
          by: "entry",
          heading: "## [2026-09-05] ingest | Edge",
          date: "2026-09-05",
        },
        days: 90,
        stale: true,
      },
      {
        page: "areas/fresh.md",
        touch: {
          by: "entry",
          heading: "## [2026-09-06] ingest | Recent",
          date: "2026-09-06",
        },
        days: 89,
        stale: false,
      },
      {
        page: "areas/old-unlogged.md",
        touch: { by: "page-date", date: "2026-01-01" },
        days: 337,
        stale: true,
      },
      {
        page: "areas/queried.md",
        touch: {
          by: "entry",
          heading: "## [2026-10-01] query | Filed answer",
          date: "2026-10-01",
        },
        days: 64,
        stale: false,
      },
      {
        page: "areas/stale.md",
        touch: {
          by: "entry",
          heading: "## [2026-06-01] ingest | Old",
          date: "2026-06-01",
        },
        days: 186,
        stale: true,
      },
      {
        page: "areas/unlogged.md",
        touch: { by: "page-date", date: "2026-10-01" },
        days: 64,
        stale: false,
      },
    ]);
  });

  test("leaves out only an unwatched ingest a later review rejected when dating an area, in the older wording", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": page(),
      "areas/b.md": page(),
      "areas/c.md": page(),
      "log.md": `# Research log

## [2026-11-10] ingest | Rejected, first read

Sorted as new. Started by the human.

- **Source**: [Rejected](raw/2026-11-20-rejected.md)
- **Pages**: [C](areas/c.md) (new)

## [2026-11-12] ingest | Disputing

Sorted as disputed. Started by the model, so its pages are drafts.

- **Source**: [Disputing](raw/2026-11-12-disputing.md)
- **Pages**: [B](areas/b.md) (updated)

## [2026-06-01] ingest | Old

Sorted as new. Started by the human.

- **Source**: [Old](raw/2026-06-01-old.md)
- **Pages**: [A](areas/a.md) (new)

## [2026-11-20] ingest | Rejected

Sorted as update. Started by the model, so its pages are drafts.

- **Source**: [Rejected](raw/2026-11-20-rejected.md)
- **Pages**: [A](areas/a.md) (updated)

## [2026-11-27] review | Weekly review

Accepted 0, rejected 1, disputes settled 0 of 0, moved 0.

- **Pages**: [A](areas/a.md) (updated)
- **Skipped**:
  - [Rejected](raw/2026-11-20-rejected.md), rejected in review
  - [Disputing](raw/2026-11-12-disputing.md), its dispute settled for the older finding
`,
    });
    const { json } = await review(cwd);
    assert.deepEqual(json.areas, [
      {
        page: "areas/a.md",
        touch: {
          by: "entry",
          heading: "## [2026-06-01] ingest | Old",
          date: "2026-06-01",
        },
        days: 186,
        stale: true,
      },
      {
        page: "areas/b.md",
        touch: {
          by: "entry",
          heading: "## [2026-11-12] ingest | Disputing",
          date: "2026-11-12",
        },
        days: 22,
        stale: false,
      },
      {
        page: "areas/c.md",
        touch: {
          by: "entry",
          heading: "## [2026-11-10] ingest | Rejected, first read",
          date: "2026-11-10",
        },
        days: 24,
        stale: false,
      },
    ]);
  });

  test("leaves out a rejected unwatched ingest when dating an area, but not a watched one", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": page({ date: "2026-06-01" }),
      "areas/b.md": page({ date: "2026-06-01" }),
      "log.md": `# Research log

## [2026-11-20] ingest | Unwatched

Sorted as update. Unwatched, so its pages are drafts.

- **Source**: [Unwatched](raw/2026-11-20-unwatched.md)
- **Pages**: [A](areas/a.md) (updated)

## [2026-11-21] ingest | Watched

Sorted as update. Watched by the operator.

- **Source**: [Watched](raw/2026-11-21-watched.md)
- **Pages**: [B](areas/b.md) (updated)

## [2026-11-27] review | Weekly review

- **Skipped**:
  - [Unwatched](raw/2026-11-20-unwatched.md), rejected in review
  - [Watched](raw/2026-11-21-watched.md), rejected in review
`,
    });
    const { json } = await review(cwd);
    assert.deepEqual(
      json.areas.map((a: { page: string; touch: AreaTouch }) => [
        a.page,
        touchLabel(a.touch),
      ]),
      [
        ["areas/a.md", "page-date"],
        ["areas/b.md", "## [2026-11-21] ingest | Watched"],
      ],
    );
  });

  test("names an area with no date and no log entry as stale", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": markdown("type: wiki\nkind: concept\nstatus: current"),
    });
    const { json } = await review(cwd);
    assert.deepEqual(json.areas, [
      {
        page: "areas/a.md",
        touch: { by: "nothing" },
        days: null,
        stale: true,
      },
    ]);
  });

  test("names the date it reviewed as of", async () => {
    const cwd = await makeTestWiki({});
    const { json } = await review(cwd);
    assert.deepEqual(json, {
      date: today,
      drafts: [],
      disputed: [],
      projects: [],
      areas: [],
    });
  });

  test("reviews as of today without --date", async (t) => {
    const now = new Date(2026, 0, 5, 12);
    t.mock.timers.enable({ apis: ["Date"], now });
    const cwd = await makeTestWiki({});
    const result = await runWiki({ args: ["review"], cwd });
    assert.equal(JSON.parse(result.stdout).date, "2026-01-05");
  });

  test("does nothing and says so when there is no wiki", async () => {
    const cwd = await makeTempFolder("no-wiki");
    const result = await runWiki({ args: ["review"], cwd });
    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /No research wiki/);
  });

  test("says a draft has a Disputed line only when one opens a line, quoted or not", async () => {
    const bodies = {
      "a-plain": "Disputed 2026-12-01: no.",
      "b-indented": "  Disputed 2026-12-01: no.",
      "c-tight": ">Disputed 2026-12-01: no.",
      "d-nested": "> > Disputed 2026-12-01: no.",
      "e-midline": "It was Disputed 2026-12-01: no.",
    };
    const cwd = await makeTestWiki(
      Object.fromEntries(
        Object.entries(bodies).map(([name, body]) => [
          `areas/${name}.md`,
          page({ status: "draft" }, `# Page\n\n${body}\n`),
        ]),
      ),
    );
    const { json } = await review(cwd);
    assert.deepEqual(
      json.drafts.map((d: { page: string; disputedLine: boolean }) => [
        d.page,
        d.disputedLine,
      ]),
      [
        ["areas/a-plain.md", true],
        ["areas/b-indented.md", true],
        ["areas/c-tight.md", true],
        ["areas/d-nested.md", true],
        ["areas/e-midline.md", false],
      ],
    );
  });

  test("lists only ingests as a draft's ingests, and reads past an entry with no text", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": page({ status: "draft" }),
      "log.md": [
        "## [2026-11-20] ingest | One",
        "   ",
        "Unwatched, so its pages are drafts.",
        "",
        "- **Source**: [One](https://example.com/one)",
        "- **Pages**: [A](areas/a.md) (new)",
        "",
        "## [2026-11-21] query | Filed answer",
        "",
        "Unwatched, so its page is a draft.",
        "",
        "- **Pages**: [A](areas/a.md) (updated)",
        "",
        "## [2026-11-22] ingest | Nothing written yet",
      ].join("\n"),
    });
    const { json } = await review(cwd);
    assert.deepEqual(json.drafts[0].undoableIngests, [
      { line: 1, heading: "## [2026-11-20] ingest | One" },
    ]);
  });

  test("dates an area by its latest entry, whatever their order, and the last of several on one day", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": page(),
      "log.md": `# Research log

## [2026-11-20] ingest | First that day

- **Pages**: [A](areas/a.md) (new)

## [2026-11-20] query | Last that day

- **Pages**: [A](areas/a.md) (updated)

## [2026-11-10] ingest | Logged late

- **Pages**: [A](areas/a.md) (updated)
`,
    });
    const { json } = await review(cwd);
    assert.deepEqual(json.areas[0].touch, {
      by: "entry",
      heading: "## [2026-11-20] query | Last that day",
      date: "2026-11-20",
    });
  });

  test("an ingest is rejected only by a later review that names one of its sources", async () => {
    const ingest = (name: string, sources: string[]) => `
## [2026-11-20] ingest | ${name}

Unwatched, so its pages are drafts.

${sources.map((s) => `- **Source**: [${s}](raw/${s}.md)\n`).join("")}- **Pages**: [${name}](areas/${name}.md) (new)
`;
    const rejecting = (operation: string, source: string) => `
## [2026-11-20] ${operation} | Rejecting ${source}

- **Skipped**: [${source}](raw/${source}.md), rejected
`;
    const cwd = await makeTestWiki({
      "areas/again.md": page(),
      "areas/both.md": page(),
      "areas/compared.md": page(),
      "areas/unsourced.md": page(),
      "log.md": [
        "# Research log\n",
        rejecting("review", "one"),
        ingest("again", ["one"]),
        ingest("both", ["two", "three"]),
        ingest("compared", ["four"]),
        ingest("unsourced", []),
        rejecting("ingest", "four"),
        rejecting("review", "three"),
      ].join(""),
    });
    const { json } = await review(cwd);
    assert.deepEqual(
      json.areas.map((a: { page: string; touch: AreaTouch }) => [
        a.page,
        touchLabel(a.touch),
      ]),
      [
        ["areas/again.md", "## [2026-11-20] ingest | again"],
        ["areas/both.md", "page-date"],
        ["areas/compared.md", "## [2026-11-20] ingest | compared"],
        ["areas/unsourced.md", "## [2026-11-20] ingest | unsourced"],
      ],
    );
  });

  test("leaves out pages whose front matter is missing or isn't a mapping", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": page(),
      "areas/bare.md": "# No front matter\n",
      "areas/list.md": markdown("- a"),
    });
    const { json } = await review(cwd);
    assert.deepEqual(
      json.areas.map((a: { page: string }) => a.page),
      ["areas/a.md"],
    );
  });
});

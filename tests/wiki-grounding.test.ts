import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { runWiki } from "../src/wiki/cli.ts";
import type { Finding } from "../src/wiki/findings.ts";
import { makeTestWiki, markdown } from "./helpers/test-wiki.ts";

/** A page with valid front matter, compiled from the given sources. */
function page(
  body: string,
  { kind = "concept", raw = ["../raw/2026-12-04-para.md"] } = {},
): string {
  return markdown(
    `
type: wiki
kind: ${kind}
status: current
date: 2026-12-04
updated: 2026-12-04
sources:
  - https://fortelabs.com/blog/para/
raw: [${raw.join(", ")}]
tags: []
`,
    body,
  );
}

/** A source whose body is `body`. */
function source(body: string): string {
  return markdown(
    `
type: report
captured: 2026-12-04
agent: research
tags: []
`,
    body,
  );
}

const paraSource = source(`# PARA

PARA was first published on 2 June 2017. It sorts notes into 4 categories,
and a project is "a series of tasks linked to a goal, with a **deadline**".
About 1,500 readers answered the 2023-01-10 survey, and 62.5% of them used it.
`);

type GroundingFinding = Extract<Finding, { rule: "grounding" }>;

/** Lints the wiki in `cwd` and returns its grounding findings. */
async function grounding(cwd: string): Promise<GroundingFinding[]> {
  const result = await runWiki({ args: ["lint"], cwd });
  const { findings } = JSON.parse(result.stdout) as { findings: Finding[] };
  return findings.filter((f) => f.rule === "grounding");
}

/** The grounding findings in `cwd`, failing on any that isn't about a claim. */
async function claims(
  cwd: string,
): Promise<Extract<GroundingFinding, { text: string }>[]> {
  return (await grounding(cwd)).map((f) => {
    assert.ok("text" in f, `Not a claim: ${f.message}`);
    return f;
  });
}

describe("wiki lint: grounding", () => {
  test("a page whose numbers, dates and quotations all appear in its sources is grounded", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        [
          "# PARA",
          "",
          "Published 2 June 2017, PARA has 4 categories. A project is",
          '"a series of tasks linked to a goal, with a deadline", and 62.5% of',
          "1,500 readers in the 2023-01-10 survey used it.",
          "",
        ].join("\n"),
      ),
    });
    assert.deepEqual(await grounding(cwd), []);
  });

  test("reports a number that appears in none of the page's sources", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        "# PARA\n\nPARA has 4 categories.\n\nIt has 5 rules.\n",
      ),
    });
    assert.deepEqual(await grounding(cwd), [
      {
        rule: "grounding",
        file: "areas/para.md",
        line: 17,
        text: "5",
        sources: ["raw/2026-12-04-para.md"],
        message: 'The number "5" appears in none of the sources the page cites',
      },
    ]);
  });

  test("checks numbers whole, so 1,500 doesn't ground 500", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page("# PARA\n\nAbout 500 readers answered.\n"),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => f.text),
      ["500"],
    );
  });

  test("reports a date that appears in none of the page's sources", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        "# PARA\n\nPublished on 3 June 2017, surveyed on 2023-01-11.\n",
      ),
    });
    const findings = await claims(cwd);
    assert.deepEqual(
      findings.map((f) => [f.text, f.line, f.message]),
      [
        [
          "3 June 2017",
          15,
          'The date "3 June 2017" appears in none of the sources the page cites',
        ],
        [
          "2023-01-11",
          15,
          'The date "2023-01-11" appears in none of the sources the page cites',
        ],
      ],
    );
  });

  test("reports a quotation that appears in none of the page's sources", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        "# PARA\n\nA project is “a series of tasks with an end date”.\n",
      ),
    });
    assert.deepEqual(await grounding(cwd), [
      {
        rule: "grounding",
        file: "areas/para.md",
        line: 15,
        text: "a series of tasks with an end date",
        sources: ["raw/2026-12-04-para.md"],
        message:
          'The quotation "a series of tasks with an end date" appears in none of the sources the page cites',
      },
    ]);
  });

  test("a quotation may match its source across Markdown formatting and line breaks", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        '# PARA\n\nIt is "linked to a goal,\nwith a *deadline*".\n',
      ),
    });
    assert.deepEqual(await grounding(cwd), []);
  });

  test("checks against every source the page cites, and names them all", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "raw/2026-12-04-basb.md": source("# BASB\n\nBASB has 12 steps.\n"),
      "areas/para.md": page("# PARA\n\n4 categories, 12 steps, 7 habits.\n", {
        raw: ["../raw/2026-12-04-para.md", "../raw/2026-12-04-basb.md"],
      }),
    });
    const findings = await claims(cwd);
    assert.deepEqual(
      findings.map((f) => [f.text, f.sources]),
      [["7", ["raw/2026-12-04-para.md", "raw/2026-12-04-basb.md"]]],
    );
  });

  test("answer pages cite no sources and are exempt", async () => {
    const cwd = await makeTestWiki({
      "areas/para.md": page('# PARA\n\nIt has 9 "invented" parts.\n', {
        kind: "answer",
        raw: [],
      }),
    });
    assert.deepEqual(await grounding(cwd), []);
  });

  test("skips front matter, code, and the text of links to local files", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        [
          "# PARA",
          "",
          "Run `wiki lint --max 9` or see [ADR 0001](../../adr/0001.md) and",
          "[the 2026-12-04 source](../raw/2026-12-04-para.md#para).",
          "",
          "```",
          'const x = "not checked" + 77;',
          "```",
          "",
        ].join("\n"),
      ),
    });
    assert.deepEqual(await grounding(cwd), []);
  });

  test("checks the text of links to the web", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        "# PARA\n\nSee [the 2019 update](https://fortelabs.com/blog/para/).\n",
      ),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => f.text),
      ["2019"],
    );
  });

  test("reports a cited source that isn't there", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page("# PARA\n\nIt has 4 categories.\n", {
        raw: ["../raw/2026-12-04-para.md", "../raw/2026-12-04-gone.md"],
      }),
    });
    assert.deepEqual(await grounding(cwd), [
      {
        rule: "grounding",
        file: "areas/para.md",
        property: "raw",
        sources: ["raw/2026-12-04-gone.md"],
        message:
          "Cites raw/2026-12-04-gone.md, which isn't there, so the page can't be checked against it",
      },
    ]);
  });

  test("only a source's prose grounds a claim, not its front matter, URLs or names", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source(
        "# PARA\n\nSee [the post](https://example.com/a/99) and the H1 heading.<!-- 77 -->\n",
      ),
      "areas/para.md": page(
        "# PARA\n\nCaptured 2026-12-04, with 99 posts, 1 heading and 77 notes.\n",
      ),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => f.text),
      ["2026-12-04", "99", "1", "77"],
    );
  });

  test("checks a slash date whole, so it can't pass as three numbers", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source("# PARA\n\nPublished 02/06/2017.\n"),
      "areas/para.md": page("# PARA\n\nPublished 06/02/2017.\n"),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => [f.text, f.message]),
      [
        [
          "06/02/2017",
          'The date "06/02/2017" appears in none of the sources the page cites',
        ],
      ],
    );
  });

  test("reads a date only across whitespace, not across code or a quotation", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source('# PARA\n\n12, 2017 and "the notes".\n'),
      "areas/para.md": page(
        [
          "# PARA",
          "",
          'June `x` 2017, June "the notes" 2017 and June',
          "2017. Version 12 `x` May 2017, and 12 [notes](x.md) July 2017.",
          "",
        ].join("\n"),
      ),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => f.text),
      ["June 2017", "May 2017", "July 2017"],
    );
  });

  test("checks the text of reference links to the web, and skips local ones", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        [
          "# PARA",
          "",
          "See [the 2019 update][web] and [the 2020 notes][local].",
          "",
          "[web]: https://fortelabs.com/blog/para/",
          "[local]: ../raw/2026-12-04-para.md",
          "",
        ].join("\n"),
      ),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => f.text),
      ["2019"],
    );
  });

  test("doesn't read inch marks as quotation marks", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source("# PARA\n\nA 12 and a 15.\n"),
      "areas/para.md": page('# PARA\n\nA 12" screen and a 15" one.\n'),
    });
    assert.deepEqual(await grounding(cwd), []);
  });

  test("doesn't read an inch mark after a space as closing a quotation", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source("# PARA\n\nA 12 and a 15.\n"),
      "areas/para.md": page('# PARA\n\nA 12"wide panel and a 15 " one.\n'),
    });
    assert.deepEqual(await grounding(cwd), []);
  });

  test("leaves an image's alt text out of the claims", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source("# PARA\n\nA plain source.\n"),
      "areas/para.md": page("# PARA\n\n![Figure 7](figure.png)\n"),
    });
    assert.deepEqual(await grounding(cwd), []);
  });

  test("reads a hard break in a source as a space, and reports a quotation on one line", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source("# PARA\n\nlinked to\\\na goal\n"),
      "areas/para.md": page(
        '# PARA\n\nIt is "linked to a goal" or "linked\nto nothing".\n',
      ),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => [f.text, f.line]),
      [["linked to nothing", 15]],
    );
  });

  test("skips the date that opens a Disputed or Superseded line, and checks the rest of it", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        [
          "# PARA",
          "",
          "PARA has 4 categories.",
          "",
          "> Disputed 2026-12-10: [newer](https://example.com/a) says 5 categories.",
          "",
          "> Superseded by [newer](https://example.com/b) on 2026-12-11: 4 categories since 2 June 2017.",
          "",
        ].join("\n"),
      ),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => f.text),
      ["5"],
    );
  });

  test("skips the date opening each of several marker lines stacked in one paragraph", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        [
          "# PARA",
          "",
          "PARA has 4 categories.",
          "",
          "> Disputed 2026-12-10: [newer](https://example.com/a) says 4 categories.",
          "> Disputed 2026-12-12: [newest](https://example.com/c) says 4 categories.",
          "",
        ].join("\n"),
      ),
    });
    assert.deepEqual(await grounding(cwd), []);
  });

  test("a Superseded line's opening may wrap, but a date in a later line is checked", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        [
          "# PARA",
          "",
          "> Superseded by",
          "> [a newer",
          "> source](https://example.com/b) on",
          "> 2026-12-11: 4 categories.",
          "",
          "> Disputed  2026-12-12: by nobody.",
          "",
          "> Superseded  by  [newer](https://example.com/c)  on  2026-12-13: 4.",
          "",
          "Superseded by a newer tool.",
          "It shipped on 2020-01-01: late.",
          "",
        ].join("\n"),
      ),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => f.text),
      ["2020-01-01"],
    );
  });

  test("checks a marker date anywhere other than the opening of the line", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        "# PARA\n\nIt was Disputed 2026-12-10: by nobody.\n",
      ),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => f.text),
      ["2026-12-10"],
    );
  });

  test("checks a date whole, so 11 May 2024 doesn't ground 1 May 2024", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source(
        "# PARA\n\n11 May 2024, 1/5/2024, 12 June 2024, then 2 June 2024.\n",
      ),
      "areas/para.md": page("# PARA\n\n1 May 2024, 1/5/20 and 2 June 2024.\n"),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => f.text),
      ["1 May 2024", "1/5/20"],
    );
  });

  test("reports claims in the order they appear, each with its own line", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page(
        [
          "# The 7 habits",
          "",
          "It has 5 rules,",
          'from *3 June 2018*, "made up"',
          "by 8 people,",
          "and **6",
          "or 9** others.",
          "",
        ].join("\n"),
      ),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => [f.text, f.line]),
      [
        ["7", 13],
        ["5", 15],
        ["3 June 2018", 16],
        ["made up", 16],
        ["8", 17],
        ["6", 18],
        ["9", 19],
      ],
    );
  });

  test("checks table cells, each on its own", async () => {
    const table = (...cells: string[]) =>
      `# PARA\n\n| A | B |\n|---|---|\n| ${cells.join(" | ")} |\n`;
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source(table("12", "34")),
      "areas/para.md": page(table("12", "1234")),
    });
    assert.deepEqual(
      (await claims(cwd)).map((f) => [f.text, f.line]),
      [["1234", 17]],
    );
  });

  test("a code block in a source grounds a number, apart from the text after it", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source(
        "# PARA\n\n```\nlimit = 12\n```\n\n34 readers answered.\n",
      ),
      "areas/para.md": page("# PARA\n\nA limit of 12, and 34 readers.\n"),
    });
    assert.deepEqual(await grounding(cwd), []);
  });

  test("a quotation may match its source across emphasis, a footnote mark and nested quotation marks", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": source(
        "# PARA\n\nA goal[^1], with a *fixed*, “hard” deadline.\n\n[^1]: A note.\n",
      ),
      "areas/para.md": page(
        '# PARA\n\nIt is “fixed, "hard" deadline” or "goal, with a".\n',
      ),
    });
    assert.deepEqual(await grounding(cwd), []);
  });

  test("skips the text of a link to a local file with a colon in its path", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-para.md": paraSource,
      "areas/para.md": page("# PARA\n\nSee [the 2019 notes](notes/q:a.md).\n"),
    });
    assert.deepEqual(await grounding(cwd), []);
  });
});

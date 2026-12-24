import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { runWiki } from "../src/wiki/cli.ts";
import { makeTestWiki, markdown } from "./helpers/test-wiki.ts";

const clippingName = "2026-11-09-suspect-links-explained.md";

const clipping = markdown(
  `
type: clipping
url: https://example.com/guides/suspect-links
captured: 2026-11-09
tags: [traceability]
`,
  [
    "# Suspect links explained",
    "",
    "A suspect link is a trace link whose far end changed after the link was last checked. The tool doesn't decide whether the change matters. It marks the link, and a person reads both ends and clears the mark.",
    "",
    "Clearing a mark on either end clears it for both. Marks are raised only for changes to the fields a project chooses, so a typo fixed in a comment raises nothing.",
    "",
    "Read on at https://example.com/guides/suspect-links/a/b/c for more.",
    "",
  ].join("\n"),
);

const page = markdown(
  `
type: wiki
kind: source-summary
status: current
date: 2026-11-10
updated: 2026-11-10
sources:
  - https://example.com/guides/suspect-links
raw: [../raw/${clippingName}]
tags: []
`,
  "# Suspect links explained\n",
);

const pagePath = "resources/suspect-links-explained.md";

async function copies(stdin: string, args: string[] = [pagePath]) {
  const cwd = await makeTestWiki({
    [`raw/${clippingName}`]: clipping,
    [pagePath]: page,
  });
  const result = await runWiki({ args: ["copies", ...args], cwd, stdin });
  return {
    ...result,
    runs:
      result.stdout === ""
        ? undefined
        : (JSON.parse(result.stdout).copies as {
            clipping: string;
            run: string;
          }[]),
  };
}

describe("wiki copies", () => {
  test("lists an unquoted five-word run the draft shares with a clipping, and exits 1", async () => {
    const result = await copies(
      "A trace link whose far end changed after the link was last checked is flagged.\n",
    );

    assert.equal(result.exitCode, 1, result.stderr);
    assert.deepEqual(result.runs, [
      {
        clipping: `raw/${clippingName}`,
        run: "a trace link whose far end changed after the link was last checked",
      },
    ]);
    assert.equal(result.stderr, "");
  });

  for (const [where, draft] of [
    [
      "straight quotation marks",
      'It says "whose far end changed after the link was last checked" here.',
    ],
    [
      "curly quotation marks",
      "It says “whose far end changed after the link was last checked” here.",
    ],
    [
      "a blockquote line",
      "It says:\n\n> whose far end changed after the link was last checked\n\nhere.",
    ],
  ]) {
    test(`ignores a shared run inside ${where}, and exits 0`, async () => {
      const result = await copies(`${draft}\n`);

      assert.equal(result.exitCode, 0, result.stderr);
      assert.deepEqual(result.runs, []);
    });
  }

  test("does not report a four-word shared run", async () => {
    const result = await copies("Each far end changed after review.\n");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.runs, []);
  });

  test("reports a run across punctuation and a sentence break once, at its longest, ignoring case and curly apostrophes", async () => {
    const result = await copies(
      "Here: the tool DOESN’T decide whether the change matters; it marks the link. Then more.\n",
    );

    assert.equal(result.exitCode, 1, result.stderr);
    assert.deepEqual(result.runs, [
      {
        clipping: `raw/${clippingName}`,
        run: "the tool doesn't decide whether the change matters it marks the link",
      },
    ]);
  });

  test("does not join the words either side of a quotation into a run", async () => {
    const result = await copies(
      'A suspect link is "quoted words" a trace link whose\n',
    );

    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.runs, []);
  });

  test("does not join the words either side of a blockquote line into a run", async () => {
    const result = await copies(
      "A suspect link is\n> quoted words\na trace link whose\n",
    );

    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.runs, []);
  });

  test("a straight quotation mark after a digit opens no quotation, so it hides no copy", async () => {
    const result = await copies(
      'A 5" screen shows a typo fixed in a comment on a 6" one.\n',
    );

    assert.equal(result.exitCode, 1, result.stderr);
    assert.deepEqual(
      result.runs?.map((r) => r.run),
      ["a typo fixed in a comment"],
    );
  });

  test("checks the draft's front matter too", async () => {
    const result = await copies(
      "---\ntitle: A typo fixed in a comment\n---\n\n# Draft\n",
    );

    assert.equal(result.exitCode, 1, result.stderr);
    assert.deepEqual(
      result.runs?.map((r) => r.run),
      ["a typo fixed in a comment"],
    );
  });

  test("counts a `>` inside a line as text, and an indented `>` line as a blockquote", async () => {
    const inline = await copies("x > a typo fixed in a comment\n");
    const indented = await copies("  > a typo fixed in a comment\n");

    assert.equal(inline.exitCode, 1, inline.stderr);
    assert.equal(indented.exitCode, 0, indented.stderr);
  });

  test("a quotation runs over a line break but not over a blank line", async () => {
    const wrapped = await copies(
      '"whose far end changed\nafter the link was last checked"\n',
    );
    const unclosed = await copies(
      'He said "wait\n  \nA trace link whose far end changed after it" now.\n',
    );

    assert.equal(wrapped.exitCode, 0, wrapped.stderr);
    assert.equal(unclosed.exitCode, 1, unclosed.stderr);
  });

  test("a word keeps an inner apostrophe but not one at its edge", async () => {
    const result = await copies("'a typo fixed in a comment'\n");

    assert.deepEqual(
      result.runs?.map((r) => r.run),
      ["a typo fixed in a comment"],
    );
  });

  test("finds a run that ends both texts", async () => {
    const result = await copies("Read on at, for more\n");

    assert.deepEqual(
      result.runs?.map((r) => r.run),
      ["read on at for more"],
    );
  });

  test("ignores link destinations, so a cited URL is not a run", async () => {
    const result = await copies(
      "See [the guide](https://example.com/guides/suspect-links/a/b/c) and https://example.com/guides/suspect-links/a/b/c.\n",
    );

    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.runs, []);
  });

  const docs = "https://example.com/text-requirements/links";
  const citing = [
    "Each tool marks the children as suspect when it reads the tree",
    `([Example tool docs](${docs})). Of the 4 tools compared, one does not.`,
    "",
    `Another marks them as suspect ([Example tool docs](${docs})). Of the two, it is slower.`,
    "",
    "Alpha beta gamma delta epsilon.",
    "",
    "Read the [release notes for version two](notes.md) before you upgrade.",
    "",
    "Compare the page md file by hand.",
  ].join("\n");

  async function assertRunsAgainstCiting(
    draft: string,
    runs: readonly string[],
  ) {
    const cwd = await makeTestWiki({
      [`raw/${clippingName}`]: `${citing}\n`,
      [pagePath]: page,
    });

    const result = await runWiki({
      args: ["copies", pagePath],
      cwd,
      stdin: `${draft}\n`,
    });

    assert.equal(result.stderr, "");
    assert.deepEqual(
      JSON.parse(result.stdout).copies.map((c: { run: string }) => c.run),
      runs,
    );
    assert.equal(result.exitCode, runs.length === 0 ? 0 : 1);
  }

  test("a paraphrase that ends at a citation shares no run through the link's label", async () => {
    await assertRunsAgainstCiting(
      `whenever it reads the tree ([Example tool docs](${docs})).`,
      [],
    );
  });

  test("a copy that fills a link's label is reported whole, before a URL", async () => {
    await assertRunsAgainstCiting(
      "see [alpha beta gamma delta epsilon](https://x.com/a)",
      ["alpha beta gamma delta epsilon"],
    );
  });

  for (const [what, draft, runs] of [
    [
      "a label joins no words before it to words after it",
      `as suspect ([Example tool docs](${docs})). Of the rest`,
      [],
    ],
    [
      "a copy that ends at a citation is reported without the label",
      `the children as suspect when it reads the tree ([Example tool docs](${docs})).`,
      ["the children as suspect when it reads the tree"],
    ],
    [
      "a link outside parentheses ends a run too",
      `it reads the tree [Example tool docs](${docs}) of the 4 tools`,
      [],
    ],
    [
      "a copy that fills a label is reported whole, before a relative target",
      "see [alpha beta gamma delta epsilon](page.md)",
      ["alpha beta gamma delta epsilon"],
    ],
    [
      "a label with emphasis and code in it is still one segment",
      "see [alpha *beta gamma* `delta` epsilon](page.md)",
      ["alpha beta gamma delta epsilon"],
    ],
    [
      "a copy after a link is reported",
      "[Docs](page.md) alpha beta gamma delta epsilon",
      ["alpha beta gamma delta epsilon"],
    ],
    [
      "a copy before a link is reported",
      "alpha beta gamma delta epsilon [docs](page.md)",
      ["alpha beta gamma delta epsilon"],
    ],
    [
      "a relative target's words are in no run",
      "compare the [x](page.md) file by hand; [compare the](page.md) file by hand",
      [],
    ],
    [
      "an image's description is a segment, and its target's words are in no run",
      "![alpha beta gamma delta epsilon](page.md) file by hand",
      ["alpha beta gamma delta epsilon"],
    ],
    [
      "a link with no label ends a run and adds no words",
      "compare the [](page.md) file by hand; alpha beta gamma [](x) delta epsilon",
      [],
    ],
    [
      "a bare URL ends no run",
      "alpha beta gamma https://x.com/a delta epsilon",
      ["alpha beta gamma delta epsilon"],
    ],
    [
      "brackets that make no link end no run",
      "alpha beta\n\n[gamma] delta epsilon",
      ["alpha beta gamma delta epsilon"],
    ],
    [
      "a quotation holding a link is ignored whole",
      `"the children as suspect when it reads the tree ([alpha beta gamma delta epsilon](${docs} "Docs")). Of the 4 tools compared, one"`,
      [],
    ],
    [
      "a blockquote line holding a link is ignored whole",
      "> [alpha beta gamma delta epsilon](page.md) of the 4 tools compared",
      [],
    ],
    [
      "a blockquote holding an image whose description wraps is ignored whole",
      "> ![pic\n> two](page.md) alpha beta gamma delta epsilon",
      [],
    ],
    [
      "a link in the clipping keeps its whole label, and hides no copy that runs across it",
      "Read the release notes for version two before you upgrade.",
      ["read the release notes for version two before you upgrade"],
    ],
  ] as const) {
    test(`links: ${what}`, async () => {
      await assertRunsAgainstCiting(draft, runs);
    });
  }

  test("ignores the clipping's front matter", async () => {
    const result = await copies(
      "type clipping url https example com guides suspect links\n",
    );

    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.runs, []);
  });

  test("takes the page as a path from the working folder too", async () => {
    const result = await copies("a typo fixed in a comment\n", [
      `docs/research/${pagePath}`,
    ]);

    assert.equal(result.exitCode, 1, result.stderr);
    assert.deepEqual(
      result.runs?.map((r) => r.run),
      ["a typo fixed in a comment"],
    );
  });

  test("exits 2 when the page isn't there, or no draft comes on stdin", async () => {
    const missing = await copies("text\n", ["resources/nothing.md"]);
    const empty = await copies("  \n");

    assert.equal(missing.exitCode, 2);
    assert.match(missing.stderr, /No page at resources\/nothing\.md/);
    assert.equal(empty.exitCode, 2);
    assert.match(empty.stderr, /Give the draft on stdin/);
  });

  test("exits 2 given no page, two pages or no stdin", async () => {
    const none = await copies("text\n", []);
    const two = await copies("text\n", [pagePath, pagePath]);
    const cwd = await makeTestWiki({ [pagePath]: page });
    const noStdin = await runWiki({ args: ["copies", pagePath], cwd });

    for (const result of [none, two])
      assert.match(result.stderr, /copies takes one page/);
    assert.deepEqual(
      [none.exitCode, two.exitCode, noStdin.exitCode],
      [2, 2, 2],
    );
    assert.match(noStdin.stderr, /Give the draft on stdin/);
  });

  test("exits 2 when the page lists no clipping", async () => {
    const cwd = await makeTestWiki({ [pagePath]: "# No front matter\n" });

    const result = await runWiki({
      args: ["copies", pagePath],
      cwd,
      stdin: "text\n",
    });

    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /lists no clipping in raw/);
  });

  test("exits 2 when a clipping the page cites isn't there", async () => {
    const cwd = await makeTestWiki({ [pagePath]: page });

    const result = await runWiki({
      args: ["copies", pagePath],
      cwd,
      stdin: "text\n",
    });

    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, new RegExp(`raw/${clippingName}`));
  });

  test("--help prints the usage and does nothing else", async () => {
    const result = await runWiki({
      args: ["copies", "--help"],
      cwd: "/nonexistent",
    });

    assert.equal(result.exitCode, 0);
    assert.match(result.stdout, /^ {2}copies <page> \[--wiki <dir>\]/m);
    assert.equal(result.stderr, "");
  });
});

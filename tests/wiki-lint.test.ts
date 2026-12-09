import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { runWiki } from "../src/wiki/cli.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";
import { makeTestWiki, markdown } from "./helpers/test-wiki.ts";

const validPage = markdown(`
type: wiki
kind: concept
status: current
date: 2026-12-04
updated: 2026-12-04
sources:
  - https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
raw:
  - ../raw/2026-12-04-llm-wiki.md
tags: [llm-wiki]
`);

const validReport = markdown(`
type: report
captured: 2026-12-04
agent: research
tags: [toolchain]
`);

const validClipping = markdown(`
type: clipping
captured: 2026-12-04
url: https://fortelabs.com/blog/para/
author: Tiago Forte
published: 2023-01-10
tags: [para]
`);

async function lint(cwd: string, ...args: string[]) {
  const result = await runWiki({ args: ["lint", ...args], cwd });
  const all = JSON.parse(result.stdout).findings;
  const frontMatterFindings = all.filter(
    (f: { rule: string }) => f.rule === "front-matter",
  );
  return { ...result, all, frontMatterFindings };
}

describe("wiki lint: front matter", () => {
  test("a wiki whose pages and sources all match their schemas has no findings", async () => {
    const cwd = await makeTestWiki({
      "areas/llm-wiki.md": validPage,
      "raw/2026-12-04-llm-wiki.md": validReport,
      "raw/2026-12-04-para.md": validClipping,
      "index.md": [
        "# Index",
        "",
        "## Areas",
        "",
        "- [LLM wiki](areas/llm-wiki.md): What it is. (concept)",
        "",
        "## Sources awaiting ingest",
        "",
        "- [PARA](raw/2026-12-04-para.md)",
        "",
      ].join("\n"),
      "log.md": [
        "# Log",
        "",
        "## [2026-12-04] source | LLM wiki",
        "",
        "- **Source**: [LLM wiki](raw/2026-12-04-llm-wiki.md)",
        "",
        "## [2026-12-04] source | PARA",
        "",
        "- **Source**: [PARA](raw/2026-12-04-para.md)",
        "",
      ].join("\n"),
    });

    const { exitCode, all } = await lint(cwd);

    assert.deepEqual(
      all.map((f: { rule: string }) => f.rule),
      ["uningested-source"],
    );
    assert.equal(exitCode, 1, "the queued source is not ingested yet");
  });

  test("a page with invalid front matter is reported and the exit is non-zero", async () => {
    const cwd = await makeTestWiki({
      "areas/ok.md": validPage,
      "projects/broken.md": markdown(`
type: wiki
kind: essay
date: 2026-12-04
updated: 2026-12-04
sources: [not-a-url]
raw: [../raw/x.md]
tags: []
`),
    });

    const { exitCode, frontMatterFindings } = await lint(cwd);

    assert.equal(exitCode, 1);
    const files = new Set(
      frontMatterFindings.map((f: { file: string }) => f.file),
    );
    assert.deepEqual([...files], ["projects/broken.md"]);
    const properties = frontMatterFindings.map(
      (f: { property: string }) => f.property,
    );
    assert.ok(properties.includes("kind"), "flags the unknown kind");
    assert.ok(properties.includes("status"), "flags the missing status");
    assert.ok(properties.includes("sources.0"), "flags the non-URL source");
    for (const finding of frontMatterFindings) {
      assert.equal(finding.rule, "front-matter");
      assert.equal(typeof finding.message, "string");
    }
  });

  test("only an answer page may list no raw sources", async () => {
    const cwd = await makeTestWiki({
      "resources/answer.md": validPage
        .replace("kind: concept", "kind: answer")
        .replace("raw:\n  - ../raw/2026-12-04-llm-wiki.md", "raw: []"),
      "resources/concept.md": validPage.replace(
        "raw:\n  - ../raw/2026-12-04-llm-wiki.md",
        "raw: []",
      ),
    });

    const { frontMatterFindings } = await lint(cwd);

    assert.deepEqual(
      frontMatterFindings.map((f: { file: string; property: string }) => [
        f.file,
        f.property,
      ]),
      [["resources/concept.md", "raw"]],
    );
  });

  test("a page with no front matter is reported", async () => {
    const cwd = await makeTestWiki({
      "archives/bare.md": "# Just a heading\n",
    });

    const { exitCode, frontMatterFindings } = await lint(cwd);

    assert.equal(exitCode, 1);
    assert.deepEqual(frontMatterFindings, [
      {
        rule: "front-matter",
        file: "archives/bare.md",
        message: "No front matter block at the top of the file",
      },
    ]);
  });

  test("a property the schema doesn't know is reported by name", async () => {
    const cwd = await makeTestWiki({
      "areas/extra.md": validPage.replace(
        "tags: [llm-wiki]",
        "tags: [llm-wiki]\nowner: me\nreviewed: true",
      ),
    });

    const { frontMatterFindings } = await lint(cwd);

    assert.deepEqual(frontMatterFindings, [
      {
        rule: "front-matter",
        file: "areas/extra.md",
        message: 'Unknown property "owner"',
        property: "owner",
      },
      {
        rule: "front-matter",
        file: "areas/extra.md",
        message: 'Unknown property "reviewed"',
        property: "reviewed",
      },
    ]);
  });

  test("a raw that lists something other than a path is reported, and the rest still checked", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": validReport,
      "areas/odd.md": validPage
        .replace("raw:\n", "raw:\n  - 2026\n")
        .concat("\nIt has 9 parts.\n"),
    });

    const { exitCode, all } = await lint(cwd);

    assert.equal(exitCode, 1);
    assert.deepEqual(
      all
        .filter((f: { file: string }) => f.file === "areas/odd.md")
        .map((f: { rule: string; property?: string; text?: string }) => [
          f.rule,
          f.property ?? f.text,
        ]),
      [
        ["front-matter", "raw.0"],
        ["orphan", undefined],
        ["grounding", "9"],
      ],
    );
  });

  test("a wiki that holds its rules file too is linted, and only its Markdown files are pages", async () => {
    const cwd = await makeTestWiki({
      "AGENTS.md": "# Rules\n",
      "areas/bare.md": "# No front matter\n",
      "areas/figure.svg": "<svg/>\n",
    });

    const { exitCode, frontMatterFindings } = await lint(cwd);

    assert.equal(exitCode, 1);
    assert.deepEqual(
      frontMatterFindings.map((f: { file: string }) => f.file),
      ["areas/bare.md"],
    );
  });

  test("front matter that isn't a mapping is reported once, not also for what it lacks", async () => {
    const cwd = await makeTestWiki({
      "index.md":
        "# Index\n\n[List](archives/list.md), [text](archives/text.md)\n",
      "archives/list.md": markdown("- a"),
      "archives/text.md": markdown("just text"),
    });

    const { exitCode, all } = await lint(cwd);

    assert.equal(exitCode, 1);
    assert.deepEqual(
      all.map((f: { rule: string; file: string }) => [f.rule, f.file]),
      [
        ["front-matter", "archives/list.md"],
        ["front-matter", "archives/text.md"],
      ],
    );
  });

  test("a source with invalid front matter is reported and the exit is non-zero", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-ok.md": validReport,
      "raw/2026-12-04-clip.md": markdown(`
type: clipping
captured: 4 December 2026
tags: [para]
`),
    });

    const { exitCode, frontMatterFindings } = await lint(cwd);

    assert.equal(exitCode, 1);
    assert.deepEqual(
      frontMatterFindings
        .map((f: { file: string; property: string }) => [f.file, f.property])
        .sort(),
      [
        ["raw/2026-12-04-clip.md", "captured"],
        ["raw/2026-12-04-clip.md", "url"],
      ],
    );
  });

  test("a source of an unknown type is reported", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-old.md": markdown(`
type: research
captured: 2026-12-04
tags: []
`),
    });

    const { exitCode, frontMatterFindings } = await lint(cwd);

    assert.equal(exitCode, 1);
    assert.deepEqual(
      frontMatterFindings.map((f: { file: string; property: string }) => [
        f.file,
        f.property,
      ]),
      [["raw/2026-12-04-old.md", "type"]],
    );
  });

  test("attachments and the index and log are not checked as pages or sources", async () => {
    const cwd = await makeTestWiki({
      "raw/assets/figure.md": "no front matter here\n",
      "index.md": "# Index\n",
      "log.md": "# Log\n",
      "AGENTS.md": "# Rules\n",
    });

    const { frontMatterFindings } = await lint(cwd);

    assert.deepEqual(frontMatterFindings, []);
  });

  test("lints the wiki folder named with --wiki", async () => {
    const cwd = await makeTestWiki({});
    const other = await makeTestWiki({
      "areas/bare.md": "# No front matter\n",
    });

    const { exitCode, frontMatterFindings } = await lint(
      cwd,
      "--wiki",
      join(other, "docs", "research"),
    );

    assert.equal(exitCode, 1);
    assert.equal(frontMatterFindings[0].file, "areas/bare.md");
  });

  test("does nothing and says so when the wiki folder is missing", async () => {
    const cwd = await makeTempFolder("no-wiki");

    const result = await runWiki({ args: ["lint"], cwd });

    assert.equal(result.exitCode, 0);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /no research wiki/i);
  });
});

describe("wiki lint: a single file", () => {
  async function wikiWithOneBrokenPage() {
    return makeTestWiki({
      "areas/llm-wiki.md": validPage,
      "areas/bare.md": "# No front matter\n",
      "raw/2026-12-04-llm-wiki.md": validReport,
      "index.md": [
        "# Index",
        "",
        "## Areas",
        "",
        "- [LLM wiki](areas/llm-wiki.md): What it is. (concept)",
        "- [Bare](areas/bare.md): No front matter. (concept)",
        "",
      ].join("\n"),
      "log.md": [
        "# Log",
        "",
        "## [2026-12-04] source | LLM wiki",
        "",
        "- **Source**: [LLM wiki](raw/2026-12-04-llm-wiki.md)",
        "",
      ].join("\n"),
    });
  }

  test("reports only the named file's findings, and exits 1 when it has any", async () => {
    const cwd = await wikiWithOneBrokenPage();

    const { exitCode, all } = await lint(cwd, "areas/bare.md");

    assert.equal(exitCode, 1);
    assert.ok(all.length > 0);
    assert.deepEqual(
      [...new Set(all.map((f: { file: string }) => f.file))],
      ["areas/bare.md"],
    );
  });

  test("exits 0 with no findings when only another file has findings", async () => {
    const cwd = await wikiWithOneBrokenPage();
    const whole = await lint(cwd);
    assert.ok(
      whole.all.some((f: { file: string }) => f.file === "areas/bare.md"),
      "the wiki as a whole has findings",
    );

    const { exitCode, all } = await lint(cwd, "areas/llm-wiki.md");

    assert.deepEqual(all, []);
    assert.equal(exitCode, 0);
  });

  test("takes the file as a path from the working folder too", async () => {
    const cwd = await wikiWithOneBrokenPage();

    const { exitCode, all } = await lint(cwd, "docs/research/areas/bare.md");

    assert.equal(exitCode, 1);
    assert.equal(all[0].file, "areas/bare.md");
  });

  test("takes a committed doc outside the wiki, from the working folder", async () => {
    const cwd = await wikiWithOneBrokenPage();
    await mkdir(join(cwd, "docs", "specs"), { recursive: true });
    await writeFile(
      join(cwd, "docs", "specs", "s.md"),
      "# Spec\n\nSee [LLM wiki](../research/areas/llm-wiki.md).\n",
    );

    const { exitCode, all } = await lint(cwd, "docs/specs/s.md");

    assert.equal(exitCode, 1);
    assert.deepEqual(
      all.map((f: { rule: string; file: string }) => [f.rule, f.file]),
      [["committed-link", "../specs/s.md"]],
    );
  });
});

describe("wiki command", () => {
  test("an unknown subcommand is a usage error", async () => {
    const cwd = await makeTestWiki({});

    const result = await runWiki({ args: ["frobnicate"], cwd });

    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /^Usage: wiki /);
  });

  test("bad arguments are a usage error that gives the reason", async () => {
    const cwd = await makeTestWiki({});
    const page = "areas/llm-wiki.md";
    const badDate = "--date must be a date written YYYY-MM-DD";
    for (const [args, reason] of [
      [["lint", "a.md", "b.md"], "lint takes at most one file"],
      [["lint", "missing.md"], "No file at missing.md"],
      [["move"], "move takes a page and a folder"],
      [["move", page], "move takes a page and a folder"],
      [["move", page, "areas", "x"], "move takes a page and a folder"],
      [["move", page, "archives", "--date", "4 Dec 2026"], badDate],
      [["review", "--date", "4 Dec 2026"], badDate],
    ] as const) {
      const result = await runWiki({ args, cwd });

      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "");
      assert.ok(
        result.stderr.startsWith(`${reason}\n\nUsage: wiki `),
        result.stderr,
      );
    }
  });
});

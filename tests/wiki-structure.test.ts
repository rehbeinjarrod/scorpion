import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { runWiki } from "../src/wiki/cli.ts";
import type { PrintedFinding } from "./helpers/printed-finding.ts";
import { makeTestWiki, markdown } from "./helpers/test-wiki.ts";

type PageOptions = {
  kind?: string;
  raw?: string[];
  objective?: string;
  archived?: string;
  body?: string;
};

function page({
  kind = "concept",
  raw = ["../raw/2026-12-04-llm-wiki.md"],
  objective,
  archived,
  body = "# A page\n\nWhat the page says. More detail.\n",
}: PageOptions = {}): string {
  const extra = [
    objective === undefined ? "" : `objective: ${objective}`,
    archived === undefined ? "" : `archived: ${archived}`,
  ]
    .filter(Boolean)
    .join("\n");
  return markdown(
    `
type: wiki
kind: ${kind}
status: current
date: 2026-12-04
updated: 2026-12-04
sources:
  - https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
raw: [${raw.join(", ")}]
${extra}
tags: []
`,
    body,
  );
}

const source = markdown(`
type: report
captured: 2026-12-04
agent: research
tags: []
`);

function captureEntry(name: string, title = "A source"): string {
  return `## [2026-12-04] source | ${title}\n\n- **Source**: [${title}](raw/${name})\n`;
}

const sourceName = "2026-12-04-llm-wiki.md";

function consistentWiki() {
  return {
    [`raw/${sourceName}`]: source,
    "areas/llm-wiki.md": page({ body: "# LLM wiki\n\nWhat it is.\n" }),
    "index.md": [
      "# Research index",
      "",
      "## Projects",
      "",
      "## Areas",
      "",
      "- [LLM wiki](areas/llm-wiki.md): What it is. (concept)",
      "",
      "## Resources",
      "",
      "## Archives",
      "",
      "## Sources awaiting ingest",
      "",
    ].join("\n"),
    "log.md": `# Research log\n\n${captureEntry(sourceName)}`,
  };
}

async function lint(cwd: string, ...args: string[]) {
  const result = await runWiki({ args: ["lint", ...args], cwd });
  const json = JSON.parse(result.stdout) as {
    findings: PrintedFinding[];
    fixed?: { rule: string; file: string; line?: number; message: string }[];
  };
  return { ...result, json };
}

async function found(cwd: string, rule: string) {
  const { json } = await lint(cwd);
  return json.findings.filter((f) => f.rule === rule);
}

function wiki(cwd: string, path: string): Promise<string> {
  return readFile(join(cwd, "docs", "research", path), "utf8");
}

describe("wiki lint: a consistent wiki", () => {
  test("passes every structure rule", async () => {
    const cwd = await makeTestWiki(consistentWiki());

    const { exitCode, json } = await lint(cwd);

    assert.deepEqual(json, { findings: [] });
    assert.equal(exitCode, 0);
  });
});

describe("wiki lint: folder rules", () => {
  test("a project with an objective and an archived page with an archive date pass", async () => {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "projects/p.md": page({
        objective: "https://github.com/rehbeinjarrod/scorpion/issues/1",
      }),
      "archives/a.md": page({ archived: "2026-12-04" }),
    });

    assert.deepEqual(await found(cwd, "folder-rule"), []);
  });

  test("a project with no objective and an archived page with no archive date are reported", async () => {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "projects/p.md": page(),
      "archives/a.md": page(),
    });

    const findings = await found(cwd, "folder-rule");

    assert.deepEqual(
      findings.map((f) => [f.file, f.property, f.message]),
      [
        [
          "projects/p.md",
          "objective",
          "A page in projects needs an objective: one fixed link to the build outcome it serves",
        ],
        [
          "archives/a.md",
          "archived",
          "A page in archives needs the date it was archived",
        ],
      ],
    );
  });
});

describe("wiki lint: a project's objective is one fixed link", () => {
  async function objectiveFindings(objective: string) {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "projects/p.md": page({ objective }),
    });
    return (await found(cwd, "front-matter")).filter(
      (f) => f.property === "objective",
    );
  }

  test("an objective that links to a spec's issue URL, a requirement, an ADR or a landed spec passes", async () => {
    for (const objective of [
      "https://github.com/rehbeinjarrod/scorpion/issues/1",
      "../../requirements/0001-every-source-enters-research-through-a-recorded-capture.md",
      "../../architecture/decisions/0003-zod-as-the-schema-source.md",
      "../../specs/research-wiki.md",
    ]) {
      assert.deepEqual(await objectiveFindings(objective), [], objective);
    }
  });

  test("an objective that is progress prose or another non-link is reported", async () => {
    for (const objective of [
      '"Research wiki (GitHub issue #1), whose promote skill (#13) is still to build"',
      '"#1"',
      "https://github.com/rehbeinjarrod/scorpion/pull/31",
      "../../guides/how-to/capture.md",
      '"../../specs/research-wiki.md, nearly done"',
    ]) {
      assert.deepEqual(
        (await objectiveFindings(objective)).map((f) => [f.file, f.property]),
        [["projects/p.md", "objective"]],
        objective,
      );
    }
  });

  test("a project that still carries goal in place of objective is reported for both", async () => {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "projects/p.md": page({
        objective: "https://github.com/rehbeinjarrod/scorpion/issues/1",
      }).replace("objective:", "goal:"),
    });

    const { json } = await lint(cwd);

    assert.deepEqual(
      json.findings
        .filter((f) => f.file === "projects/p.md" && f.rule !== "orphan")
        .map((f) => [f.rule, f.file, f.property, f.message]),
      [
        ["front-matter", "projects/p.md", "goal", 'Unknown property "goal"'],
        [
          "folder-rule",
          "projects/p.md",
          "objective",
          "A page in projects needs an objective: one fixed link to the build outcome it serves",
        ],
      ],
    );
  });
});

describe("wiki lint: orphans and index coverage", () => {
  test("a page linked only from another page is not an orphan, but is missing from the index", async () => {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "areas/llm-wiki.md": page({
        body: "# LLM wiki\n\nWhat it is. See [PARA](../resources/para.md).\n",
      }),
      "resources/para.md": page({ body: "# PARA\n\nFiling.\n" }),
    });

    assert.deepEqual(await found(cwd, "orphan"), []);
    assert.deepEqual(
      (await found(cwd, "index-missing")).map((f) => [f.file, f.message]),
      [
        [
          "resources/para.md",
          'No line in the index links to this page; add one under "Resources"',
        ],
      ],
    );
  });

  test("a page with no inbound links that is missing from the index is reported as an orphan", async () => {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "resources/para.md": page({
        body: "# PARA\n\nIt links [itself](para.md) only.\n",
      }),
    });

    assert.deepEqual(
      (await found(cwd, "orphan")).map((f) => f.file),
      ["resources/para.md"],
    );
    assert.deepEqual(await found(cwd, "index-missing"), []);
  });
});

describe("wiki lint: index lines", () => {
  test("index lines that point to existing pages pass", async () => {
    const cwd = await makeTestWiki(consistentWiki());

    assert.deepEqual(await found(cwd, "index-line"), []);
  });

  test("an index line that points to a missing page is reported once, with its line", async () => {
    const files = consistentWiki();
    const cwd = await makeTestWiki({
      ...files,
      "index.md": files["index.md"].replace(
        "## Resources\n",
        "## Resources\n\n- [Gone](resources/gone.md): Not here. (concept)\n",
      ),
    });

    const { json } = await lint(cwd);

    assert.deepEqual(
      json.findings.map((f) => [f.rule, f.file, f.line, f.link, f.message]),
      [
        [
          "index-line",
          "index.md",
          11,
          "resources/gone.md",
          "The index lists resources/gone.md, which doesn't exist",
        ],
      ],
    );
  });

  test("a link in the index that can't be decoded is reported as a broken link", async () => {
    const files = consistentWiki();
    const cwd = await makeTestWiki({
      ...files,
      "index.md": `[Bad](areas/%zz.md)\n\n${files["index.md"]}`,
    });

    const { json } = await lint(cwd);

    assert.deepEqual(json.findings, [
      {
        rule: "relative-link",
        file: "index.md",
        line: 1,
        link: "areas/%zz.md",
        message: "The link is not valid percent-encoding",
      },
    ]);
  });
});

describe("wiki lint: uncaptured sources", () => {
  test("a source with front matter, a queue line and a source log entry is captured", async () => {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "raw/2026-12-04-queued.md": source,
      "index.md": consistentWiki()["index.md"].replace(
        "## Sources awaiting ingest\n",
        "## Sources awaiting ingest\n\n- [Queued](raw/2026-12-04-queued.md)\n",
      ),
      "log.md": [
        "# Research log",
        "",
        captureEntry(sourceName),
        "## [2026-12-04] source | Queued",
        "",
        "Research agent report saved to `raw/2026-12-04-queued.md`.",
        "",
      ].join("\n"),
    });

    assert.deepEqual(await found(cwd, "uncaptured-source"), []);
  });

  test("a source missing front matter, its queue line or its log entry is a job for capture", async () => {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "raw/2026-12-04-bare.md": "# Pasted, never captured\n",
      "raw/2026-12-04-unqueued.md": source,
      "raw/assets/figure.md": "Attachments are not sources.\n",
    });

    const findings = await found(cwd, "uncaptured-source");

    assert.deepEqual(
      findings.map((f) => [f.file, f.message]),
      [
        [
          "raw/2026-12-04-bare.md",
          'Not captured yet: it lacks valid source front matter, a line under "Sources awaiting ingest" in the index and a source log entry naming it. Capture it.',
        ],
        [
          "raw/2026-12-04-unqueued.md",
          'Not captured yet: it lacks a line under "Sources awaiting ingest" in the index and a source log entry naming it. Capture it.',
        ],
      ],
    );
  });

  test("only a queue line and a source log entry count as capture, not another index line or entry", async () => {
    const files = consistentWiki();
    const cwd = await makeTestWiki({
      ...files,
      "raw/2026-12-04-misfiled.md": source,
      "raw/2026-12-04-unlogged.md": source,
      "index.md": `${files["index.md"].replace(
        "## Resources\n",
        "## Resources\n\n- [Misfiled](raw/2026-12-04-misfiled.md)\n",
      )}\n- [Unlogged](raw/2026-12-04-unlogged.md)\n`,
      "log.md": [
        files["log.md"],
        captureEntry("2026-12-04-misfiled.md", "Misfiled"),
        "## [2026-12-04] query | Unlogged",
        "",
        "Read [it](raw/2026-12-04-unlogged.md).",
        "",
      ].join("\n"),
    });

    assert.deepEqual(
      (await found(cwd, "uncaptured-source")).map((f) => [f.file, f.message]),
      [
        [
          "raw/2026-12-04-misfiled.md",
          'Not captured yet: it lacks a line under "Sources awaiting ingest" in the index. Capture it.',
        ],
        [
          "raw/2026-12-04-unlogged.md",
          "Not captured yet: it lacks a source log entry naming it. Capture it.",
        ],
      ],
    );
  });

  test("a log entry names a source by a link written with percent-encoding", async () => {
    const files = consistentWiki();
    const cwd = await makeTestWiki({
      ...files,
      "raw/2026-12-04 spaced.md": source,
      "raw/2026-12-04 unlogged.md": source,
      "log.md": [
        files["log.md"],
        captureEntry("2026-12-04%20spaced.md", "Spaced"),
        "## [2026-12-04] ingest | Spaced",
        "",
        "Also read [another](raw/2026-12-04%20unlogged.md).",
        "",
        "- **Skipped**: [all of it](raw/2026-12-04%20spaced.md)",
        "",
      ].join("\n"),
    });

    const { json } = await lint(cwd);

    assert.deepEqual(
      json.findings.map((f) => [f.rule, f.file]),
      [["uncaptured-source", "raw/2026-12-04 unlogged.md"]],
    );
  });
});

describe("wiki lint: uningested sources", () => {
  test("a source cited by a page or skipped whole by a log entry is ingested", async () => {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "raw/2026-12-04-skipped.md": source,
      "log.md": [
        "# Research log",
        "",
        captureEntry(sourceName),
        captureEntry("2026-12-04-skipped.md", "Skipped"),
        "## [2026-12-04] ingest | Skipped",
        "",
        "- **Source**: [Skipped](raw/2026-12-04-skipped.md)",
        "- **Skipped**: [the whole source](raw/2026-12-04-skipped.md), no new material",
        "",
      ].join("\n"),
    });

    assert.deepEqual((await lint(cwd)).json, { findings: [] });
  });

  test("a captured source that no page cites and no log entry skips is reported", async () => {
    const files = consistentWiki();
    const cwd = await makeTestWiki({
      ...files,
      "raw/2026-12-04-queued.md": source,
      "index.md": files["index.md"].replace(
        "## Sources awaiting ingest\n",
        "## Sources awaiting ingest\n\n- [Queued](raw/2026-12-04-queued.md)\n",
      ),
      "log.md": [
        "# Research log",
        "",
        captureEntry(sourceName),
        captureEntry("2026-12-04-queued.md", "Queued"),
        "## [2026-12-04] ingest | Something else",
        "",
        "Compared with raw/2026-12-04-queued.md.",
        "",
        "- **Source**: [Queued](raw/2026-12-04-queued.md)",
        "- **Pages**: [LLM wiki](areas/llm-wiki.md) (updated)",
        "",
      ].join("\n"),
    });

    assert.deepEqual(
      (await found(cwd, "uningested-source")).map((f) => [f.file, f.message]),
      [
        [
          "raw/2026-12-04-queued.md",
          "Not ingested yet: no page lists it in raw and no log entry's Skipped bullet names it",
        ],
      ],
    );
  });
});

describe("wiki lint: log headings", () => {
  test("headings in the agreed format, with a known operation, pass", async () => {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "log.md": [
        "# Research log",
        "",
        captureEntry(sourceName),
        "## [2026-12-05] lint | Weekly lint",
        "",
        "```markdown",
        "## not a heading, inside a code block",
        "```",
        "",
      ].join("\n"),
    });

    assert.deepEqual(await found(cwd, "log-heading"), []);
  });

  test("headings in another format or with an unknown operation are reported", async () => {
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "log.md": [
        "# Research log",
        "",
        captureEntry(sourceName),
        "## 2026-12-05 lint | No brackets",
        "",
        "## [2026-12-05] tidy | Unknown operation",
        "",
        "## [2026-13-40] query | Impossible date",
        "",
        "## [2026-12-05] query |",
        "",
        "### [2026-12-05] lint | Wrong level",
        "",
        "# [2026-12-05] lint | Too high",
        "",
        "### Notes, not an entry",
        "",
        "## [2026-12-05] query |   ",
        "",
        "###  [2026-12-05] lint | Wrong level, two spaces",
        "",
      ].join("\n"),
    });

    const findings = await found(cwd, "log-heading");

    assert.deepEqual(
      findings.map((f) => f.line),
      [7, 9, 11, 13, 15, 17, 21, 23],
    );
    assert.equal(
      findings[6]?.message,
      '"## [2026-12-05] query |" isn\'t a log heading: write "## [YYYY-MM-DD] <operation> | <Title>", where the operation is one of source, ingest, query, lint, review, move, promote, so that `grep "^## \\[" docs/research/log.md | tail -5` lists the last five entries',
    );
  });

  test("a code block hides headings only until the fence that closes it", async () => {
    const blocks = {
      "closed by its own fence": ["```", "## hidden", "```"],
      "closed by a fence with spaces after it": ["```", "## hidden", "```  "],
      "closed by a longer fence": ["```", "## hidden", "````"],
      "holding a shorter fence": ["````", "```", "## hidden", "````"],
      "holding the other kind of fence": ["~~~", "```", "## hidden", "~~~"],
      "holding a fence with a language": ["```", "```js", "## hidden", "```"],
      "only code in a line": ["`raw/` holds sources"],
      "only a tilde": ["~50 pages"],
      "only a fence in a line": ["Wrap it in ``` fences"],
    };
    for (const [name, block] of Object.entries(blocks)) {
      const cwd = await makeTestWiki({
        ...consistentWiki(),
        "log.md": [...block, "## shown", ""].join("\n"),
      });
      assert.deepEqual(
        (await found(cwd, "log-heading")).map((f) => f.line),
        [block.length + 1],
        name,
      );
    }
  });
});

describe("wiki lint --fix", () => {
  test("adds missing index lines under the page's folder and repairs links with exactly one match", async () => {
    const files = consistentWiki();
    const cwd = await makeTestWiki({
      ...files,
      "areas/llm-wiki.md": page({
        body: [
          "# LLM wiki",
          "",
          "What it is. See [PARA](para.md#para), [ambiguous](dup.md),",
          "[missing](nowhere.md) and ![a figure](figure.png).",
          "",
        ].join("\n"),
      }),
      "resources/para.md": page({
        body: "# PARA\n\nFiling by actionability. Projects first.\n",
      }),
      "resources/dup.md": page({ body: "# Dup\n\nOne.\n" }),
      "archives/dup.md": page({
        archived: "2026-12-04",
        body: "# Dup\n\nTwo.\n",
      }),
      "raw/assets/figure.png": "png",
      "index.md": files["index.md"].replace(
        "- [LLM wiki](areas/llm-wiki.md)",
        "- [LLM wiki](llm-wiki.md)",
      ),
    });

    const { exitCode, json } = await lint(cwd, "--fix");

    assert.deepEqual(
      json.fixed?.map((f) => [f.rule, f.file, f.line]),
      [
        ["relative-link", "areas/llm-wiki.md", 16],
        ["relative-link", "areas/llm-wiki.md", 17],
        ["index-line", "index.md", 7],
        ["orphan", "areas/llm-wiki.md", undefined],
        ["orphan", "resources/dup.md", undefined],
        ["orphan", "resources/para.md", undefined],
        ["orphan", "archives/dup.md", undefined],
      ],
    );
    assert.deepEqual(
      json.findings.map((f) => [f.rule, f.file, f.link]),
      [
        ["relative-link", "areas/llm-wiki.md", "dup.md"],
        ["relative-link", "areas/llm-wiki.md", "nowhere.md"],
      ],
    );
    assert.equal(exitCode, 1);

    const pageText = await wiki(cwd, "areas/llm-wiki.md");
    assert.match(pageText, /\[PARA\]\(\.\.\/resources\/para\.md#para\)/);
    assert.match(pageText, /\[ambiguous\]\(dup\.md\)/);
    assert.match(pageText, /!\[a figure\]\(\.\.\/raw\/assets\/figure\.png\)/);

    assert.equal(
      await wiki(cwd, "index.md"),
      [
        "# Research index",
        "",
        "## Projects",
        "",
        "## Areas",
        "",
        "- [LLM wiki](areas/llm-wiki.md): What it is. (concept)",
        "",
        "## Resources",
        "",
        "- [Dup](resources/dup.md): One. (concept)",
        "- [PARA](resources/para.md): Filing by actionability. (concept)",
        "",
        "## Archives",
        "",
        "- [Dup](archives/dup.md): Two. (concept)",
        "",
        "## Sources awaiting ingest",
        "",
      ].join("\n"),
    );
  });

  test("starts a missing index, escaping what would read as Markdown in a page's text", async () => {
    const cwd = await makeTestWiki({
      "areas/links.md": page({
        body: "# The `[x]` form\n\nWrite `[x](y.md)` or `<a>`. More detail.\n",
      }),
      "areas/no-lead.md": page({ body: "# No lead\n" }),
    });

    await lint(cwd, "--fix");

    assert.equal(
      await wiki(cwd, "index.md"),
      [
        "# Research index",
        "",
        "## Areas",
        "",
        "- [The \\[x\\] form](areas/links.md): Write \\[x\\](y.md) or \\<a>. (concept)",
        "- [No lead](areas/no-lead.md) (concept)",
        "",
      ].join("\n"),
    );
  });

  test("repairs a broken link to the index it starts, in the same run", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": page({ body: "# A\n\nSee [the index](index.md).\n" }),
    });

    const { json } = await lint(cwd, "--fix");

    assert.match(
      await wiki(cwd, "areas/a.md"),
      /\[the index\]\(\.\.\/index\.md\)/,
    );
    assert.deepEqual(
      json.findings.filter((f) => f.rule === "relative-link"),
      [],
    );
  });

  test("writes a page's summary on one line, with single spaces", async () => {
    const cwd = await makeTestWiki({
      "areas/spaced.md": page({
        body: "# Spaced\n\n![](https://example.com/a.png) Two  spaces\nand a wrap. More.\n",
      }),
    });

    await lint(cwd, "--fix");

    assert.match(
      await wiki(cwd, "index.md"),
      /^- \[Spaced\]\(areas\/spaced\.md\): Two spaces and a wrap\. \(concept\)$/m,
    );
  });

  test("repairs a link that follows text beyond ASCII", async () => {
    const files = consistentWiki();
    const body = (url: string) =>
      page({ body: `# LLM wiki\n\nNaïve café — see [PARA](${url}).\n` });
    const cwd = await makeTestWiki({
      ...files,
      "areas/llm-wiki.md": body("para.md"),
      "resources/para.md": page({ body: "# PARA\n" }),
    });

    await lint(cwd, "--fix");

    assert.equal(
      await wiki(cwd, "areas/llm-wiki.md"),
      body("../resources/para.md"),
    );
  });

  test("repairs identical links on one line, and leaves one written with escapes", async () => {
    const body = (url: string) =>
      page({
        body: `# LLM wiki\n\n[Escaped](old\\_notes.md)\n\n[One](${url}) and [two](${url}).\n`,
      });
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "areas/llm-wiki.md": body("old_notes.md"),
      "resources/old_notes.md": page(),
    });

    const { json } = await lint(cwd, "--fix");

    assert.equal(
      await wiki(cwd, "areas/llm-wiki.md"),
      body("../resources/old_notes.md"),
    );
    assert.deepEqual(
      json.fixed?.filter((f) => f.rule === "relative-link").map((f) => f.line),
      [18, 18],
    );
    assert.deepEqual(
      json.findings.map((f) => [f.rule, f.line]),
      [["relative-link", 16]],
    );
  });

  test("leaves a link whose percent-encoding can't be decoded", async () => {
    const text = page({ body: "# LLM wiki\n\n[Bad](b%E0.md)\n" });
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "areas/llm-wiki.md": text,
    });

    const { json } = await lint(cwd, "--fix");

    assert.deepEqual(json.fixed, []);
    assert.equal(await wiki(cwd, "areas/llm-wiki.md"), text);
  });

  test("never repairs a link to a file in a hidden folder, such as Obsidian's trash", async () => {
    const text = page({ body: "# LLM wiki\n\n[Gone](gone.md)\n" });
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "areas/llm-wiki.md": text,
      ".trash/gone.md": page(),
    });

    const { json } = await lint(cwd, "--fix");

    assert.deepEqual(json.fixed, []);
    assert.equal(await wiki(cwd, "areas/llm-wiki.md"), text);
  });

  test("leaves committed docs outside the wiki alone", async () => {
    const doc = "# R\n\n[LLM wiki](../research/resources/llm-wiki.md)\n";
    const cwd = await makeTestWiki({
      ...consistentWiki(),
      "../requirements/r.md": doc,
    });

    const { json } = await lint(cwd, "--fix");

    assert.deepEqual(json.fixed, []);
    assert.deepEqual(
      json.findings.map((f) => f.rule),
      ["committed-link"],
    );
    assert.equal(await wiki(cwd, "../requirements/r.md"), doc);
  });

  test("lists a page by its file name when it has no title, and without a kind when it has none that is text", async () => {
    const cwd = await makeTestWiki({
      "areas/bare.md": "## A section\n\nNo full stop\n",
      "areas/list-kind.md": markdown("kind: [concept]", "# List kind\n"),
      "areas/no-kind.md": markdown("type: wiki", "# No kind\n"),
      "areas/scalar.md": markdown("just text", "# Scalar\n"),
    });

    await lint(cwd, "--fix");

    assert.equal(
      await wiki(cwd, "index.md"),
      [
        "# Research index",
        "",
        "## Areas",
        "",
        "- [bare](areas/bare.md): No full stop",
        "- [List kind](areas/list-kind.md)",
        "- [No kind](areas/no-kind.md)",
        "- [Scalar](areas/scalar.md)",
        "",
      ].join("\n"),
    );
  });

  test("keeps headings and lines apart in an index with no blank line between headings or final newline", async () => {
    const cwd = await makeTestWiki({
      "areas/a.md": "# A\n",
      "resources/b.md": "# B\n",
      "index.md": "# Research index\n\n## Areas\n## Archives",
    });

    await lint(cwd, "--fix");

    assert.equal(
      await wiki(cwd, "index.md"),
      "# Research index\n\n## Areas\n\n- [A](areas/a.md)\n\n## Archives\n\n## Resources\n\n- [B](resources/b.md)\n",
    );
  });

  test("starts no index when no page needs a line in it", async () => {
    const cwd = await makeTestWiki({ "raw/2026-12-04-x.md": "# X\n" });

    await lint(cwd, "--fix");

    await assert.rejects(wiki(cwd, "index.md"), { code: "ENOENT" });
  });

  test("leaves the log and archived pages alone and reports what it can't fix", async () => {
    const files = consistentWiki();
    const log = `${files["log.md"]}\n## [2026-12-05] lint | Broken\n\n- **Pages**: [LLM wiki](llm-wiki.md) (updated)\n`;
    const archived = page({
      archived: "2026-12-04",
      body: "# Old\n\nOnce. See [LLM wiki](llm-wiki.md).\n",
    });
    const cwd = await makeTestWiki({
      ...files,
      "log.md": log,
      "archives/old.md": archived,
      "index.md": files["index.md"].replace(
        "## Archives\n",
        "## Archives\n\n- [Old](archives/old.md): Once. (concept)\n",
      ),
    });

    const { exitCode, json } = await lint(cwd, "--fix");

    assert.deepEqual(json.fixed, []);
    assert.deepEqual(
      json.findings.map((f) => [f.rule, f.file]),
      [
        ["relative-link", "archives/old.md"],
        ["relative-link", "log.md"],
      ],
    );
    assert.equal(exitCode, 1);
    assert.equal(await wiki(cwd, "log.md"), log);
    assert.equal(await wiki(cwd, "archives/old.md"), archived);
  });

  test("a clean wiki needs no fixes and exits zero", async () => {
    const cwd = await makeTestWiki(consistentWiki());

    const { exitCode, json } = await lint(cwd, "--fix");

    assert.deepEqual(json, { fixed: [], findings: [] });
    assert.equal(exitCode, 0);
  });
});

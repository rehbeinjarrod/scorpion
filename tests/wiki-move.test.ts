import assert from "node:assert/strict";
import { chmod, readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { runWiki } from "../src/wiki/cli.ts";
import type { Finding } from "../src/wiki/findings.ts";
import { makeTestWiki, markdown, readTree } from "./helpers/test-wiki.ts";

const date = "2026-12-04";
const moveDate = "2026-12-10";

/** A page with valid front matter, compiled from the one test source. */
function page(body: string, extra = "", raw = "../raw/2026-12-04-llm-wiki.md") {
  return markdown(
    `
type: wiki
kind: concept
status: current
date: ${date}
updated: ${date}
sources:
  - https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
raw: [${raw}]
tags: []
${extra}
`,
    body,
  );
}

const source = markdown(`
type: report
captured: ${date}
agent: research
tags: []
`);

/** The moved page: outbound links to a sibling, a resource, its source and the web. */
const llmWikiBody = `# LLM wiki

An agent keeps a wiki of pages compiled from sources. It links to [Other notes](other.md), to [the notes][notes] and to [its source](../raw/2026-12-04-llm-wiki.md).

See [Karpathy's gist](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f) and [its sources](#sources).

[notes]: ../resources/notes.md#notes

## Sources

The sources are listed above.
`;

const otherBody = `# Other notes

Other notes link in with an anchor: [LLM wiki](llm-wiki.md#sources).
`;

const notesBody = `# Notes

Notes link in *twice*: [the wiki](../areas/llm-wiki.md) and ![a picture](../areas/llm-wiki.md "Title").
`;

function index(sections: Record<string, string[]>): string {
  const names = ["Projects", "Areas", "Resources", "Archives"];
  const lines = ["# Research index", ""];
  for (const name of [...names, "Sources awaiting ingest"]) {
    lines.push(`## ${name}`, "");
    const items = sections[name] ?? [];
    if (items.length > 0) lines.push(...items, "");
  }
  return lines.join("\n");
}

const log = `# Research log

## [${date}] source | LLM wiki

- **Source**: [LLM wiki](raw/2026-12-04-llm-wiki.md)

## [${date}] ingest | LLM wiki

- **Source**: [LLM wiki](raw/2026-12-04-llm-wiki.md)
- **Pages**:
  - [LLM wiki](areas/llm-wiki.md) (new)
`;

/** A consistent wiki with an area page that has inbound and outbound links. */
function areaWiki(): Record<string, string> {
  return {
    "raw/2026-12-04-llm-wiki.md": source,
    "areas/llm-wiki.md": page(llmWikiBody),
    "areas/other.md": page(otherBody),
    "resources/notes.md": page(notesBody),
    "index.md": index({
      Areas: [
        "- [LLM wiki](areas/llm-wiki.md): An agent keeps a wiki of pages compiled from sources. (concept)",
        "- [Other notes](areas/other.md): Other notes link in with an anchor: LLM wiki. (concept)",
      ],
      Resources: [
        "- [Notes](resources/notes.md): Notes link in twice: the wiki and a picture. (concept)",
      ],
    }),
    "log.md": log,
  };
}

async function move(cwd: string, ...args: string[]) {
  return runWiki({ args: ["move", ...args, "--date", moveDate], cwd });
}

async function lintFindings(cwd: string): Promise<Finding[]> {
  const result = await runWiki({ args: ["lint"], cwd });
  return (JSON.parse(result.stdout) as { findings: Finding[] }).findings;
}

function read(cwd: string, path: string): Promise<string> {
  return readFile(join(cwd, "docs", "research", path), "utf8");
}

describe("wiki move: dry run", () => {
  test("lists every file and link that would change, and changes nothing", async () => {
    const cwd = await makeTestWiki(areaWiki());
    assert.deepEqual(await lintFindings(cwd), []);
    const before = await readTree(cwd);

    const result = await move(cwd, "areas/llm-wiki.md", "archives");

    assert.equal(result.stderr, "");
    assert.equal(result.exitCode, 0);
    assert.deepEqual(JSON.parse(result.stdout), {
      applied: false,
      from: "areas/llm-wiki.md",
      to: "archives/llm-wiki.md",
      files: [
        {
          file: "areas/llm-wiki.md",
          movesTo: "archives/llm-wiki.md",
          changes: [
            {
              change: "link",
              line: 15,
              from: "other.md",
              to: "../areas/other.md",
            },
            { change: "archived", from: null, to: moveDate },
          ],
        },
        {
          file: "areas/other.md",
          changes: [
            {
              change: "link",
              line: 15,
              from: "llm-wiki.md#sources",
              to: "../archives/llm-wiki.md#sources",
            },
          ],
        },
        {
          file: "resources/notes.md",
          changes: [
            {
              change: "link",
              line: 15,
              from: "../areas/llm-wiki.md",
              to: "../archives/llm-wiki.md",
            },
            {
              change: "link",
              line: 15,
              from: "../areas/llm-wiki.md",
              to: "../archives/llm-wiki.md",
            },
          ],
        },
        {
          file: "index.md",
          changes: [
            {
              change: "link",
              line: 7,
              from: "areas/llm-wiki.md",
              to: "archives/llm-wiki.md",
            },
            { change: "index-section", line: 7, from: "Areas", to: "Archives" },
          ],
        },
        {
          file: "log.md",
          changes: [
            {
              change: "link",
              line: 11,
              from: "areas/llm-wiki.md",
              to: "archives/llm-wiki.md",
            },
            {
              change: "log-entry",
              heading: `## [${moveDate}] move | LLM wiki`,
            },
          ],
        },
      ],
    });
    assert.deepEqual(await readTree(cwd), before);
  });
});

describe("wiki move: --apply", () => {
  test("moves a page into the archive, rewriting links in place, and lint stays clean", async () => {
    const cwd = await makeTestWiki(areaWiki());

    const result = await move(cwd, "areas/llm-wiki.md", "archives", "--apply");

    assert.equal(result.stderr, "");
    assert.equal(result.exitCode, 0);
    assert.equal(JSON.parse(result.stdout).applied, true);
    const files = await readTree(cwd);
    assert.equal(files["docs/research/areas/llm-wiki.md"], undefined);

    assert.equal(
      await read(cwd, "archives/llm-wiki.md"),
      page(
        llmWikiBody.replace("](other.md)", "](../areas/other.md)"),
        `archived: ${moveDate}`,
      ),
    );
    assert.equal(
      await read(cwd, "areas/other.md"),
      page(
        otherBody.replace(
          "](llm-wiki.md#sources)",
          "](../archives/llm-wiki.md#sources)",
        ),
      ),
    );
    assert.equal(
      await read(cwd, "resources/notes.md"),
      page(
        notesBody.replaceAll("../areas/llm-wiki.md", "../archives/llm-wiki.md"),
      ),
    );
    assert.equal(
      await read(cwd, "index.md"),
      index({
        Areas: [
          "- [Other notes](areas/other.md): Other notes link in with an anchor: LLM wiki. (concept)",
        ],
        Resources: [
          "- [Notes](resources/notes.md): Notes link in twice: the wiki and a picture. (concept)",
        ],
        Archives: [
          "- [LLM wiki](archives/llm-wiki.md): An agent keeps a wiki of pages compiled from sources. (concept)",
        ],
      }),
    );
    assert.equal(
      await read(cwd, "log.md"),
      `${log.replace("](areas/llm-wiki.md)", "](archives/llm-wiki.md)")}
## [${moveDate}] move | LLM wiki

Moved \`areas/llm-wiki.md\` to \`archives/llm-wiki.md\`.

- **Pages**:
  - [LLM wiki](archives/llm-wiki.md) (updated)
  - [Other notes](areas/other.md) (updated)
  - [Notes](resources/notes.md) (updated)
`,
    );
    assert.deepEqual(await lintFindings(cwd), []);
  });

  test("moves a page back out of the archive and clears its archive date", async () => {
    const cwd = await makeTestWiki(areaWiki());
    await move(cwd, "areas/llm-wiki.md", "archives", "--apply");

    const result = await move(
      cwd,
      "archives/llm-wiki.md",
      "resources",
      "--apply",
    );

    assert.equal(result.stderr, "");
    assert.equal(result.exitCode, 0);
    assert.equal(
      await read(cwd, "resources/llm-wiki.md"),
      // The notes are beside the page now, so the link to them is shorter.
      page(
        llmWikiBody
          .replace("](other.md)", "](../areas/other.md)")
          .replace("../resources/notes.md", "notes.md"),
      ),
    );
    assert.equal(
      await read(cwd, "resources/notes.md"),
      page(notesBody.replaceAll("../areas/llm-wiki.md", "llm-wiki.md")),
    );
    assert.equal(
      await read(cwd, "index.md"),
      index({
        Areas: [
          "- [Other notes](areas/other.md): Other notes link in with an anchor: LLM wiki. (concept)",
        ],
        Resources: [
          "- [Notes](resources/notes.md): Notes link in twice: the wiki and a picture. (concept)",
          "- [LLM wiki](resources/llm-wiki.md): An agent keeps a wiki of pages compiled from sources. (concept)",
        ],
      }),
    );
    assert.match(
      await read(cwd, "log.md"),
      /## \[2026-12-10\] move \| LLM wiki\n\nMoved `archives\/llm-wiki\.md` to `resources\/llm-wiki\.md`\.\n/,
    );
    assert.deepEqual(await lintFindings(cwd), []);
  });

  test("rewrites a moved page's raw paths when its depth changes", async () => {
    const wiki = areaWiki();
    wiki["areas/llm/nested.md"] = page(
      "# Nested\n\nA nested page.\n",
      "",
      "../../raw/2026-12-04-llm-wiki.md",
    );
    wiki["index.md"] = (wiki["index.md"] ?? "").replace(
      "\n## Resources",
      "- [Nested](areas/llm/nested.md): A nested page. (concept)\n\n## Resources",
    );
    const cwd = await makeTestWiki(wiki);
    assert.deepEqual(await lintFindings(cwd), []);

    const result = await move(
      cwd,
      "areas/llm/nested.md",
      "resources",
      "--apply",
    );

    assert.equal(result.stderr, "");
    assert.equal(result.exitCode, 0);
    assert.equal(
      await read(cwd, "resources/nested.md"),
      page("# Nested\n\nA nested page.\n"),
    );
    assert.deepEqual(await lintFindings(cwd), []);
  });
});

describe("wiki move: edge cases", () => {
  test("leaves links that still work as written, apart from a detour into the page's new folder", async () => {
    const body = (detour: string) => `# LLM wiki

[Detour](${detour}), [itself](./llm-wiki.md), [its folder](../archives/) and [escaped](../archives/old\\_notes.md).
`;
    const other = page("# Other\n\n[Notes](../areas/notes.md)\n");
    const cwd = await makeTestWiki({
      "areas/llm-wiki.md": page(body("../archives/old_notes.md")),
      "areas/other.md": other,
      "areas/notes.md": page("# Notes\n"),
      "archives/old_notes.md": page("# Old notes\n", `archived: ${date}`),
    });

    const result = await move(cwd, "areas/llm-wiki.md", "archives", "--apply");

    assert.equal(result.stderr, "");
    assert.equal(
      await read(cwd, "archives/llm-wiki.md"),
      page(body("old_notes.md"), `archived: ${moveDate}`),
    );
    assert.equal(await read(cwd, "areas/other.md"), other);
  });

  test("rewrites only a link's URL, not the same text elsewhere", async () => {
    const body = (url: string) => `# LLM wiki

Read other.md: [other.md](${url}), ![other.md](${url}), [![a picture](${url})](${url}) and [the notes][see other.md].

[see other.md]: ${url}
`;
    const cwd = await makeTestWiki({
      "areas/llm-wiki.md": page(body("other.md")),
      "areas/other.md": page("# Other\n"),
    });

    const result = await move(cwd, "areas/llm-wiki.md", "archives", "--apply");

    assert.equal(result.stderr, "");
    assert.equal(
      await read(cwd, "archives/llm-wiki.md"),
      page(body("../areas/other.md"), `archived: ${moveDate}`),
    );
  });

  test("adds an index line when the index doesn't list the page", async () => {
    const wiki = areaWiki();
    wiki["index.md"] = (wiki["index.md"] ?? "").replace(
      /- \[LLM wiki\].*\n/,
      "",
    );
    const cwd = await makeTestWiki(wiki);

    const result = await move(cwd, "areas/llm-wiki.md", "archives", "--apply");

    assert.equal(result.exitCode, 0, result.stderr);
    const indexChanges = JSON.parse(result.stdout).files.find(
      (f: { file: string }) => f.file === "index.md",
    ).changes;
    assert.deepEqual(indexChanges, [
      {
        change: "index-line",
        text: "- [LLM wiki](archives/llm-wiki.md): An agent keeps a wiki of pages compiled from sources. (concept)",
      },
    ]);
    assert.deepEqual(await lintFindings(cwd), []);
  });

  test("clears an archive date that isn't the last front matter line", async () => {
    const wiki = areaWiki();
    wiki["archives/old.md"] = markdown(
      `
type: wiki
kind: concept
status: current
date: ${date}
updated: ${date}
archived: ${date} # when it went
sources: []
raw: [../raw/2026-12-04-llm-wiki.md]
tags: []
`,
      "# Old\n\nAn old page.\n",
    );
    wiki["index.md"] = (wiki["index.md"] ?? "").replace(
      "## Archives\n",
      "## Archives\n\n- [Old](archives/old.md): An old page. (concept)\n",
    );
    const cwd = await makeTestWiki(wiki);
    assert.deepEqual(await lintFindings(cwd), []);

    const result = await move(cwd, "archives/old.md", "areas", "--apply");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.doesNotMatch(
      await read(cwd, "areas/old.md"),
      /archived|when it went/,
    );
    assert.match(
      await read(cwd, "areas/old.md"),
      /updated: 2026-12-04\nsources: \[\]\n/,
    );
    assert.deepEqual(await lintFindings(cwd), []);
  });
});

describe("wiki move: review fixes", () => {
  test("moves only the page's own index line, not a line that mentions it", async () => {
    const wiki = areaWiki();
    wiki["index.md"] = (wiki["index.md"] ?? "").replace(
      "Other notes link in with an anchor: LLM wiki. (concept)",
      "Other notes link in with an anchor: [LLM wiki](areas/llm-wiki.md). (concept)",
    );
    const cwd = await makeTestWiki(wiki);

    const result = await move(cwd, "areas/llm-wiki.md", "archives", "--apply");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.match(
      await read(cwd, "index.md"),
      /## Areas\n\n- \[Other notes\]\(areas\/other\.md\): Other notes link in with an anchor: \[LLM wiki\]\(archives\/llm-wiki\.md\)\. \(concept\)\n/,
    );
  });

  test("keeps CRLF line endings when clearing the archive date and logging", async () => {
    const crlf = (text: string) => text.replaceAll("\n", "\r\n");
    const wiki = areaWiki();
    wiki["archives/old.md"] = crlf(
      page("# Old\n\nAn old page.\n", `archived: ${date}`),
    );
    wiki["index.md"] = (wiki["index.md"] ?? "").replace(
      "## Archives\n",
      "## Archives\n\n- [Old](archives/old.md): An old page. (concept)\n",
    );
    wiki["log.md"] = crlf(log);
    const cwd = await makeTestWiki(wiki);

    const result = await move(cwd, "archives/old.md", "areas", "--apply");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.equal(
      await read(cwd, "areas/old.md"),
      crlf(page("# Old\n\nAn old page.\n")),
    );
    assert.doesNotMatch(await read(cwd, "log.md"), /[^\r]\n/);
  });

  test("changes nothing when a file can't be written", {
    skip: process.getuid?.() === 0 && "root can write read-only files",
  }, async () => {
    const cwd = await makeTestWiki(areaWiki());
    const index = join(cwd, "docs", "research", "index.md");
    await chmod(index, 0o444);
    const before = await readTree(cwd);

    const result = await move(cwd, "areas/llm-wiki.md", "archives", "--apply");

    await chmod(index, 0o644);
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /Nothing was moved/);
    assert.deepEqual(await readTree(cwd), before);
  });
});

describe("wiki move: refusals", () => {
  test("rejects a folder that isn't a PARA folder", async () => {
    const cwd = await makeTestWiki(areaWiki());

    const result = await move(cwd, "areas/llm-wiki.md", "raw");

    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /projects, areas, resources or archives/);
  });

  test("rejects a page that doesn't exist", async () => {
    const cwd = await makeTestWiki(areaWiki());

    const result = await move(cwd, "areas/missing.md", "archives");

    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /No page at areas\/missing\.md/);
  });

  test("rejects a move into the folder the page is already in", async () => {
    const cwd = await makeTestWiki(areaWiki());

    const result = await move(cwd, "areas/llm-wiki.md", "areas");

    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /already in areas/);
  });

  test("rejects a move that must rewrite a link written with escapes, and changes nothing", async () => {
    // In the second case, the URL also follows the escaped link, unescaped.
    for (const rest of ["", " [Again](old_notes.md)."]) {
      const cwd = await makeTestWiki({
        "areas/llm-wiki.md": page(
          `# LLM wiki\n\n[Escaped](old\\_notes.md).${rest}\n`,
        ),
        "areas/old_notes.md": page("# Old notes\n"),
      });
      const before = await readTree(cwd);

      const result = await move(
        cwd,
        "areas/llm-wiki.md",
        "archives",
        "--apply",
      );

      assert.equal(result.exitCode, 1);
      assert.match(
        result.stderr,
        /Can't rewrite the link "old_notes\.md" on line 15 of /,
      );
      assert.deepEqual(await readTree(cwd), before);
    }
  });

  test("rejects a move onto an existing page, and changes nothing", async () => {
    const wiki = areaWiki();
    wiki["archives/llm-wiki.md"] = page("# Old\n\nOld.\n", `archived: ${date}`);
    const cwd = await makeTestWiki(wiki);
    const before = await readTree(cwd);

    const result = await move(cwd, "areas/llm-wiki.md", "archives", "--apply");

    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /archives\/llm-wiki\.md already exists/);
    assert.deepEqual(await readTree(cwd), before);
  });
});

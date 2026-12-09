import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { runWiki } from "../src/wiki/cli.ts";
import type { PrintedFinding } from "./helpers/printed-finding.ts";
import { makeTestWiki, markdown } from "./helpers/test-wiki.ts";

const sourceName = "2026-12-04-obsidian-anchors.md";
const primarySource =
  "https://github.com/obsidianmd/obsidian-api/blob/master/obsidian.d.ts";

const source = markdown(
  `
type: report
captured: 2026-12-04
agent: research
tags: []
`,
  "# Obsidian anchors\n\nObsidian matches a heading link after stripHeading.\n",
);

/** A project page whose finding was promoted to the given committed doc. */
function promotedPage(promotedTo: string): string {
  return markdown(
    `
type: wiki
kind: concept
status: current
date: 2026-12-04
updated: 2026-12-04
sources:
  - ${primarySource}
raw:
  - ../raw/${sourceName}
goal: ${promotedTo}
promoted-to:
  - ${promotedTo}
tags: []
`,
    `# Obsidian anchors\n\nObsidian matches a heading link after stripHeading ([obsidian.d.ts](${primarySource})).\n`,
  );
}

/** A committed requirement whose Sources section holds `sources`. */
function requirement(sources: string): string {
  return markdown(
    `
type: requirement
status: draft
date: 2026-12-04
tags: [requirement]
`,
    `# Heading links work in Obsidian\n\n## Sources\n\n${sources}\n`,
  );
}

/**
 * The wiki and repo as a promote leaves them: the page records the committed
 * doc in `promoted-to`, the log ends with a `promote` entry linking both, and
 * the committed requirement cites the primary source.
 */
function promotedWiki(requirementSources: string) {
  return {
    [`raw/${sourceName}`]: source,
    "projects/obsidian-anchors.md": promotedPage(
      "../../requirements/obsidian-heading-links.md",
    ),
    "index.md": [
      "# Research index",
      "",
      "## Projects",
      "",
      "- [Obsidian anchors](projects/obsidian-anchors.md): How Obsidian matches heading links. (concept)",
      "",
      "## Areas",
      "",
      "## Resources",
      "",
      "## Archives",
      "",
      "## Sources awaiting ingest",
      "",
    ].join("\n"),
    "log.md": [
      "# Research log",
      "",
      "## [2026-12-04] source | Obsidian anchors",
      "",
      `- **Source**: [Obsidian anchors](raw/${sourceName})`,
      "",
      "## [2026-12-04] ingest | Obsidian anchors",
      "",
      "Sorted as new. Watched by the operator.",
      "",
      `- **Source**: [Obsidian anchors](raw/${sourceName})`,
      "- **Pages**: [Obsidian anchors](projects/obsidian-anchors.md) (new)",
      "",
      "## [2026-12-04] promote | Heading links work in Obsidian",
      "",
      "Promoted to [Heading links work in Obsidian](../requirements/obsidian-heading-links.md), a new requirement.",
      "",
      "- **Pages**: [Obsidian anchors](projects/obsidian-anchors.md) (updated)",
      "",
    ].join("\n"),
    "../requirements/obsidian-heading-links.md":
      requirement(requirementSources),
  };
}

async function lint(cwd: string) {
  const result = await runWiki({ args: ["lint"], cwd });
  const report: { findings: PrintedFinding[] } = JSON.parse(result.stdout);
  return { exitCode: result.exitCode, findings: report.findings };
}

describe("wiki lint: after a promote", () => {
  test("a committed doc citing the primary source, a promoted-to page and a promote entry pass", async () => {
    const cwd = await makeTestWiki(
      promotedWiki(
        `- Obsidian strips punctuation from both sides before comparing ([obsidian.d.ts](${primarySource})).`,
      ),
    );

    const { exitCode, findings } = await lint(cwd);

    assert.deepEqual(findings, []);
    assert.equal(exitCode, 0);
  });

  test("a committed doc that links back into the wiki is reported", async () => {
    const cwd = await makeTestWiki(
      promotedWiki(
        "- See [the research](../research/projects/obsidian-anchors.md).",
      ),
    );

    const { exitCode, findings } = await lint(cwd);

    assert.equal(exitCode, 1);
    assert.deepEqual(
      findings.map((f) => [f.rule, f.file, f.link]),
      [
        [
          "committed-link",
          "../requirements/obsidian-heading-links.md",
          "../research/projects/obsidian-anchors.md",
        ],
      ],
    );
  });

  test("archiving the promoted project keeps its promoted-to path and lint clean", async () => {
    const cwd = await makeTestWiki(
      promotedWiki(`- [obsidian.d.ts](${primarySource})`),
    );

    const moved = await runWiki({
      args: [
        "move",
        "projects/obsidian-anchors.md",
        "archives",
        "--apply",
        "--date",
        "2026-12-04",
      ],
      cwd,
    });
    const archived = await readFile(
      join(cwd, "docs/research/archives/obsidian-anchors.md"),
      "utf8",
    );
    const { findings } = await lint(cwd);

    assert.equal(moved.exitCode, 0, moved.stderr);
    assert.match(
      archived,
      /promoted-to:\n {2}- \.\.\/\.\.\/requirements\/obsidian-heading-links\.md\n/,
    );
    assert.deepEqual(findings, []);
  });
});

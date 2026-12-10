import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { runWiki } from "../src/wiki/cli.ts";
import type { PrintedFinding } from "./helpers/printed-finding.ts";
import { makeTestWiki, markdown } from "./helpers/test-wiki.ts";

function page(body: string): string {
  return markdown(
    `
type: wiki
kind: concept
status: current
date: 2026-12-04
updated: 2026-12-04
sources:
  - https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f
raw:
  - ../raw/2026-12-04-llm-wiki.md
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

async function findings(cwd: string, rule: string) {
  const result = await runWiki({ args: ["lint"], cwd });
  const all: PrintedFinding[] = JSON.parse(result.stdout).findings;
  return {
    exitCode: result.exitCode,
    all,
    found: all.filter((f) => f.rule === rule),
  };
}

const linkRules = new Set<string>([
  "relative-link",
  "anchor",
  "obsidian-anchor",
  "committed-link",
]);

async function linkRulesFound(cwd: string): Promise<string[]> {
  const result = await runWiki({ args: ["lint"], cwd });
  const all: PrintedFinding[] = JSON.parse(result.stdout).findings;
  return all.map((f) => f.rule).filter((rule) => linkRules.has(rule));
}

function where(found: PrintedFinding[]) {
  return found.map((f) => [f.file, f.line, f.link]);
}

describe("wiki lint: relative links", () => {
  test("links that resolve to existing files pass", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "raw/assets/figure.png": "png",
      "areas/a.md": page(
        [
          "# A",
          "",
          "See [B](b.md), [the source](../raw/2026-12-04-llm-wiki.md),",
          "[an encoded path](../areas/b.md), ![a figure](../raw/assets/figure.png),",
          "[a reference][ref], [the web](https://example.com) and [mail](mailto:a@b.c).",
          "",
          "[ref]: ../resources/c.md",
          "",
        ].join("\n"),
      ),
      "areas/b.md": page("# B\n"),
      "resources/c.md": page("# C\n"),
      "index.md": "# Index\n\n## Areas\n\n- [A](areas/a.md)\n",
      "log.md": "# Log\n\n- **Pages**: [B](areas/b.md) (new)\n",
    });

    const { found } = await findings(cwd, "relative-link");

    assert.deepEqual(found, []);
  });

  test("a link to a missing file is reported with its line, and the exit is non-zero", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "areas/a.md": page(
        "# A\n\nSee [gone](gone.md).\n\n[ref]: ../raw/nope.md\n",
      ),
    });

    const { exitCode, found } = await findings(cwd, "relative-link");

    assert.equal(exitCode, 1);
    assert.deepEqual(where(found), [
      ["areas/a.md", 16, "gone.md"],
      ["areas/a.md", 18, "../raw/nope.md"],
    ]);
  });

  test("the index's line to a missing page is an index-line finding, not a relative-link one", async () => {
    const cwd = await makeTestWiki({
      "index.md": "# Index\n\n- [Missing](projects/missing.md)\n",
    });

    const { exitCode, all, found } = await findings(cwd, "index-line");

    assert.equal(exitCode, 1);
    assert.deepEqual(where(found), [["index.md", 3, "projects/missing.md"]]);
    assert.ok(!all.some((f) => f.rule === "relative-link"));
  });

  test("percent-encoded paths are decoded before they are resolved", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "areas/two words.md": page("# Two\n"),
      "areas/a.md": page(
        "# A\n\n[ok](two%20words.md) and [bad](two%20wordz.md)\n",
      ),
    });

    const { found } = await findings(cwd, "relative-link");

    assert.deepEqual(
      found.map((f) => f.link),
      ["two%20wordz.md"],
    );
  });

  test("a link whose percent-encoding can't be decoded is reported", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "areas/a.md": page("# A\n\n[bad](b%E0.md)\n"),
    });

    const { found } = await findings(cwd, "relative-link");

    assert.deepEqual(
      found.map((f) => f.link),
      ["b%E0.md"],
    );
  });

  test("a link to a folder passes, even one named like a Markdown file", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "areas/a.md": page(
        "# A\n\n[dir](../resources/odd.md/#x) [up](../raw/)\n",
      ),
    });
    await mkdir(join(cwd, "docs/research/resources/odd.md"), {
      recursive: true,
    });

    assert.deepEqual(await linkRulesFound(cwd), []);
  });

  test("links inside sources are not checked, since sources never change", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": markdown(
        "type: report\ncaptured: 2026-12-04\nagent: research\ntags: []",
        "# Report\n\n[elsewhere](../../somewhere/else.md#nowhere)\n",
      ),
    });

    const { found } = await findings(cwd, "relative-link");

    assert.deepEqual(found, []);
  });
});

describe("wiki lint: anchors", () => {
  test("anchors that match a heading's GitHub slug pass", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "areas/a.md": page(
        "# A\n\n## notes\n\n## notes\n\nSee [b](b.md#overview), [here](#notes) and [again](#notes-1).\n",
      ),
      "areas/b.md": page("# B\n\n## overview\n"),
    });

    // `#notes-1` reaches the second heading on GitHub, though not in
    // Obsidian, which the obsidian-anchor rule reports.
    const { found } = await findings(cwd, "anchor");

    assert.deepEqual(found, []);
  });

  test("an anchor with no matching heading is reported", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "areas/a.md": page(
        "# A\n\n## notes\n\n[a](b.md#missing), [b](#Notes), [c](#notes-1)\n",
      ),
      "areas/b.md": page("# B\n"),
    });

    const { exitCode, found } = await findings(cwd, "anchor");

    assert.equal(exitCode, 1);
    assert.deepEqual(
      found.map((f) => f.link),
      ["b.md#missing", "#Notes", "#notes-1"],
    );
  });

  test("an anchor on a link to a missing file is reported only as a broken link", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "areas/a.md": page("# A\n\n[a](gone.md#x)\n"),
    });

    assert.deepEqual(await linkRulesFound(cwd), ["relative-link"]);
  });

  test("anchors into files that are not Markdown are not checked", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "raw/assets/data.csv": "a,b\n",
      "areas/a.md": page("# A\n\n[row](../raw/assets/data.csv#L2)\n"),
    });

    const { found } = await findings(cwd, "anchor");

    assert.deepEqual(found, []);
  });
});

describe("wiki lint: anchors that Obsidian resolves differently", () => {
  test("an anchor whose heading has the same GitHub and Obsidian anchor passes", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "areas/a.md": page(
        "# A\n\n## Summary\n\n## build_goals\n\n## Self-hosting\n\n[s](#summary) [g](b.md#build_goals) [h](#self-hosting)\n",
      ),
      "areas/b.md": page("# B\n\n## build_goals\n"),
    });

    const { found } = await findings(cwd, "obsidian-anchor");

    assert.deepEqual(found, []);
  });

  test("an anchor Obsidian can't resolve to the same heading is reported", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "areas/a.md": page(
        [
          "# A",
          "",
          "## Drafts and disputes",
          "",
          "## What's new?",
          "",
          "## notes",
          "",
          "## notes",
          "",
          "[d](#drafts-and-disputes) [w](#whats-new) [n](#notes-1)",
          "",
        ].join("\n"),
      ),
    });

    const { exitCode, found } = await findings(cwd, "obsidian-anchor");

    assert.equal(exitCode, 1);
    assert.deepEqual(
      found.map((f) => f.link),
      ["#drafts-and-disputes", "#whats-new", "#notes-1"],
    );
    assert.match(
      found[0]?.message ?? "",
      /; link a heading whose GitHub and Obsidian anchors are the same, such as a single word, or link the file and name the heading in words$/,
    );
  });
});

describe("wiki lint: committed docs that link into the wiki", () => {
  test("committed docs that link only to the wiki's rules file pass", async () => {
    const cwd = await makeTestWiki({
      "AGENTS.md": "# Rules\n",
      "../../AGENTS.md": "Read [the wiki's rules](docs/research/AGENTS.md).\n",
      "../requirements/r.md":
        "See [the rules](../research/AGENTS.md#query) and [the folder](../research/).\n",
    });

    const { exitCode, found } = await findings(cwd, "committed-link");

    assert.deepEqual(found, []);
    assert.equal(exitCode, 0);
  });

  test("a committed doc that links into the wiki is reported", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "../requirements/r.md":
        "# R\n\nFrom [the report](../research/raw/2026-12-04-llm-wiki.md).\n",
      "../../README.md": "[A page](docs/research/areas/gone.md)\n",
    });

    const { exitCode, found } = await findings(cwd, "committed-link");

    assert.equal(exitCode, 1);
    assert.deepEqual(where(found), [
      ["../requirements/r.md", 3, "../research/raw/2026-12-04-llm-wiki.md"],
      ["../../README.md", 1, "docs/research/areas/gone.md"],
    ]);
    assert.equal(
      found[0]?.message,
      "A committed doc links into the local-only research wiki; restate the finding and cite its primary source instead",
    );
  });

  test("in a git repo, only docs git tracks or would track are checked", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "../../.gitignore": "build/\n",
      "../../build/out.md":
        "[x](../docs/research/raw/2026-12-04-llm-wiki.md)\n",
      "../../notes.md": "[x](docs/research/raw/2026-12-04-llm-wiki.md)\n",
      "../../a-tracked.md": "[x](docs/research/raw/2026-12-04-llm-wiki.md)\n",
    });
    execFileSync("git", ["init", "--quiet"], { cwd });
    execFileSync("git", ["add", "a-tracked.md"], { cwd });

    const { found } = await findings(cwd, "committed-link");

    assert.deepEqual(
      found.map((f) => f.file),
      ["../../a-tracked.md", "../../notes.md"],
    );
  });

  test("in a git repo, a doc git lists whose folder is now a file is skipped", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "../../gone/doc.md": "[x](../docs/research/raw/2026-12-04-llm-wiki.md)\n",
      "../../a-tracked.md": "[x](docs/research/raw/2026-12-04-llm-wiki.md)\n",
    });
    execFileSync("git", ["init", "--quiet"], { cwd });
    execFileSync("git", ["add", "a-tracked.md", "gone/doc.md"], { cwd });
    await rm(join(cwd, "gone"), { recursive: true });
    await writeFile(join(cwd, "gone"), "");

    const { found } = await findings(cwd, "committed-link");

    assert.deepEqual(
      found.map((f) => f.file),
      ["../../a-tracked.md"],
    );
  });

  test("in a git repo, a doc git lists that can't be reached fails the lint", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
    });
    await symlink("loop.md", join(cwd, "loop.md"));
    execFileSync("git", ["init", "--quiet"], { cwd });
    execFileSync("git", ["add", "loop.md"], { cwd });

    await assert.rejects(runWiki({ args: ["lint"], cwd }), { code: "ELOOP" });
  });

  test("Markdown under node_modules and .git is not treated as committed docs", async () => {
    const cwd = await makeTestWiki({
      "raw/2026-12-04-llm-wiki.md": source,
      "../../node_modules/pkg/README.md":
        "[x](../../docs/research/raw/2026-12-04-llm-wiki.md)\n",
      "../../.git/info/notes.md":
        "[x](../../docs/research/raw/2026-12-04-llm-wiki.md)\n",
    });

    const { found } = await findings(cwd, "committed-link");

    assert.deepEqual(found, []);
  });

  test("committed docs' links to each other, and links that can't be decoded, aren't reported", async () => {
    const cwd = await makeTestWiki({
      "AGENTS.md": "# Rules\n",
      "../requirements/r.md":
        "[README](../../README.md), [bad](../research/%zz.md), [web](https://example.com)\n",
      "../../README.md": "[R](docs/requirements/r.md)\n",
    });

    const { exitCode, found } = await findings(cwd, "committed-link");

    assert.deepEqual(found, []);
    assert.equal(exitCode, 0);
  });
});

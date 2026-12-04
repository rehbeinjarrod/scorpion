import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { runWiki } from "../src/wiki/cli.ts";
import { makeTestWiki } from "./helpers/test-wiki.ts";
import {
  type ClippedPage,
  type ClipperTemplate,
  clip,
  importProblems,
} from "./helpers/web-clipper.ts";

const repo = new URL("../", import.meta.url);
const templatePath = "docs/templates/docs/research-clipping-clipper.json";
const dashboardPath = "docs/research/dashboard.base";
const corePluginsPath = "docs/.obsidian/core-plugins.json";

async function clipperTemplate(): Promise<ClipperTemplate> {
  return JSON.parse(await readFile(new URL(templatePath, repo), "utf8"));
}

const page: ClippedPage = {
  url: "https://obsidian.md/help/bases",
  title: "What's New: Bases, 1.9!",
  content: "# Bases\n\nBases turn notes into databases.\n",
  author: "Jane Doe, John Roe",
  published: "2026-11-02T09:30:00Z",
  now: "2026-12-04T10:15:00+00:00",
};

/** Clips `page` into a test wiki and lints it; returns the clip and its findings. */
async function clipIntoWiki(
  clipped: ClippedPage,
  sharedTypes: Record<string, string> = {},
) {
  const made = await clip(await clipperTemplate(), clipped, sharedTypes);
  // The vault is docs/, so a vault path under research/ is a wiki path.
  const wikiPath = made.path.replace(/^research\//, "");
  const cwd = await makeTestWiki({
    "index.md": "# Index\n\n## Sources awaiting ingest\n",
    "log.md": "# Log\n",
    [wikiPath]: made.text,
  });
  const result = await runWiki({ args: ["lint"], cwd });
  const findings = JSON.parse(result.stdout).findings as {
    rule: string;
    file: string;
    message: string;
  }[];
  return { made, findings };
}

describe("Web Clipper template", () => {
  test("Web Clipper's import accepts it", async () => {
    assert.deepEqual(importProblems(await clipperTemplate()), []);
  });

  test("a clip lands in the sources folder under a dated kebab-case name", async () => {
    const { path } = await clip(await clipperTemplate(), page);

    assert.equal(path, "research/raw/2026-12-04-what-s-new-bases-1-9.md");
  });

  test("with the template's own property types, a clip's front matter is valid source front matter, so lint has it awaiting capture", async () => {
    const { made, findings } = await clipIntoWiki(page);

    assert.deepEqual(
      findings.map((finding) => finding.rule),
      ["uncaptured-source"],
    );
    assert.doesNotMatch(findings[0]?.message ?? "", /front matter/);
    assert.match(
      made.text,
      /\n# Bases\n\nBases turn notes into databases\.\n?$/,
    );
  });

  test("a clip records the page's address, author and publication date", async () => {
    const { made } = await clipIntoWiki(page);
    const frontMatter = parse(made.text.split("---\n")[1] ?? "", {
      schema: "core",
    });

    assert.deepEqual(frontMatter, {
      type: "clipping",
      captured: "2026-12-04",
      url: "https://obsidian.md/help/bases",
      author: "Jane Doe, John Roe",
      published: "2026-11-02",
      tags: ["clipping"],
    });
  });

  test("a clip of a page with no author or date still awaits capture, which completes it", async () => {
    const { author, published, ...unattributed } = page;
    const { findings } = await clipIntoWiki(unattributed);

    // Web Clipper writes an empty value as `author:`, which capture removes.
    assert.deepEqual(
      findings.map((finding) => [finding.rule, finding.file]),
      [
        ["front-matter", "raw/2026-12-04-what-s-new-bases-1-9.md"],
        ["front-matter", "raw/2026-12-04-what-s-new-bases-1-9.md"],
        ["uncaptured-source", "raw/2026-12-04-what-s-new-bases-1-9.md"],
      ],
    );
  });

  test("a clip whose author Web Clipper types as a list still awaits capture, which joins it", async () => {
    // Web Clipper's own default template types `author` as multitext, and a
    // clip of a YouTube video made in Obsidian came out that way.
    const { made, findings } = await clipIntoWiki(page, {
      author: "multitext",
    });

    assert.match(made.text, /\nauthor:\n {2}- "Jane Doe"\n {2}- "John Roe"\n/);
    assert.deepEqual(
      findings.map((finding) => [finding.rule, finding.file]),
      [
        ["front-matter", "raw/2026-12-04-what-s-new-bases-1-9.md"],
        ["uncaptured-source", "raw/2026-12-04-what-s-new-bases-1-9.md"],
      ],
    );
  });
});

describe("research dashboard", () => {
  async function dashboard() {
    return parse(await readFile(new URL(dashboardPath, repo), "utf8")) as {
      filters: unknown;
      views: {
        type: string;
        name: string;
        filters?: unknown;
        groupBy?: { property: string };
      }[];
    };
  }

  /** Every filter statement in a Bases filter, however it is nested. */
  function statements(filter: unknown): string[] {
    if (typeof filter === "string") return [filter];
    if (Array.isArray(filter)) return filter.flatMap(statements);
    if (typeof filter === "object" && filter !== null) {
      return Object.values(filter).flatMap(statements);
    }
    return [];
  }

  test("it shows only the research wiki's pages", async () => {
    const filters = statements((await dashboard()).filters);

    assert.ok(filters.includes('file.inFolder("research")'));
    assert.ok(filters.includes('type == "wiki"'));
  });

  test("a view groups the pages by PARA folder", async () => {
    const { views } = await dashboard();

    assert.ok(views.some((view) => view.groupBy?.property === "file.folder"));
  });

  for (const status of ["draft", "disputed"]) {
    test(`a view lists the ${status} pages`, async () => {
      const { views } = await dashboard();

      assert.ok(
        views.some((view) =>
          statements(view.filters).includes(`status == "${status}"`),
        ),
      );
    });
  }

  test("git tracks it, as it does the wiki's rules file, and not the wiki's contents", () => {
    const ignored = (path: string) =>
      spawnSync("git", ["check-ignore", "--no-index", "--quiet", path], {
        cwd: fileURLToPath(repo),
      }).status === 0;

    assert.equal(ignored("docs/research/AGENTS.md"), false);
    assert.equal(ignored(dashboardPath), false);
    assert.equal(ignored("docs/research/index.md"), true);
    assert.equal(ignored("docs/research/raw/2026-12-04-x.md"), true);
  });
});

describe("vault config", () => {
  test("Obsidian Sync is off, so research never leaves this machine", async () => {
    const corePlugins = JSON.parse(
      await readFile(new URL(corePluginsPath, repo), "utf8"),
    ) as Record<string, unknown>;

    // Strictly false: a missing key leaves Sync to Obsidian's own default.
    assert.equal(corePlugins.sync, false);
  });
});

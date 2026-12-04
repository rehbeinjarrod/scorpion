import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { runWiki } from "../src/wiki/cli.ts";
import { makeTestWiki } from "./helpers/test-wiki.ts";

const templates = new URL("../docs/templates/docs/", import.meta.url);

/** Reads a doc template and fills its Obsidian placeholders. */
async function fillTemplate(name: string): Promise<string> {
  const template = await readFile(new URL(name, templates), "utf8");
  return template
    .replaceAll("{{date}}", "2026-12-04")
    .replaceAll("{{title}}", "Filled template");
}

async function lint(files: Record<string, string>) {
  const cwd = await makeTestWiki({
    "index.md": "# Index\n",
    "log.md": "# Log\n",
    ...files,
  });
  const result = await runWiki({ args: ["lint"], cwd });
  const findings = JSON.parse(result.stdout).findings as {
    rule: string;
    property?: string;
  }[];
  return findings.filter((finding) => finding.rule === "front-matter");
}

describe("wiki templates", () => {
  test("a report made from the research report template is a valid source", async () => {
    const findings = await lint({
      "raw/2026-12-04-filled-template.md":
        await fillTemplate("research-report.md"),
    });

    assert.deepEqual(findings, []);
  });

  test("a page made from the wiki page template is valid once it names its source", async () => {
    const findings = await lint({
      "resources/filled-template.md": await fillTemplate("wiki-page.md"),
    });

    assert.deepEqual(
      findings.map((finding) => finding.property),
      ["raw"],
    );
  });
});

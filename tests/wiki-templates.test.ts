import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { runWiki } from "../src/wiki/cli.ts";
import { fillTemplate } from "./helpers/templates.ts";
import { makeTestWiki } from "./helpers/test-wiki.ts";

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

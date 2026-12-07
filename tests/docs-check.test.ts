import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { type Finding, runDocs } from "../src/docs/cli.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

async function writeFiles(cwd: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(cwd, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

/**
 * A temporary git repo that tracks `tracked`, with `untracked` written but
 * not added. Its `.gitignore` ignores the research wiki but its rules file,
 * as the repo's does.
 */
async function docsRepo(
  tracked: Record<string, string>,
  untracked: Record<string, string> = {},
): Promise<string> {
  const cwd = await makeTempFolder("docs");
  git(cwd, "init", "--quiet", "--initial-branch=main");
  await writeFiles(cwd, {
    ".gitignore": "docs/research/*\n!docs/research/AGENTS.md\n",
    ...tracked,
  });
  git(cwd, "add", ".");
  await writeFiles(cwd, untracked);
  return cwd;
}

async function check(cwd: string) {
  const result = await runDocs({ args: ["check"], cwd, env: cleanEnv() });
  const findings: Finding[] =
    result.stdout === "" ? [] : JSON.parse(result.stdout).findings;
  return { ...result, findings };
}

/**
 * Each finding as `rule file:line link`, or `rule file` for front matter, for
 * compact assertions.
 */
function brief(findings: Finding[]): string[] {
  return findings.map((f) =>
    f.rule === "front-matter"
      ? `${f.rule} ${f.file}`
      : `${f.rule} ${f.file}:${f.line} ${f.link}`,
  );
}

/** Front matter that passes the common schema: six lines. */
const common = [
  "---",
  "type: how-to",
  "status: current",
  "date: 2026-12-07",
  "tags: [how-to]",
  "---",
  "",
].join("\n");

const guide = `${common}# Guide\n\n## Install\n\nText.\n`;

const issueUrl = "https://github.com/rehbeinjarrod/scorpion/issues/99";

/** An ADR that belongs to `spec`: accepted unless `status` says otherwise. */
function adr(spec: string, status = "accepted"): string {
  return [
    "---",
    "type: adr",
    `status: ${status}`,
    "date: 2026-12-07",
    "decision-makers: [Jarrod Rehbein]",
    `spec: ${spec}`,
    "tags: [adr]",
    "---",
    "# Use a thing",
    "",
  ].join("\n");
}

const landedSpec = [
  "---",
  "type: spec",
  "status: built",
  "date: 2026-12-07",
  `issue: "${issueUrl}"`,
  "tags: [spec]",
  "---",
  "# A thing",
  "",
].join("\n");

const adrPath = "docs/architecture/decisions/0001-use-a-thing.md";
const specPath = "docs/specs/a-thing.md";

describe("docs check: links", () => {
  test("passes valid relative links and heading anchors, and exits 0", async () => {
    const cwd = await docsRepo({
      "AGENTS.md":
        "# Rules\n\nSee [the guide](docs/guide.md#install), [the docs](docs/), [below](#rules) and [a site](https://example.com/missing).\n",
      "docs/guide.md": guide,
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("reports a missing file and a missing heading anchor as JSON findings, and exits 1", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": guide,
      "docs/index.md": `${common}# Index\n\n[Gone](gone.md)\n\n[Renamed](guide.md#setup)\n`,
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      "relative-link docs/index.md:9 gone.md",
      "anchor docs/index.md:11 guide.md#setup",
    ]);
    assert.match(result.findings[0]?.message ?? "", /docs\/gone\.md/);
    assert.equal(result.exitCode, 1);
  });

  test("reports an anchor Obsidian doesn't resolve to the same heading", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": `${common}# Guide\n\n## Set up: first\n`,
      "docs/index.md": `${common}# Index\n\n[Setup](guide.md#set-up-first)\n`,
    });
    assert.deepEqual(brief((await check(cwd)).findings), [
      "obsidian-anchor docs/index.md:9 guide.md#set-up-first",
    ]);
  });

  test("checks links in root files and SKILL.md files", async () => {
    const cwd = await docsRepo({
      "CONTEXT.md": "# Context\n\n[Gone](docs/gone.md)\n",
      ".claude/skills/thing/SKILL.md": "# Thing\n\n[Gone](../../../gone.md)\n",
    });
    assert.deepEqual(brief((await check(cwd)).findings), [
      "relative-link .claude/skills/thing/SKILL.md:3 ../../../gone.md",
      "relative-link CONTEXT.md:3 docs/gone.md",
    ]);
  });

  test("leaves out untracked files and research-wiki content, but checks the research rules file", async () => {
    const cwd = await docsRepo(
      { "docs/research/AGENTS.md": "# Rules\n\n[Gone](gone.md)\n" },
      {
        "docs/draft.md": "# Draft\n\n[Gone](gone.md)\n",
        "docs/research/wiki/page.md": "# Page\n\n[Gone](gone.md)\n",
      },
    );
    assert.deepEqual(brief((await check(cwd)).findings), [
      "relative-link docs/research/AGENTS.md:3 gone.md",
    ]);
  });

  test("leaves out research-wiki content git tracks", async () => {
    const cwd = await docsRepo({});
    // Tracked by force, so leaving it out isn't down to git ignoring it.
    await writeFiles(cwd, {
      "docs/research/wiki/tracked.md": "# Page\n\n[Gone](gone.md)\n",
    });
    git(cwd, "add", "--force", "docs/research/wiki/tracked.md");
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("takes a tracked file deleted but not staged as gone, reporting what still names it", async () => {
    const cwd = await docsRepo({
      "AGENTS.md": "# Rules\n\n[Guide](docs/guide.md)\n",
      "docs/guide.md": guide,
      [adrPath]: adr("../../specs/a-thing.md"),
      [specPath]: landedSpec,
    });
    await rm(join(cwd, "docs/guide.md"));
    await rm(join(cwd, specPath));
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      "relative-link AGENTS.md:3 docs/guide.md",
      `front-matter ${adrPath}`,
    ]);
    assert.equal(result.exitCode, 1);
  });

  test("reports a link to a git-ignored file, which clones don't have", async () => {
    const cwd = await docsRepo(
      { "AGENTS.md": "# Rules\n\n[Page](docs/research/wiki/page.md)\n" },
      { "docs/research/wiki/page.md": "# Page\n" },
    );
    assert.deepEqual(brief((await check(cwd)).findings), [
      "relative-link AGENTS.md:3 docs/research/wiki/page.md",
    ]);
  });

  test("reports a link to an untracked file or a folder holding only those, until it is staged", async () => {
    const cwd = await docsRepo(
      {
        "AGENTS.md":
          "# Rules\n\n[Guide](docs/guide.md)\n\n[Install](docs/guide.md#install)\n\n[Docs](docs/)\n",
      },
      { "docs/guide.md": guide },
    );
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      "relative-link AGENTS.md:3 docs/guide.md",
      "relative-link AGENTS.md:5 docs/guide.md#install",
      "relative-link AGENTS.md:7 docs/",
    ]);
    assert.equal(
      result.findings[0]?.message,
      "No file at docs/guide.md that git tracks",
    );
    assert.equal(result.exitCode, 1);

    git(cwd, "add", "docs/guide.md");
    const staged = await check(cwd);
    assert.deepEqual(staged.findings, []);
    assert.equal(staged.exitCode, 0);
  });
});

describe("docs check: front matter", () => {
  test("passes a doc with the common front matter, other keys allowed", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": guide.replace("tags:", "owner: me\ntags:"),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("reports a doc that breaks the common schema once, naming each property at fault, and exits 1", async () => {
    const cwd = await docsRepo({
      "docs/guide.md":
        '---\ntype: ""\ndate: 7 December 2026\ntags: []\n---\n# Guide\n',
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), ["front-matter docs/guide.md"]);
    for (const property of ["type", "status", "date", "tags"]) {
      assert.match(
        result.findings[0]?.message ?? "",
        new RegExp(`\\b${property}: `),
      );
    }
    assert.equal(result.exitCode, 1);
  });

  test("reports a doc with no front matter", async () => {
    const cwd = await docsRepo({ "docs/agents/guide.md": "# Guide\n" });
    assert.deepEqual(brief((await check(cwd)).findings), [
      "front-matter docs/agents/guide.md",
    ]);
  });

  test("passes a valid ADR and a valid landed spec", async () => {
    const cwd = await docsRepo({
      [adrPath]: adr("../../specs/a-thing.md"),
      "docs/architecture/decisions/0002-use-another.md": adr(
        issueUrl,
        "proposed",
      ),
      [specPath]: landedSpec,
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  // Both files pass the common schema, so only their own schemas catch them.
  test("reports an ADR that breaks the ADR schema", async () => {
    const cwd = await docsRepo({
      [adrPath]: adr(issueUrl, "current"),
      "docs/architecture/decisions/0002-no-spec.md": adr(
        issueUrl,
        "proposed",
      ).replace(/^spec: .*\n/m, ""),
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      `front-matter ${adrPath}`,
      "front-matter docs/architecture/decisions/0002-no-spec.md",
    ]);
    assert.match(result.findings[0]?.message ?? "", /\bstatus: /);
    assert.match(result.findings[1]?.message ?? "", /\bspec: /);
    assert.equal(result.exitCode, 1);
  });

  test("reports a landed spec that breaks the spec schema", async () => {
    const cwd = await docsRepo({
      [specPath]: landedSpec.replace("status: built", "status: draft"),
      "docs/specs/no-issue.md": landedSpec.replace(/^issue: .*\n/m, ""),
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      `front-matter ${specPath}`,
      "front-matter docs/specs/no-issue.md",
    ]);
    assert.match(result.findings[0]?.message ?? "", /\bstatus: /);
    assert.match(result.findings[1]?.message ?? "", /\bissue: /);
    assert.equal(result.exitCode, 1);
  });

  test("reports an ADR naming a landed spec that doesn't exist", async () => {
    const cwd = await docsRepo({
      [adrPath]: adr("../../specs/gone.md"),
      [specPath]: landedSpec,
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [`front-matter ${adrPath}`]);
    assert.match(
      result.findings[0]?.message ?? "",
      /\bspec: .*docs\/specs\/gone\.md/,
    );
    assert.equal(result.exitCode, 1);
  });

  test("reports an ADR naming an untracked landed spec, until it is staged", async () => {
    const cwd = await docsRepo(
      { [adrPath]: adr("../../specs/a-thing.md") },
      { [specPath]: landedSpec },
    );
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [`front-matter ${adrPath}`]);
    assert.equal(
      result.findings[0]?.message,
      "spec: No landed spec at docs/specs/a-thing.md that git tracks",
    );
    assert.equal(result.exitCode, 1);

    git(cwd, "add", specPath);
    const staged = await check(cwd);
    assert.deepEqual(staged.findings, []);
    assert.equal(staged.exitCode, 0);
  });

  test("leaves out AGENTS.md files, templates, research-wiki content, untracked files and docs outside docs/", async () => {
    const cwd = await docsRepo(
      {
        "CONTEXT.md": "# Context\n",
        "docs/architecture/AGENTS.md": "# Rules\n",
        "docs/specs/AGENTS.md": "# Rules\n",
        "docs/research/AGENTS.md": "# Rules\n",
        "docs/templates/docs/adr.md": "---\ndate: {{date}}\n---\n# ADR\n",
        "docs/templates/product/brief.md": "# Brief\n",
      },
      {
        "docs/draft.md": "# Draft\n",
        "docs/research/wiki/page.md": "# Page\n",
      },
    );
    // Tracked by force, so leaving it out isn't down to git ignoring it.
    await writeFiles(cwd, { "docs/research/wiki/tracked.md": "# Page\n" });
    git(cwd, "add", "--force", "docs/research/wiki/tracked.md");
    assert.deepEqual((await check(cwd)).findings, []);
  });
});

describe("docs check: the command", () => {
  test("prints usage and exits 2 on an unknown command", async () => {
    const cwd = await docsRepo({});
    const result = await runDocs({ args: ["nope"], cwd, env: cleanEnv() });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /Usage: docs check/);
  });

  test("exits 2 outside a git repo", async () => {
    const cwd = await makeTempFolder("docs");
    const result = await runDocs({
      args: ["check"],
      cwd,
      env: cleanEnv({ GIT_CEILING_DIRECTORIES: dirname(cwd) }),
    });
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /git/);
  });
});

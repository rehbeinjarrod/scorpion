import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { runDocs } from "../src/docs/cli.ts";
import type { Finding } from "../src/docs/links.ts";
import { cleanEnv, git } from "./helpers/git.ts";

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
  const cwd = await mkdtemp(join(tmpdir(), "scorpion-docs-"));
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

/** Each finding as `rule file:line link`, for compact assertions. */
function brief(findings: Finding[]): string[] {
  return findings.map((f) => `${f.rule} ${f.file}:${f.line} ${f.link}`);
}

const guide = "# Guide\n\n## Install\n\nText.\n";

describe("docs check", () => {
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
      "docs/index.md":
        "# Index\n\n[Gone](gone.md)\n\n[Renamed](guide.md#setup)\n",
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      "relative-link docs/index.md:3 gone.md",
      "anchor docs/index.md:5 guide.md#setup",
    ]);
    assert.match(result.findings[0]?.message ?? "", /docs\/gone\.md/);
    assert.equal(result.exitCode, 1);
  });

  test("reports an anchor Obsidian doesn't resolve to the same heading", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": "# Guide\n\n## Set up: first\n",
      "docs/index.md": "# Index\n\n[Setup](guide.md#set-up-first)\n",
    });
    assert.deepEqual(brief((await check(cwd)).findings), [
      "obsidian-anchor docs/index.md:3 guide.md#set-up-first",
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

  test("reports a link to a git-ignored file, which clones don't have", async () => {
    const cwd = await docsRepo(
      { "AGENTS.md": "# Rules\n\n[Page](docs/research/wiki/page.md)\n" },
      { "docs/research/wiki/page.md": "# Page\n" },
    );
    assert.deepEqual(brief((await check(cwd)).findings), [
      "relative-link AGENTS.md:3 docs/research/wiki/page.md",
    ]);
  });

  test("prints usage and exits 2 on an unknown command", async () => {
    const cwd = await docsRepo({});
    const result = await runDocs({ args: ["nope"], cwd, env: cleanEnv() });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /Usage: docs check/);
  });

  test("exits 2 outside a git repo", async () => {
    const cwd = await mkdtemp(join(tmpdir(), "scorpion-docs-"));
    const result = await runDocs({
      args: ["check"],
      cwd,
      env: cleanEnv({ GIT_CEILING_DIRECTORIES: dirname(cwd) }),
    });
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /git/);
  });
});

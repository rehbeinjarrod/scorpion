import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { readFrontMatter } from "../src/markdown/front-matter.ts";
import { section } from "./helpers/markdown.ts";

const skills = new URL("../.claude/skills/", import.meta.url);

const modelStartable = [
  "wiki-capture",
  "wiki-ingest",
  "wiki-lint",
  "wiki-query",
];
const operatorOnly = ["wiki-promote", "wiki-review"];
const guard = "wiki-guard";
const cores = [guard, "wiki-filing", "wiki-markers"];

function skillText(name: string): Promise<string> {
  return readFile(new URL(`${name}/SKILL.md`, skills), "utf8");
}

async function frontMatterOf(name: string): Promise<Record<string, unknown>> {
  const text = await skillText(name);
  const result = readFrontMatter(text);
  assert.ok(result.ok, result.ok ? "" : `${name}: ${result.message}`);
  const { data } = result;
  assert.ok(
    typeof data === "object" && data !== null && !Array.isArray(data),
    `${name}: front matter is not a mapping`,
  );
  return data as Record<string, unknown>;
}

test("every wiki skill is model-startable, operator-only or a core", async () => {
  const onDisk = (await readdir(skills))
    .filter((name) => name.startsWith("wiki-"))
    .sort();
  assert.deepEqual(
    onDisk,
    [...modelStartable, ...operatorOnly, ...cores].sort(),
  );
});

describe("wiki core skills", () => {
  for (const name of cores) {
    test(`${name} is model-invocable and hidden from the operator's menu`, async () => {
      const data = await frontMatterOf(name);
      assert.equal(data["user-invocable"], false);
      assert.notEqual(data["disable-model-invocation"], true);
    });
  }
});

describe("model-startable wiki skills", () => {
  for (const name of modelStartable) {
    test(`${name} can be started by an agent`, async () => {
      const data = await frontMatterOf(name);
      assert.notEqual(data["disable-model-invocation"], true);
    });
  }
});

const callsTheGuard =
  /^Call the `wiki-guard` skill with the Skill tool before anything else, and follow it: it stops here when there is no wiki, and its other rules hold in every step below\.$/;

test("every wiki skill's first step calls the guard core, which stops when the research wiki folder is missing", async () => {
  for (const name of [...modelStartable, ...operatorOnly]) {
    const text = await skillText(name);
    const [first] = [...text.matchAll(/^## \d+\. .+$/gm)].map(([h]) => h);
    assert.equal(first, "## 1. Find the wiki", `${name}: first step`);
    const [call] = section(text, "## 1. Find the wiki").trim().split("\n\n");
    assert.match(call ?? "", callsTheGuard, `${name}: no call to the guard`);
  }
  assert.match(
    section(await skillText(guard), "## 1. Stop when there is no wiki here"),
    /List `docs\/research\/`\. When it is missing, or holds nothing but the two files git tracks there, its rules file and `dashboard\.base`, there is no wiki here \(a clone, worktree or cloud session\): say so, write nothing, and stop, and the skill that called this one goes no further\./,
  );
});

test("the guard core points to the checkout that has the wiki, and forbids starting one here", async () => {
  assert.match(
    section(await skillText(guard), "## 1. Stop when there is no wiki here"),
    /Point the operator to the checkout that has the wiki\. Never offer to start a wiki here, or to keep the material anywhere else: the wiki is local only, so one started here would be split off from the operator's\./,
  );
});

test("the guard core has the wiki changed only with Edit and Write, in every step", async () => {
  assert.match(
    section(
      await skillText(guard),
      "## 3. Change the wiki only with Edit and Write",
    ),
    /Change sources, pages, the index and the log only with the Edit and Write tools, never with a shell redirect or heredoc such as `cat >` or `>>`, so the repo's lint hook checks each change as it lands\. This holds in every step, the log entry included\./,
  );
});

async function assertOneSentenceDescription(name: string): Promise<void> {
  const { description } = await frontMatterOf(name);
  assert.ok(typeof description === "string", `${name}: no description`);
  const text = description.trim();
  assert.match(text, /^Research wiki /, `${name}: ${text}`);
  assert.match(text, /\.$/, `${name}: ends without a full stop`);
  assert.doesNotMatch(
    text,
    /[.!?]\s|\n/,
    `${name}: more than one sentence: ${text}`,
  );
}

describe("model-startable wiki skills' descriptions", () => {
  test('wiki-capture has a one-sentence description starting "Research wiki"', () =>
    assertOneSentenceDescription("wiki-capture"));
  test('wiki-ingest has a one-sentence description starting "Research wiki"', () =>
    assertOneSentenceDescription("wiki-ingest"));
  test('wiki-lint has a one-sentence description starting "Research wiki"', () =>
    assertOneSentenceDescription("wiki-lint"));
  test('wiki-query has a one-sentence description starting "Research wiki"', () =>
    assertOneSentenceDescription("wiki-query"));
});

describe("operator-only wiki skills", () => {
  test("wiki-review sets disable-model-invocation: true", async () => {
    const data = await frontMatterOf("wiki-review");
    assert.equal(data["disable-model-invocation"], true);
  });

  test("wiki-promote sets disable-model-invocation: true", async () => {
    const data = await frontMatterOf("wiki-promote");
    assert.equal(data["disable-model-invocation"], true);
  });

  test("the wiki rules say only the operator starts review and promote, and the guard core that only the operator settles every judgement", async () => {
    const rules = await readFile(
      new URL("../docs/research/AGENTS.md", import.meta.url),
      "utf8",
    );
    assert.match(
      section(rules, "## Who works the wiki"),
      /Any researcher may start capture, ingest, query and lint\. Only the operator starts review and promote\./,
    );
    assert.match(
      section(
        await skillText(guard),
        "## 2. Only the operator answers the operator's questions",
      ),
      /These steps are the \*\*operator's\*\* alone: watching an ingest, accepting or rejecting drafts, settling disputes, approving moves, agreeing to file an answer page, agreeing to fix a lint finding by hand, and promoting\. Only the operator answers a question about one\./,
    );
  });
});

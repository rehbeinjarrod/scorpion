import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { readFrontMatter } from "../src/markdown/front-matter.ts";
import { section } from "./helpers/markdown.ts";

const skills = new URL("../.claude/skills/", import.meta.url);

// Who can start each wiki skill, from the spec in issue #1: "Capture, ingest,
// query and lint can be started by any researcher, an agent included", and
// story 56, review and promote "started only by me" (the operator).
const modelStartable = [
  "wiki-capture",
  "wiki-ingest",
  "wiki-lint",
  "wiki-query",
];
const operatorOnly = ["wiki-promote", "wiki-review"];

/** Reads a repo skill's SKILL.md. */
function skillText(name: string): Promise<string> {
  return readFile(new URL(`${name}/SKILL.md`, skills), "utf8");
}

/** Reads a repo skill's front matter, failing the test if it has none. */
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

test("every wiki skill is either model-startable or operator-only", async () => {
  const onDisk = (await readdir(skills))
    .filter((name) => name.startsWith("wiki-"))
    .sort();
  assert.deepEqual(onDisk, [...modelStartable, ...operatorOnly].sort());
});

describe("model-startable wiki skills", () => {
  for (const name of modelStartable) {
    test(`${name} can be started by an agent`, async () => {
      const data = await frontMatterOf(name);
      assert.notEqual(data["disable-model-invocation"], true);
    });
  }
});

// Story 52b: in a clone, worktree or cloud session there is no wiki, so every
// wiki skill's first step looks for it and stops, saying so, when it is absent.
test("every wiki skill's first step stops when the research wiki folder is missing", async () => {
  for (const name of [...modelStartable, ...operatorOnly]) {
    const text = await skillText(name);
    const [first] = [...text.matchAll(/^## \d+\. .+$/gm)].map(([h]) => h);
    assert.equal(first, "## 1. Find the wiki", `${name}: first step`);
    assert.match(
      section(text, "## 1. Find the wiki"),
      /List `docs\/research\/`\. When it is missing, or holds nothing but its committed files `AGENTS\.md` and `dashboard\.base`, there is no wiki here \(a clone, worktree or cloud session\): say so and stop\./,
      `${name}: no stop when the wiki is missing`,
    );
  }
});

// Story 55: one sentence, so it costs little context, starting with the words
// "research wiki", so it triggers reliably. A test per skill, each titled
// statically so the spec's ledger can name it.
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

// Story 56a: only the operator starts review and promote, and every judgement
// or approval in the wiki is theirs. An agent keeping to it (56b) needs an eval.
describe("operator-only wiki skills", () => {
  test("wiki-review sets disable-model-invocation: true", async () => {
    const data = await frontMatterOf("wiki-review");
    assert.equal(data["disable-model-invocation"], true);
  });

  test("wiki-promote sets disable-model-invocation: true", async () => {
    const data = await frontMatterOf("wiki-promote");
    assert.equal(data["disable-model-invocation"], true);
  });

  test("the wiki rules say only the operator starts review and promote and settles every judgement", async () => {
    const rules = await readFile(
      new URL("../docs/research/AGENTS.md", import.meta.url),
      "utf8",
    );
    const who = section(rules, "## Who works the wiki");
    assert.match(
      who,
      /Any researcher may start capture, ingest, query and lint\. Only the operator starts review and promote\./,
    );
    assert.match(
      who,
      /These steps are the \*\*operator's\*\* alone: watching an ingest, accepting or rejecting drafts, settling disputes, approving moves, agreeing to file an answer page, agreeing to fix a lint finding by hand, and promoting\. Only the operator answers a question about one\./,
    );
  });
});

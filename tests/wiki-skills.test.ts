import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { describe, test } from "node:test";
import { readFrontMatter } from "../src/wiki/front-matter.ts";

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

/** Reads a repo skill's front matter, failing the test if it has none. */
async function frontMatterOf(name: string): Promise<Record<string, unknown>> {
  const text = await readFile(new URL(`${name}/SKILL.md`, skills), "utf8");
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

    // Story 55: one sentence, so it costs little context, starting with the
    // words "research wiki", so it triggers reliably.
    test(`${name} has a one-sentence description starting "Research wiki"`, async () => {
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
    });
  }
});

describe("operator-only wiki skills", () => {
  for (const name of operatorOnly) {
    test(`${name} sets disable-model-invocation: true`, async () => {
      const data = await frontMatterOf(name);
      assert.equal(data["disable-model-invocation"], true);
    });
  }
});

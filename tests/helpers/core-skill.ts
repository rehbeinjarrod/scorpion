import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { readFrontMatter } from "../../src/markdown/front-matter.ts";

export function assertIsCore(name: string): void {
  const path = `../../.claude/skills/${name}/SKILL.md`;
  const result = readFrontMatter(
    readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8"),
  );
  assert.ok(result.ok, result.ok ? "" : result.message);
  const data = result.data as Record<string, unknown>;
  assert.equal(data.name, name);
  assert.equal(data["user-invocable"], false);
  assert.notEqual(data["disable-model-invocation"], true);
}

import { existsSync, readFileSync } from "node:fs";
import { readTestFile } from "../../src/specs/test-file.ts";

const titlesBySource = new Map<string, Set<string>>();

export function hasTest(path: string, title: string): boolean {
  if (!existsSync(path)) return false;
  const source = readFileSync(path, "utf8");
  const titles = titlesBySource.get(source) ?? readTitles(path, source);
  titlesBySource.set(source, titles);
  return titles.has(title);
}

function readTitles(path: string, source: string): Set<string> {
  const read = readTestFile(source);
  if (!read.ok) throw new Error(`${path} can't be parsed: ${read.message}`);
  return new Set(read.tests.map((test) => test.title));
}

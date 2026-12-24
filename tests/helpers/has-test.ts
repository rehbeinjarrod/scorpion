import { existsSync, readFileSync } from "node:fs";
import { readTestFile } from "../../src/specs/test-file.ts";

export function hasTest(path: string, title: string): boolean {
  if (!existsSync(path)) return false;
  const read = readTestFile(readFileSync(path, "utf8"));
  if (!read.ok) throw new Error(`${path} can't be parsed: ${read.message}`);
  return read.tests.some((test) => test.title === title);
}

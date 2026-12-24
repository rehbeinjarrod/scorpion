import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileAt, mergeBaseOf } from "../git/changes.ts";
import { repoPath } from "../git/repo-path.ts";
import { sectionsOf } from "../markdown/sections.ts";
import type { LedgerRow } from "../schemas/ledger.ts";
import type { Finding } from "./check.ts";
import {
  appearsOnce,
  ledgerNames,
  type PlacedRow,
  parseLedger,
  readIfFile,
  specBeside,
} from "./ledger.ts";
import { readTestFile, type TestCall } from "./test-file.ts";

export type TouchedCause =
  | "row-edited"
  | "test-changed"
  | "shared-code"
  | "mutation-text"
  | "mutation-surroundings"
  | "file-unparsed";

export type TouchedRow = PlacedRow & { causes: TouchedCause[] };

export async function findTouchedRows(
  repoRoot: string,
  specsPath: string,
  base: string,
  gitEnv: NodeJS.ProcessEnv,
): Promise<{ rows: TouchedRow[]; findings: Finding[] }> {
  const mergeBase = await mergeBaseOf(repoRoot, base, gitEnv);
  const then = repoVersion(
    async (file) =>
      (await fileAt(repoRoot, mergeBase, repoPath(file), gitEnv)) ?? null,
  );
  const now = repoVersion((file) => readIfFile(join(repoRoot, file)));
  const rows: TouchedRow[] = [];
  const findings: Finding[] = [];
  for (const name of await ledgerNames(join(repoRoot, specsPath))) {
    const file = `${specsPath}/${name}`;
    if ((await readIfFile(join(repoRoot, specBeside(file)))) === null) continue;
    const text = await readFile(join(repoRoot, file), "utf8");
    const oldText = await then.textOf(file);
    const read = parseLedger(text, file);
    if (text !== oldText) findings.push(...read.findings);
    const unmatched = parseLedger(oldText ?? "", file).ledger?.rows ?? [];
    for (const [index, row] of (read.ledger?.rows ?? []).entries()) {
      const same = unmatched.findIndex((old) => isDeepStrictEqual(old, row));
      if (same !== -1) unmatched.splice(same, 1);
      if (row.supersededBy !== undefined) continue;
      const edited = same === -1;
      const causes = await pinCauses(row, edited, then, now);
      if (edited) causes.unshift("row-edited");
      if (causes.length > 0) rows.push({ file, index, row, causes });
    }
  }
  return { rows, findings };
}

async function pinCauses(
  row: LedgerRow,
  edited: boolean,
  then: RepoVersion,
  now: RepoVersion,
): Promise<TouchedCause[]> {
  let testChanged = false;
  let sharedCodeChanged = false;
  let textBroken = false;
  let surroundingsChanged = false;
  let unparsed = false;
  for (const { file, name } of row.tests) {
    const testsBefore = await then.testsIn(file);
    const testsAfter = await now.testsIn(file);
    if (testsBefore === "unparsed" || testsAfter === "unparsed") {
      unparsed = true;
      continue;
    }
    const before = testsNamed(name, testsBefore);
    const after = testsNamed(name, testsAfter);
    if (!isDeepStrictEqual(before.texts, after.texts)) testChanged = true;
    if (before.texts.length === 0 || after.texts.length === 0) continue;
    if (!isDeepStrictEqual(before.sharedCode, after.sharedCode))
      sharedCodeChanged = true;
  }
  for (const { file, text } of row.mutation ?? []) {
    const onceBefore = appearsOnce(text, await then.textOf(file));
    const onceAfter = appearsOnce(text, await now.textOf(file));
    if ((edited || onceBefore) && !onceAfter) textBroken = true;
    const before = await then.surroundingsOf(file, text);
    const after = await now.surroundingsOf(file, text);
    if (before === "unparsed" || after === "unparsed") unparsed = true;
    else if (onceBefore && onceAfter && !isDeepStrictEqual(before, after))
      surroundingsChanged = true;
  }
  const causes: TouchedCause[] = [];
  if (testChanged) causes.push("test-changed");
  if (sharedCodeChanged) causes.push("shared-code");
  if (textBroken) causes.push("mutation-text");
  if (surroundingsChanged) causes.push("mutation-surroundings");
  if (unparsed) causes.push("file-unparsed");
  return causes;
}

function testsNamed(name: string, tests: TestCall[]) {
  const named = tests.filter(({ title }) => title === name);
  return {
    texts: named.map(({ text }) => text),
    sharedCode: named.map((test) => test.sharedCode()),
  };
}

function isCode(file: string): boolean {
  return /\.[cm]?[jt]s$/.test(file);
}

type RepoVersion = {
  textOf: (file: string) => Promise<string | null>;
  testsIn: (file: string) => Promise<TestCall[] | "unparsed">;
  surroundingsOf: (
    file: string,
    text: string,
  ) => Promise<string[] | "unparsed">;
};

function repoVersion(
  read: (file: string) => Promise<string | null>,
): RepoVersion {
  const textOf = oncePerFile(read);
  const codeIn = oncePerFile(async (file) => {
    const source = await textOf(file);
    if (source === null) return { tests: [], statements: [] };
    const parsed = readTestFile(source);
    return !parsed.ok || parsed.hasSyntaxErrors ? "unparsed" : parsed;
  });
  const testsIn = async (file: string) => {
    const code = await codeIn(file);
    return code === "unparsed" ? code : code.tests;
  };
  const extentsIn = oncePerFile(async (file) => {
    if (isCode(file)) {
      const code = await codeIn(file);
      return code === "unparsed" ? code : code.statements;
    }
    return file.endsWith(".md") ? sectionsOf((await textOf(file)) ?? "") : [];
  });
  const surroundingsOf = async (file: string, text: string) => {
    const extents = await extentsIn(file);
    if (extents === "unparsed") return extents;
    const source = (await textOf(file)) ?? "";
    const start = source.indexOf(text);
    const end = start + text.length;
    return extents
      .filter((extent) => extent.start < end && start < extent.end)
      .map((extent) => source.slice(extent.start, extent.end).trimEnd());
  };
  return { textOf, testsIn, surroundingsOf };
}

function oncePerFile<T>(
  read: (file: string) => Promise<T>,
): (file: string) => Promise<T> {
  const known = new Map<string, Promise<T>>();
  return (file) => {
    const result = known.get(file) ?? read(file);
    known.set(file, result);
    return result;
  };
}

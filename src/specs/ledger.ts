import { readdir, readFile } from "node:fs/promises";
import {
  type LedgerMutation,
  type LedgerRow,
  ledgerSuffix,
  type StoryLedger,
  storyLedger,
} from "../schemas/ledger.ts";
import type { Finding } from "./check.ts";

export async function ledgerNames(specsDir: string): Promise<string[]> {
  return (await readdir(specsDir))
    .filter((name) => name.endsWith(ledgerSuffix))
    .sort();
}

export function specBeside(ledger: string): string {
  return `${ledger.slice(0, -ledgerSuffix.length)}.md`;
}

export type PlacedRow = { file: string; index: number; row: LedgerRow };

type ReadLedger = { ledger?: StoryLedger; findings: Finding[] };

export async function readLedger(
  path: string,
  file: string,
): Promise<ReadLedger> {
  return parseLedger(await readFile(path, "utf8"), file);
}

export function parseLedger(text: string, file: string): ReadLedger {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return {
      findings: [
        { rule: "ledger-schema", file, message: `Not JSON: ${reason}` },
      ],
    };
  }
  const parsed = storyLedger.safeParse(data);
  if (parsed.success) return { ledger: parsed.data, findings: [] };
  const findings = parsed.error.issues.map((issue) => {
    const finding: Finding = {
      rule: "ledger-schema",
      file,
      message: issue.message,
    };
    if (issue.path.length > 0) finding.property = issue.path.join(".");
    return finding;
  });
  return { findings };
}

export type MutationPlace = {
  file: string;
  property: string;
  story: string;
};

export function staleMutation(
  mutation: LedgerMutation,
  source: string | null,
  { file, property, story }: MutationPlace,
): Finding | undefined {
  if (source === null) {
    return {
      rule: "mutation-file",
      file,
      property: `${property}.file`,
      message: `Story ${story} has a mutation of ${mutation.file}, which isn't a file in the repo`,
    };
  }
  if (appearsOnce(mutation.text, source)) return;
  return {
    rule: "mutation-text",
    file,
    property: `${property}.text`,
    message: `Story ${story} has a mutation whose text must appear exactly once in ${mutation.file}, but it ${source.includes(mutation.text) ? "appears more than once" : "doesn't appear"}`,
  };
}

export function appearsOnce(text: string, source: string | null): boolean {
  if (source === null) return false;
  const first = source.indexOf(text);
  return first !== -1 && source.indexOf(text, first + 1) === -1;
}

export async function readIfFile(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    const code =
      error instanceof Error && "code" in error ? error.code : undefined;
    if (code === "ENOENT" || code === "EISDIR" || code === "ENOTDIR")
      return null;
    throw error;
  }
}

export function storyLabel(row: {
  story: number;
  part?: string | undefined;
}): string {
  return `${row.story}${row.part ?? ""}`;
}

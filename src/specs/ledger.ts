import { readdir, readFile } from "node:fs/promises";
import { relative, sep } from "node:path";
import {
  type LedgerMutation,
  type StoryLedger,
  storyLedger,
} from "../schemas/ledger.ts";
import type { Finding } from "./check.ts";

/** A ledger's file name ends with this. */
export const ledgerSuffix = ".ledger.json";

/** The file names of the ledgers in a folder, sorted. */
export async function ledgerNames(specsDir: string): Promise<string[]> {
  return (await readdir(specsDir))
    .filter((name) => name.endsWith(ledgerSuffix))
    .sort();
}

/**
 * Reads the ledger at `path`, or says how it breaks the schema. `file` is the
 * path its findings carry.
 */
export async function readLedger(
  path: string,
  file: string,
): Promise<{ ledger?: StoryLedger; findings: Finding[] }> {
  let data: unknown;
  try {
    data = JSON.parse(await readFile(path, "utf8"));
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

/** A mutation in a ledger, and what its findings say about where it is. */
export type MutationPlace = {
  /** The ledger, as its findings name it. */
  file: string;
  /** The mutation's dotted path in the ledger. */
  property: string;
  /** The label of the story whose row holds it. */
  story: string;
};

/**
 * How a mutation has gone stale, if it has. `source` is the text of the file
 * it changes, or null when there is no such file.
 */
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
  const first = source.indexOf(mutation.text);
  if (first !== -1 && source.indexOf(mutation.text, first + 1) === -1) return;
  return {
    rule: "mutation-text",
    file,
    property: `${property}.text`,
    message: `Story ${story} has a mutation whose text must appear exactly once in ${mutation.file}, but it ${first === -1 ? "doesn't appear" : "appears more than once"}`,
  };
}

/** A file's text, or null when there is no file at the path. */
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

/** A row's story number and part label, e.g. `4b`. */
export function storyLabel(row: {
  story: number;
  part?: string | undefined;
}): string {
  return `${row.story}${row.part ?? ""}`;
}

/** A path from the working folder, with forward slashes. */
export function displayPath(root: string, path: string): string {
  return relative(root, path).split(sep).join("/");
}

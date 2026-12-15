import { join } from "node:path";
import { branchChanges } from "../git/changes.ts";
import type { LedgerRow } from "../schemas/ledger.ts";
import { ledgerNames, readLedger } from "./ledger.ts";

export async function touchedLedgers(
  repoRoot: string,
  specsPath: string,
  base: string,
  gitEnv: NodeJS.ProcessEnv,
): Promise<string[]> {
  const changed = new Set<string>(
    (await branchChanges(repoRoot, base, gitEnv)).paths,
  );
  const touched: string[] = [];
  for (const name of await ledgerNames(join(repoRoot, specsPath))) {
    const path = `${specsPath}/${name}`;
    const { ledger } = await readLedger(join(repoRoot, path), path);
    const files = [path, ...(ledger?.rows.flatMap(filesNamed) ?? [])];
    if (files.some((file) => changed.has(file))) touched.push(path);
  }
  return touched;
}

function filesNamed(row: LedgerRow): string[] {
  return [
    ...row.tests.map((test) => test.file),
    ...(row.mutation ?? []).map((mutation) => mutation.file),
  ];
}

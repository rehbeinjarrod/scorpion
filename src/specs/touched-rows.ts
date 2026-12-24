import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileAt, mergeBaseOf } from "../git/changes.ts";
import { repoPath } from "../git/repo-path.ts";
import type { Finding } from "./check.ts";
import {
  ledgerNames,
  type PlacedRow,
  parseLedger,
  readIfFile,
  specBeside,
} from "./ledger.ts";

export type TouchedCause = "row-edited";

export type TouchedRow = PlacedRow & { causes: TouchedCause[] };

export async function findTouchedRows(
  repoRoot: string,
  specsPath: string,
  base: string,
  gitEnv: NodeJS.ProcessEnv,
): Promise<{ rows: TouchedRow[]; findings: Finding[] }> {
  const mergeBase = await mergeBaseOf(repoRoot, base, gitEnv);
  const rows: TouchedRow[] = [];
  const findings: Finding[] = [];
  for (const name of await ledgerNames(join(repoRoot, specsPath))) {
    const file = `${specsPath}/${name}`;
    if ((await readIfFile(join(repoRoot, specBeside(file)))) === null) continue;
    const now = await readFile(join(repoRoot, file), "utf8");
    const before = await fileAt(repoRoot, mergeBase, repoPath(file), gitEnv);
    if (now === before) continue;
    const read = parseLedger(now, file);
    findings.push(...read.findings);
    const unmatched =
      before === undefined
        ? []
        : [...(parseLedger(before, file).ledger?.rows ?? [])];
    for (const [index, row] of (read.ledger?.rows ?? []).entries()) {
      const same = unmatched.findIndex((old) => isDeepStrictEqual(old, row));
      if (same !== -1) unmatched.splice(same, 1);
      if (same !== -1 || row.supersededBy !== undefined) continue;
      rows.push({ file, index, row, causes: ["row-edited"] });
    }
  }
  return { rows, findings };
}

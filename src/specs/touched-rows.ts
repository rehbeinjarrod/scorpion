import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { fileAt, mergeBaseOf } from "../git/changes.ts";
import { repoPath } from "../git/repo-path.ts";
import { ledgerSuffix } from "../schemas/ledger.ts";
import type { Finding } from "./check.ts";
import {
  ledgerNames,
  type PlacedRow,
  parseLedger,
  readIfFile,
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
    const spec = `${file.slice(0, -ledgerSuffix.length)}.md`;
    if ((await readIfFile(join(repoRoot, spec))) === null) continue;
    const now = await readIfFile(join(repoRoot, file));
    const before = await fileAt(repoRoot, mergeBase, repoPath(file), gitEnv);
    if (now === null || now === before) continue;
    const read = parseLedger(now, file);
    findings.push(...read.findings);
    const rowsBefore =
      before === undefined
        ? []
        : (parseLedger(before, file).ledger?.rows ?? []);
    for (const [index, row] of (read.ledger?.rows ?? []).entries()) {
      if (row.supersededBy !== undefined) continue;
      if (rowsBefore.some((old) => isDeepStrictEqual(old, row))) continue;
      rows.push({ file, index, row, causes: ["row-edited"] });
    }
  }
  return { rows, findings };
}

import { evalState } from "./check.ts";
import type { CaseHashes } from "./environment.ts";
import { type EvalsOutput, refuse, refuseFor } from "./output.ts";
import { writeLedger } from "./sources.ts";

export async function rehash(
  root: string,
  env: NodeJS.ProcessEnv,
  previousCaseHashes: CaseHashes,
): Promise<EvalsOutput> {
  const state = await evalState(root, env);
  if (!state.readable) return refuseFor(state.findings);
  const { ledger, cases, sources } = state;
  const previous = await previousCaseHashes(
    cases.map((c) => c.evalCase),
    sources,
  );
  const stale = previous
    .filter(
      ({ evalCase, hash }) => ledger.cases[evalCase.folder]?.hash !== hash,
    )
    .map(({ evalCase }) => evalCase.folder);
  if (stale.length > 0)
    return refuse(
      `These cases are stale under the previous hash function, so nothing moved; run them first:\n${stale.join("\n")}`,
    );
  const moved: string[] = [];
  for (const { evalCase, hash } of cases) {
    const entry = ledger.cases[evalCase.folder];
    if (!entry || entry.hash === hash) continue;
    entry.hash = hash;
    moved.push(evalCase.folder);
  }
  await writeLedger(root, ledger);
  return {
    exitCode: 0,
    stdout: `${JSON.stringify({ moved }, null, 2)}\n`,
    stderr: "",
  };
}

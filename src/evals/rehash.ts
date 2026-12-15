import { evalState, writeLedger } from "./check.ts";
import type { CaseHashes } from "./hash.ts";
import { type EvalsOutput, refuse } from "./output.ts";

export async function rehash(
  root: string,
  env: NodeJS.ProcessEnv,
  previousCaseHashes: CaseHashes,
): Promise<EvalsOutput> {
  const state = await evalState(root, env);
  if (!state.readable)
    return refuse(
      state.findings.map((f) => `${f.path}: ${f.message}`).join("\n"),
    );
  const { ledger, cases, inputs, files } = state;
  const previous = await previousCaseHashes(
    root,
    cases.map((c) => c.evalCase),
    inputs,
    files,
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
  if (moved.length > 0) await writeLedger(root, ledger);
  return {
    exitCode: 0,
    stdout: `${JSON.stringify({ moved }, null, 2)}\n`,
    stderr: "",
  };
}

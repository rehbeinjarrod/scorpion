import type { Verdict } from "../schemas/eval-ledger.ts";

const passMark = { passes: 4, of: 5 };

const firstRuns = 3;

export const extraRuns = passMark.of - firstRuns;

export const verdictRunsRule = `a verdict comes only from ${firstRuns} or ${passMark.of} runs`;

export function givesVerdict(runs: number): boolean {
  return runs === firstRuns || runs === passMark.of;
}

export function verdictOf(passes: number, runs: number): Verdict {
  return passes * passMark.of >= runs * passMark.passes ? "pass" : "fail";
}

export function needsExtraRuns(passes: number, runs: number): boolean {
  return runs === firstRuns && passes > 0 && passes < runs;
}

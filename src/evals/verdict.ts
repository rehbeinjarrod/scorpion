import type { Verdict } from "../schemas/eval-ledger.ts";

const passMark = { passes: 4, of: 5 };

export function verdictOf(passes: number, runs: number): Verdict {
  return passes * passMark.of >= runs * passMark.passes ? "pass" : "fail";
}

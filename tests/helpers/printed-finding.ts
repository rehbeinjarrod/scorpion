import type { Finding } from "../../src/wiki/findings.ts";

type AnyRulesField<T> = T extends unknown ? keyof T : never;

export type PrintedFinding = Finding & {
  [K in AnyRulesField<Finding>]?: unknown;
};

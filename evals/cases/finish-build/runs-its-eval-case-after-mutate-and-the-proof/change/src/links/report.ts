import type { Finding } from "./check.ts";

export function report(findings: readonly Finding[]): string {
  const noun = findings.length === 1 ? "finding" : "findings";
  return [
    ...findings.map(({ kind, from, to }) => `${kind}: ${from} -> ${to}`),
    `${findings.length} ${noun}`,
  ].join("\n");
}

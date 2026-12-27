import type { Finding } from "./check.ts";

export function report(findings: readonly Finding[]): string {
  return [
    ...findings.map(({ kind, from, to }) => `${kind}: ${from} -> ${to}`),
    `findings: ${findings.length}`,
  ].join("\n");
}

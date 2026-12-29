import type { Finding } from "./check.ts";

export function summarise(findings: readonly Finding[]): string {
  if (findings.length === 0) return "No broken or suspect links.";
  const files = [...new Set(findings.map(({ from }) => from))];
  files.sort((a, b) => (a < b ? -1 : 1));
  const broken = findings.filter(({ kind }) => kind === "broken").length;
  const suspect = findings.length - broken;
  return `${broken} broken and ${suspect} suspect in ${files.join(", ")}.`;
}

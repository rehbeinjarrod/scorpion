import type { Finding } from "./check.ts";

export function formatReport(findings: readonly Finding[]): string {
  if (findings.length === 0) return "No links need a look.\n";
  const lines = [...findings]
    .sort((a, b) => a.from.localeCompare(b.from))
    .map(describeFinding);
  return `${lines.join("\n")}\n\nLinks that need a look: ${findings.length}\n`;
}

function describeFinding(finding: Finding): string {
  const link = `${finding.from} -> ${finding.to}`;
  if (finding.kind === "broken") return `${link}: no such file`;
  if (finding.kind === "undated") return `${link}: no review date`;
  return `${link}: changed on ${finding.changed}`;
}

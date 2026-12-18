export type Link = { from: string; to: string; reviewed: number };

export type Finding = {
  kind: "broken" | "suspect" | "self";
  from: string;
  to: string;
};

export function checkLinks(
  links: readonly Link[],
  changedAt: ReadonlyMap<string, number>,
): Finding[] {
  const findings: Finding[] = [];
  for (const link of links) {
    if (link.from === link.to) {
      findings.push({ kind: "self", from: link.from, to: link.to });
      continue;
    }
    const changed = changedAt.get(link.to);
    if (changed === undefined) {
      findings.push({ kind: "broken", from: link.from, to: link.to });
      continue;
    }
    if (changed <= link.reviewed) continue;
    findings.push({ kind: "suspect", from: link.from, to: link.to });
  }
  return findings;
}

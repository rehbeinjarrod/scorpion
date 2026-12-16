export type Link = { from: string; to: string; reviewed: number };

export type LinkFinding = {
  kind: "broken" | "suspect";
  from: string;
  to: string;
};

export function checkLinks(
  links: readonly Link[],
  changedAt: ReadonlyMap<string, number>,
): LinkFinding[] {
  const findings: LinkFinding[] = [];
  for (const link of links) {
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

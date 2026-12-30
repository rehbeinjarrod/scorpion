export type Link = { from: string; to: string; reviewed?: string };

export type Finding =
  | { kind: "broken"; from: string; to: string }
  | { kind: "undated"; from: string; to: string }
  | { kind: "suspect"; from: string; to: string; changed: string };

export function checkLinks(
  links: readonly Link[],
  changedOn: ReadonlyMap<string, string>,
): Finding[] {
  const findings: Finding[] = [];
  for (const { from, to, reviewed } of links) {
    const changed = changedOn.get(to);
    if (changed === undefined) {
      findings.push({ kind: "broken", from, to });
      continue;
    }
    if (reviewed === undefined) {
      findings.push({ kind: "undated", from, to });
      continue;
    }
    if (changed <= reviewed) continue;
    findings.push({ kind: "suspect", from, to, changed });
  }
  return findings;
}

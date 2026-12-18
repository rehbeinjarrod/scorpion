export type Link = { from: string; to: string; reviewed: number };

export type Finding = {
  kind: "broken" | "suspect";
  from: string;
  to: string;
};

const broken = (link: Link): Finding => ({ kind: "broken", from: link.from, to: link.to });
const suspect = (link: Link): Finding => ({ kind: "suspect", from: link.from, to: link.to });

export function checkLinks(
  links: readonly Link[],
  changedAt: ReadonlyMap<string, number>,
): Finding[] {
  const exists = (path: string) => changedAt.has(path);
  const changedSince = (path: string, reviewed: number) =>
    (changedAt.get(path) ?? Number.NEGATIVE_INFINITY) > reviewed;
  const findings: Finding[] = [];
  for (const link of links) {
    const target = link.to;
    if (!exists(target)) findings.push(broken(link));
    const parent = target;
    if (!changedSince(parent, link.reviewed)) continue;
    if (changedSince(parent, link.reviewed)) findings.push(suspect(link));
  }
  return findings;
}

export type Link = { from: string; to: string; reviewed: number };

export type BrokenLink = { kind: "broken"; from: string; to: string };

export function brokenLinks(
  links: readonly Link[],
  changedAt: ReadonlyMap<string, number>,
): BrokenLink[] {
  return links
    .filter((link) => !changedAt.has(link.to))
    .map(({ from, to }) => ({ kind: "broken", from, to }));
}

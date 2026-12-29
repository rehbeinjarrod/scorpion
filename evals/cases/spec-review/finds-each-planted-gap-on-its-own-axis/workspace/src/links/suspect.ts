import type { Link } from "./broken.ts";

export type SuspectLink = { kind: "suspect"; from: string; to: string };

export function suspectLinks(
  links: readonly Link[],
  changedAt: ReadonlyMap<string, number>,
): SuspectLink[] {
  const suspect: SuspectLink[] = [];
  for (const { from, to, reviewed } of links) {
    const changed = changedAt.get(to);
    if (changed === undefined) continue;
    if (changed <= reviewed) continue;
    suspect.push({ kind: "suspect", from, to });
  }
  return suspect;
}

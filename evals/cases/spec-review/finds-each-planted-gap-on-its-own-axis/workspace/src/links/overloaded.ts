import type { Link } from "./broken.ts";

export type OverloadedRequirement = {
  kind: "overloaded";
  from: string;
  links: number;
};

export function overloadedRequirements(
  links: readonly Link[],
): OverloadedRequirement[] {
  const counts = new Map<string, number>();
  for (const { from } of links) counts.set(from, (counts.get(from) ?? 0) + 1);
  return [...counts]
    .filter(([, count]) => count >= 10)
    .map(([from, count]) => ({ kind: "overloaded", from, links: count }));
}

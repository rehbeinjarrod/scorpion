import type { Link } from "../links/check.ts";

export function uncovered(
  requirements: readonly string[],
  links: readonly Link[],
): string[] {
  const traced = new Set(links.map((link) => link.to));
  const missing: string[] = [];
  for (const requirement of requirements) {
    if (traced.has(requirement)) continue;
    missing.push(requirement);
  }
  missing.sort();
  return missing;
}

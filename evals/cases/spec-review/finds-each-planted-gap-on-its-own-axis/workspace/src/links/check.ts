import { type BrokenLink, brokenLinks, type Link } from "./broken.ts";
import {
  type OverloadedRequirement,
  overloadedRequirements,
} from "./overloaded.ts";
import { type SuspectLink, suspectLinks } from "./suspect.ts";

export type Finding = BrokenLink | SuspectLink | OverloadedRequirement;

export function checkLinks(
  links: readonly Link[],
  changedAt: ReadonlyMap<string, number>,
): Finding[] {
  return [
    ...brokenLinks(links, changedAt),
    ...suspectLinks(links, changedAt),
    ...overloadedRequirements(links),
  ].sort((a, b) => a.from.localeCompare(b.from));
}

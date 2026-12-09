import { readFrontMatter } from "../markdown/front-matter.ts";
import { readOutline } from "../markdown/parse.ts";
import type { MayChange } from "./moves.ts";

type ChangeLimit = Exclude<MayChange, "anything">;

export function changesOnly(
  limit: ChangeLimit,
  before: string,
  after: string,
): boolean {
  const fixed = (text: string) =>
    limit === "link targets"
      ? aroundLinkTargets(text)
      : exceptFrontMatterValues(text, limit.lines);
  return sameItems(fixed(before), fixed(after));
}

export function mayChangePhrase(limit: ChangeLimit): string {
  return `may change only its ${changeable(limit)}`;
}

function changeable(limit: ChangeLimit): string {
  if (limit === "link targets") return "links' targets";
  const lines = limit.lines.map((line) => `\`${line}\``).join(" and ");
  return `${lines} front-matter ${limit.lines.length > 1 ? "lines" : "line"}`;
}

function aroundLinkTargets(text: string): string[] {
  const targets = readOutline(text)
    .links.flatMap((link) =>
      link.kind === "autolink" ? [] : (link.destination ?? []),
    )
    .sort((a, b) => a.start - b.start);
  const pieces: string[] = [];
  let from = 0;
  for (const { start, end } of targets) {
    pieces.push(text.slice(from, start));
    from = end;
  }
  pieces.push(text.slice(from));
  return pieces;
}

function exceptFrontMatterValues(
  text: string,
  keys: readonly string[],
): string[] {
  const front = readFrontMatter(text);
  const cutToKey = (line: string) =>
    keys.map((key) => `${key}:`).find((k) => line.startsWith(k)) ?? line;
  return [...text.split("\n").map(cutToKey), front.ok ? front.body : text];
}

function sameItems(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

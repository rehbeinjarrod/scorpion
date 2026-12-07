import { readOutline } from "../markdown/parse.ts";
import type { MayChange } from "./moves.ts";

/** A limit on what a move may change. */
type Limit = Exclude<MayChange, "anything">;

/** Whether `before` and `after` differ only in what `limit` allows. */
export function changesOnly(
  limit: Limit,
  before: string,
  after: string,
): boolean {
  const fixed = (text: string) =>
    limit === "link targets"
      ? aroundLinkTargets(text)
      : withoutValues(text, limit.lines);
  return sameItems(fixed(before), fixed(after));
}

/** Words a limit, to follow "may change". */
export function describeLimit(limit: Limit): string {
  if (limit === "link targets") return "only its links' targets";
  const lines = limit.lines.map((line) => `\`${line}\``).join(" and ");
  return `only its ${lines} front-matter ${limit.lines.length > 1 ? "lines" : "line"}`;
}

/**
 * The pieces of a Markdown file's text between its links' targets. A bare URL
 * is its link's text too, so it stays in the pieces.
 */
function aroundLinkTargets(text: string): string[] {
  const targets = readOutline(text)
    .links.flatMap(({ destination }) => destination ?? [])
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

/** A file's lines, with the named front-matter lines cut to their keys. */
function withoutValues(text: string, keys: readonly string[]): string[] {
  const lines = text.split("\n");
  const end = lines.findIndex(
    (line, index) => index > 0 && /^(?:---|\.\.\.)\s*$/.test(line),
  );
  return lines.map((line, index) => {
    if (index >= end) return line;
    return keys.map((key) => `${key}:`).find((k) => line.startsWith(k)) ?? line;
  });
}

function sameItems(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { readOutline } from "../markdown/parse.ts";
import {
  readSupersedes,
  type SupersedesClaim,
  type SupersedesSection,
} from "../markdown/supersedes.ts";
import type { MayChange } from "./moves.ts";

export type SupersededOnBase = (
  claim: SupersedesClaim,
  successorIssue: string,
) => boolean;

type ChangeLimit = Exclude<MayChange, "anything">;
type Limits = Exclude<ChangeLimit, "link targets">;

function asLimits(limit: ChangeLimit): Limits {
  return limit === "link targets" ? { linkTargets: true } : limit;
}

export function changesOnly(
  mayChange: ChangeLimit,
  before: string,
  after: string,
  supersededOnBase: SupersededOnBase = () => false,
): boolean {
  const limit = asLimits(mayChange);
  const { growingList, deletableSentence } = limit;
  if (growingList !== undefined && !listGrows(growingList, before, after))
    return false;
  const unsaid =
    deletableSentence !== undefined && !after.includes(deletableSentence)
      ? withoutSentence(before, deletableSentence)
      : before;
  const texts = limit.growingSupersedes
    ? withoutGrownSupersedes(unsaid, after, supersededOnBase)
    : ([unsaid, after] as const);
  if (texts === undefined) return false;
  const entries = [
    ...(limit.lines ?? []),
    ...(growingList === undefined ? [] : [growingList]),
  ];
  const fixed = (text: string) => {
    const kept = withoutEntries(text, entries);
    return limit.linkTargets
      ? aroundLinkTargets(withFrontMatterTargetsHidden(kept))
      : [kept];
  };
  return sameItems(fixed(texts[0]), fixed(texts[1]));
}

export function mayChangePhrase(mayChange: ChangeLimit): string {
  const limit = asLimits(mayChange);
  const changes: string[] = [];
  if (limit.lines !== undefined) {
    const noun = limit.lines.length > 1 ? "entries" : "entry";
    const keys = limit.lines.map((key) => `\`${key}\``);
    changes.push(`its ${andList(keys)} front-matter ${noun}`);
  }
  if (limit.linkTargets) changes.push("its links' targets");
  const clauses: string[] = [];
  if (limit.growingList !== undefined)
    clauses.push(`add to its \`${limit.growingList}\` list`);
  if (limit.growingSupersedes)
    clauses.push(
      "add lines matching a `supersededBy` at the merge base to its `Supersedes` section",
    );
  if (limit.deletableSentence !== undefined)
    clauses.push(`delete the sentence "${limit.deletableSentence}"`);
  clauses.push(`change ${andList(changes)}`);
  return `may only ${andList(clauses)}`;
}

function andList(items: readonly string[]): string {
  return items.length > 1
    ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`
    : `${items[0]}`;
}

function listGrows(key: string, before: string, after: string): boolean {
  const from = listIn(key, before);
  const to = listIn(key, after);
  let kept = 0;
  for (const item of to) if (item === from[kept]) kept++;
  return kept === from.length;
}

function listIn(key: string, text: string): readonly unknown[] {
  const front = readFrontMatter(text);
  const list = front.ok && isMapping(front.data) ? front.data[key] : undefined;
  return list === undefined ? [] : [list].flat();
}

function withoutGrownSupersedes(
  before: string,
  after: string,
  supersededOnBase: SupersededOnBase,
): readonly [string, string] | undefined {
  const from = readSupersedes(before);
  const to = readSupersedes(after);
  if (to === undefined) return from === undefined ? [before, after] : undefined;
  const unchanged =
    from !== undefined &&
    before.slice(from.start, from.end) === after.slice(to.start, to.end);
  if (!unchanged) {
    if (!to.onlyOneBulletList || headingLine(after, to) !== "## Supersedes")
      return undefined;
    if (from !== undefined && headingLine(before, from) !== "## Supersedes")
      return undefined;
    const issue = issueIn(after);
    const kept = from?.lines ?? [];
    let matched = 0;
    for (const line of to.lines) {
      if (line.source === kept[matched]?.source) {
        matched++;
        continue;
      }
      if (!line.claim || issue === undefined) return undefined;
      if (!supersededOnBase(line.claim, issue)) return undefined;
    }
    if (matched !== kept.length) return undefined;
  }
  const atEnd = to.end === after.length;
  const strip = (text: string, section: SupersedesSection | undefined) => {
    const rest = section
      ? text.slice(0, section.start) + text.slice(section.end)
      : text;
    return atEnd ? rest.trimEnd() : rest;
  };
  return [strip(before, from), strip(after, to)];
}

function headingLine(text: string, section: SupersedesSection): string {
  return text.slice(section.start).split(/\r?\n/, 1)[0]?.trimEnd() ?? "";
}

function issueIn(text: string): string | undefined {
  const front = readFrontMatter(text);
  const issue =
    front.ok && isMapping(front.data) ? front.data.issue : undefined;
  return typeof issue === "string" ? issue : undefined;
}

function withoutSentence(text: string, sentence: string): string {
  const lines = text.split("\n");
  const kept: string[] = [];
  const isBlank = (line: string | undefined) => line?.trim() === "";
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index] ?? "";
    if (line.trimEnd() !== sentence) {
      kept.push(line.replace(` ${sentence}`, "").replace(`${sentence} `, ""));
      continue;
    }
    if (isBlank(kept.at(-1)) && isBlank(lines[index + 1])) index++;
  }
  return kept.join("\n");
}

function withoutEntries(text: string, keys: readonly string[]): string {
  const lines = text.split("\n");
  const end = frontMatterEnd(lines);
  let dropping = false;
  return lines
    .filter((line, index) => {
      if (index >= end) return true;
      if (!/^[ \t-]/.test(line))
        dropping = keys.some((key) => line.startsWith(`${key}:`));
      return !dropping;
    })
    .join("\n");
}

const frontMatterTarget = /[^\s"'[\],]+\.md(?:#[^\s"'[\],]*)?(?=[\s"'\],]|$)/g;

function withFrontMatterTargetsHidden(text: string): string {
  const lines = text.split("\n");
  const end = frontMatterEnd(lines);
  return lines
    .map((line, index) =>
      index < end ? line.replace(frontMatterTarget, "<target>") : line,
    )
    .join("\n");
}

function frontMatterEnd(lines: readonly string[]): number {
  if (lines[0]?.replace(/^\uFEFF/, "").trimEnd() !== "---") return -1;
  return lines.findIndex(
    (line, index) => index > 0 && ["---", "..."].includes(line.trimEnd()),
  );
}

function aroundLinkTargets(text: string): string[] {
  const targets = readOutline(text)
    .links.flatMap((link) => link.verbatimDestination ?? [])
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

function sameItems(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

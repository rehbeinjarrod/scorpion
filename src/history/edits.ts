import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { readOutline } from "../markdown/parse.ts";
import type { MayChange } from "./moves.ts";

type ChangeLimit = Exclude<MayChange, "anything">;
type Limits = Exclude<ChangeLimit, "link targets">;

function asLimits(limit: ChangeLimit): Limits {
  return limit === "link targets" ? { linkTargets: true } : limit;
}

export function changesOnly(
  mayChange: ChangeLimit,
  before: string,
  after: string,
): boolean {
  const limit = asLimits(mayChange);
  const { growingList, deletableSentence } = limit;
  if (growingList !== undefined && !listGrows(growingList, before, after))
    return false;
  const unsaid =
    deletableSentence !== undefined && !after.includes(deletableSentence)
      ? withoutSentence(before, deletableSentence)
      : before;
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
  return sameItems(fixed(unsaid), fixed(after));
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
  if (limit.deletableSentence !== undefined)
    clauses.push(`delete the sentence "${limit.deletableSentence}"`);
  if (changes.length > 0) clauses.push(`change ${andList(changes)}`);
  return `may only ${andList(clauses)}`;
}

function andList(items: readonly string[]): string {
  const last = items.at(-1) ?? "";
  return items.length > 1
    ? `${items.slice(0, -1).join(", ")} and ${last}`
    : last;
}

function listGrows(key: string, before: string, after: string): boolean {
  const from = listIn(key, before);
  const to = listIn(key, after);
  if (from === undefined || to === undefined) return false;
  let kept = 0;
  for (const item of to) if (item === from[kept]) kept++;
  return kept === from.length;
}

function listIn(key: string, text: string): readonly unknown[] | undefined {
  if (frontMatterEnd(text.split("\n")) === undefined) return [];
  const front = readFrontMatter(text);
  if (!front.ok || !isMapping(front.data)) return undefined;
  const list = front.data[key] ?? [];
  return Array.isArray(list) ? list : undefined;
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
  if (keys.length === 0 || end === undefined) return text;
  let dropping: "no" | "this line" | "its block" = "no";
  return lines
    .filter((line, index) => {
      if (index === 0 || index >= end) return true;
      if (dropping === "its block" && /^[ \t-]/.test(line)) return false;
      const key = keys.find((k) => line.startsWith(`${k}:`));
      if (key === undefined) dropping = "no";
      else
        dropping =
          line.slice(key.length + 1).trim() === "" ? "its block" : "this line";
      return dropping === "no";
    })
    .join("\n");
}

const frontMatterTarget =
  /(^|[\s[,])(["']?)(?![a-zA-Z][\w+.-]*:)(?![/#])[^\s"'[\],]+\.md(?:#[^\s"'[\],]*)?\2(?=[\s\],]|$)/g;

function withFrontMatterTargetsHidden(text: string): string {
  const lines = text.split("\n");
  const end = frontMatterEnd(lines) ?? 0;
  return lines
    .map((line, index) =>
      index > 0 && index < end
        ? line.replace(frontMatterTarget, "$1$2<target>$2")
        : line,
    )
    .join("\n");
}

function frontMatterEnd(lines: readonly string[]): number | undefined {
  if (!/^﻿?---[ \t]*\r?$/.test(lines[0] ?? "")) return undefined;
  const end = lines.findIndex(
    (line, index) => index > 0 && /^(?:---|\.\.\.)[ \t]*\r?$/.test(line),
  );
  return end === -1 ? undefined : end;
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

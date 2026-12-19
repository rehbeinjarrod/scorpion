import { readFile } from "node:fs/promises";
import { readFrontMatter } from "../markdown/front-matter.ts";
import { displayPath } from "./findings.ts";

const shortestCopiedRun = 5;

export type Clipping = { path: string; text: string };

export type SharedRun = { clipping: string; run: string };

const linkDestination = /\]\([^)]*\)/g;
const bareUrl = /\b[a-z][a-z\d+.-]*:\/\/\S+/gi;
const blockquoteLine = /^[ \t]*>.*$/gm;
const quotation =
  /(?<![\p{L}\p{N}])"(?:[^"\n]|\n(?![ \t]*\n))*"(?![\p{L}\p{N}])|“[^”]*”/gu;
const word = /[\p{L}\p{N}']+/gu;

export function sharedRuns(
  draft: string,
  clippings: readonly Clipping[],
): SharedRun[] {
  const draftSegments = unquoted(prose(draft)).map(words);
  const found: SharedRun[] = [];
  for (const clipping of clippings) {
    const source = words(prose(bodyOf(clipping.text)));
    const runs = draftSegments.flatMap((segment) =>
      longestRuns(segment, source),
    );
    for (const run of [...new Set(runs)])
      found.push({ clipping: clipping.path, run });
  }
  return found;
}

export async function readClippings(
  wiki: string,
  paths: readonly string[],
): Promise<{ clippings: Clipping[]; missing: string[] }> {
  const clippings: Clipping[] = [];
  const missing: string[] = [];
  for (const path of paths) {
    try {
      clippings.push({
        path: displayPath(wiki, path),
        text: await readFile(path, "utf8"),
      });
    } catch {
      missing.push(displayPath(wiki, path));
    }
  }
  return { clippings, missing };
}

function bodyOf(text: string): string {
  const read = readFrontMatter(text);
  return read.ok ? read.body : text;
}

function prose(text: string): string {
  return text
    .replace(linkDestination, "]")
    .replace(bareUrl, " ")
    .replace(/[‘’]/g, "'");
}

function unquoted(text: string): string[] {
  return text
    .split(blockquoteLine)
    .flatMap((between) => between.split(quotation));
}

function words(text: string): string[] {
  return (text.toLowerCase().match(word) ?? [])
    .map((w) => w.replace(/^'+|'+$/g, ""))
    .filter((w) => w !== "");
}

function longestRuns(draft: string[], source: string[]): string[] {
  const starts = new Map<string, number[]>();
  for (let j = 0; j + shortestCopiedRun <= source.length; j++) {
    const key = source.slice(j, j + shortestCopiedRun).join(" ");
    starts.set(key, [...(starts.get(key) ?? []), j]);
  }
  const spans: { from: number; to: number }[] = [];
  for (let i = 0; i + shortestCopiedRun <= draft.length; i++) {
    const key = draft.slice(i, i + shortestCopiedRun).join(" ");
    for (const j of starts.get(key) ?? []) {
      if (i > 0 && j > 0 && draft[i - 1] === source[j - 1]) continue;
      let length = shortestCopiedRun;
      while (
        i + length < draft.length &&
        draft[i + length] === source[j + length]
      )
        length++;
      spans.push({ from: i, to: i + length });
    }
  }
  return spans
    .filter(
      (span) =>
        !spans.some(
          (other) =>
            other !== span &&
            other.from <= span.from &&
            other.to >= span.to &&
            other.to - other.from > span.to - span.from,
        ),
    )
    .map(({ from, to }) => draft.slice(from, to).join(" "));
}

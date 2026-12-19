import { readFile } from "node:fs/promises";
import { readFrontMatter } from "../markdown/front-matter.ts";
import { displayPath } from "./findings.ts";

const shortestCopiedRun = 5;

export type Clipping = { path: string; text: string };

export type SharedRun = { clipping: string; run: string };

const url = /\S+:\/\/\S+/g;
const blockquoteLine = /^[ \t]*>.*/gm;
const quotation =
  /(?<![\p{L}\p{N}])"(?:[^"\n]|\n(?![ \t]*\n))*"(?![\p{L}\p{N}])|“[^”]*”/gu;
const word = /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu;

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
  return text.replace(url, " ").replace(/[‘’]/g, "'");
}

function unquoted(text: string): string[] {
  return text
    .split(blockquoteLine)
    .flatMap((between) => between.split(quotation));
}

function words(text: string): string[] {
  return [...text.toLowerCase().matchAll(word)].map(([w]) => w);
}

function longestRuns(draft: string[], source: string[]): string[] {
  const runs: string[] = [];
  let reportedTo = 0;
  for (let i = 0; i < draft.length; i++) {
    let longest = 0;
    for (let j = 0; j < source.length; j++) {
      let length = 0;
      while (
        i + length < draft.length &&
        draft[i + length] === source[j + length]
      )
        length++;
      longest = Math.max(longest, length);
    }
    if (longest >= shortestCopiedRun && i + longest > reportedTo) {
      runs.push(draft.slice(i, i + longest).join(" "));
      reportedTo = i + longest;
    }
  }
  return runs;
}

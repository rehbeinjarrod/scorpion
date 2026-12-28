import { readFile } from "node:fs/promises";
import type { Nodes } from "mdast";
import { toString as textOf } from "mdast-util-to-string";
import { readFrontMatter } from "../markdown/front-matter.ts";
import { parseMarkdown } from "../markdown/parse.ts";
import { displayPath } from "./findings.ts";

const shortestCopiedRun = 5;

export type Clipping = { path: string; text: string };

export type SharedRun = { clipping: string; run: string };

const labelEdge = "\0";
const spacedLabelEdge = ` ${labelEdge} `;
const url = /\S+:\/\/\S+/g;
const blockquoteLine = /^[ \t]*>.*/gm;
const quotation =
  /(?<![\p{L}\p{N}])"(?:[^"\n]|\n(?![ \t]*\n))*"(?![\p{L}\p{N}])|“[^”]*”/gu;
const word = /[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu;

export function sharedRuns(
  draft: string,
  clippings: readonly Clipping[],
): SharedRun[] {
  const draftSegments = unquoted(prose(draft))
    .flatMap((text) => text.split(labelEdge))
    .map(words);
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
  return markLinkLabels(text).replace(url, " ").replace(/[‘’]/g, "'");
}

type Replacement = { start: number; end: number; by: string };

function markLinkLabels(text: string): string {
  let kept = "";
  let from = 0;
  for (const { start, end, by } of linkReplacements(
    text,
    parseMarkdown(text),
  )) {
    kept += text.slice(from, start) + by;
    from = end;
  }
  return kept + text.slice(from);
}

function linkReplacements(text: string, node: Nodes): Replacement[] {
  const { start, end } = offsets(node);
  if (node.type === "image") {
    const description = textOf(node).replace(/\s/g, " ");
    return [
      { start, end, by: `${spacedLabelEdge}${description}${spacedLabelEdge}` },
    ];
  }
  if (!("children" in node)) return [];
  const inside = node.children.flatMap((child) =>
    linkReplacements(text, child),
  );
  if (node.type !== "link" || text[start] !== "[") return inside;
  const first = node.children[0];
  const last = node.children.at(-1);
  const labelStart = first ? offsets(first).start : end;
  const labelEnd = last ? offsets(last).end : end;
  return [
    { start, end: labelStart, by: spacedLabelEdge },
    ...inside,
    { start: labelEnd, end, by: spacedLabelEdge },
  ];
}

function offsets(node: Nodes): { start: number; end: number } {
  return {
    start: node.position?.start.offset ?? 0,
    end: node.position?.end.offset ?? 0,
  };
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

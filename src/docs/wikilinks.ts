import { readFile } from "node:fs/promises";
import { posix, resolve } from "node:path";
import type { Nodes } from "mdast";
import { parseMarkdown } from "../markdown/parse.ts";
import type { RepoFiles } from "./files.ts";

export type WikilinkFinding = {
  rule: "wikilink";
  file: string;
  line: number;
  link: string;
  message: string;
};

/**
 * A wikilink or embed on one line. Its target ends at a heading's `#` or an
 * alias's `|`, which is written `\|` in a table.
 */
const wikilink =
  /(?<!\\)!?\[\[([^[\]\r\n#|\\]*)(?:[#|\\](?:(?!\[\[)[^\r\n])*?)?\]\]/g;

export async function checkWikilinks(
  root: string,
  { committedDocs }: RepoFiles,
): Promise<WikilinkFinding[]> {
  const findings: WikilinkFinding[] = [];
  for (const file of committedDocs) {
    const text = await readFile(resolve(root, file), "utf8");
    const matches = [...text.matchAll(wikilink)];
    if (matches.length === 0) continue;
    const code = codeRanges(parseMarkdown(text));
    for (const match of matches) {
      const { index } = match;
      if (code.some(({ start, end }) => start <= index && index < end))
        continue;
      const doc = namedDoc(file, match[1] ?? "", committedDocs);
      if (doc === undefined) continue;
      findings.push({
        rule: "wikilink",
        file,
        line: text.slice(0, index).split("\n").length,
        link: match[0],
        message: `A wikilink to ${doc}; write a Markdown link to ${posix.relative(posix.dirname(file), doc)} instead`,
      });
    }
  }
  return findings;
}

function codeRanges(node: Nodes): { start: number; end: number }[] {
  if (node.type === "code" || node.type === "inlineCode") {
    const start = node.position?.start.offset ?? 0;
    const end = node.position?.end.offset ?? 0;
    return [{ start, end }];
  }
  return "children" in node ? node.children.flatMap(codeRanges) : [];
}

function namedDoc(
  file: string,
  written: string,
  docs: readonly string[],
): string | undefined {
  const target = written.trim().toLowerCase();
  if (target === "") return;
  const name = target.endsWith(".md") ? target : `${target}.md`;
  const relative = docAtRelativePath(file, name, docs);
  if (relative !== undefined || startsWithDotSegment(name)) return relative;
  return docWithPathEnding(name, docs);
}

function docAtRelativePath(
  file: string,
  name: string,
  docs: readonly string[],
): string | undefined {
  const path = posix.join(posix.dirname(file).toLowerCase(), name);
  return docs.find((doc) => doc.toLowerCase() === path);
}

function startsWithDotSegment(name: string): boolean {
  return /^\.\.?\//.test(name);
}

function docWithPathEnding(
  name: string,
  docs: readonly string[],
): string | undefined {
  const ending = posix.join("/", name);
  return docs.find((doc) => `/${doc.toLowerCase()}`.endsWith(ending));
}

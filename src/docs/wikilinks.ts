import { readFile } from "node:fs/promises";
import { posix, resolve } from "node:path";
import type { Nodes } from "mdast";
import { parseMarkdown } from "../markdown/parse.ts";
import type { RepoFiles } from "./files.ts";

export type WikilinkFinding = {
  rule: "wikilink";
  /** Path from the repo root, with forward slashes. */
  file: string;
  /** The line the wikilink is on, counted from 1. */
  line: number;
  /** The wikilink as written. */
  link: string;
  message: string;
};

/**
 * A wikilink or embed on one line. Its target ends at a heading's `#` or an
 * alias's `|`, which is written `\|` in a table.
 */
const wikilink =
  /(?<!\\)!?\[\[([^[\]\r\n#|\\]*)(?:[#|\\](?:(?!\[\[)[^\r\n])*?)?\]\]/g;

/**
 * Reports every wikilink in a committed doc whose target names a committed
 * doc, since links are Markdown links (ADR 0001). One whose target names no
 * doc is text about wikilinks, and passes, as does one in a code span or code
 * block.
 */
export async function checkWikilinks(
  root: string,
  { docs }: RepoFiles,
): Promise<WikilinkFinding[]> {
  const findings: WikilinkFinding[] = [];
  for (const file of docs) {
    const text = await readFile(resolve(root, file), "utf8");
    const matches = [...text.matchAll(wikilink)];
    if (matches.length === 0) continue;
    const code = codeRanges(parseMarkdown(text));
    for (const match of matches) {
      const { index } = match;
      if (code.some(({ start, end }) => start <= index && index < end))
        continue;
      const doc = namedDoc(file, match[1] ?? "", docs);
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

/** Where a file's code spans and code blocks sit in its text, as offsets. */
function codeRanges(node: Nodes): { start: number; end: number }[] {
  if (node.type === "code" || node.type === "inlineCode") {
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    return start === undefined || end === undefined ? [] : [{ start, end }];
  }
  return "children" in node ? node.children.flatMap(codeRanges) : [];
}

/**
 * The doc a wikilink's target in `file` names, if any: by a path relative to
 * `file`, or, unless it starts with `./` or `../`, by the end of the doc's
 * path, from its file name alone up to the whole path. Either may leave out `.md`, and case is ignored, as Obsidian
 * does.
 */
function namedDoc(
  file: string,
  written: string,
  docs: readonly string[],
): string | undefined {
  const target = written.trim().toLowerCase();
  if (target === "") return;
  const name = target.endsWith(".md") ? target : `${target}.md`;
  const relative = posix.join(posix.dirname(file).toLowerCase(), name);
  const exact = docs.find((doc) => doc.toLowerCase() === relative);
  if (exact !== undefined || /^\.\.?\//.test(name)) return exact;
  const ending = posix.join("/", name);
  return docs.find((doc) => `/${doc.toLowerCase()}`.endsWith(ending));
}

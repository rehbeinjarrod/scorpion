import type { Dirent } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { readFrontMatter } from "../markdown/front-matter.ts";
import { kindOf, Outlines, resolveLink } from "../markdown/links.ts";
import { type MarkdownOutline, readOutline } from "../markdown/parse.ts";
import type { Finding } from "./findings.ts";
import {
  indexFile,
  indexSections,
  logFile,
  paraFolderOf,
} from "./structure.ts";

/**
 * Whether a fix may rewrite links in `file`, a path from the wiki root. The
 * log is append-only, and archived pages are point-in-time records.
 */
function mayRewrite(file: string): boolean {
  return file !== logFile && !file.startsWith("archives/");
}

/**
 * Applies the safe fixes for `findings`, from a lint of the wiki at `root`:
 * a link to a missing file is repointed when exactly one file in the wiki
 * has its name, and a page the index doesn't list gets a line under its
 * folder's section. Returns the findings it fixed; the rest are untouched.
 */
export async function fixWiki(
  root: string,
  findings: readonly Finding[],
): Promise<Finding[]> {
  const fixed: Finding[] = [];
  const index = join(root, indexFile);
  const unlisted = findings.filter(
    (f) => f.rule === "orphan" || f.rule === "index-missing",
  );
  // An index this fix starts is there before any link is repaired, so a
  // broken link to it is repaired too, not left for the next fix.
  if (unlisted.length > 0 && (await kindOf(index)) === undefined) {
    await writeFile(index, "# Research index\n");
  }
  const byName = await filesByName(root);
  const edits = new Map<
    string,
    { start: number; end: number; url: string }[]
  >();
  const outlines = new Outlines();
  /** Pages the index reaches once its repaired links are written. */
  const indexed = new Set<string>();

  for (const finding of findings) {
    if (finding.rule !== "relative-link" && finding.rule !== "index-line") {
      continue;
    }
    if (finding.link === undefined || !mayRewrite(finding.file)) continue;
    const file = join(root, finding.file);
    const repair = await repairedLink(file, finding.link, byName);
    if (repair === undefined) continue;
    const { url, target } = repair;
    const pending = edits.get(file) ?? [];
    const link = (await outlines.get(file)).links.find(
      (l) =>
        l.line === finding.line &&
        l.url === finding.link &&
        l.destination !== undefined &&
        !pending.some((edit) => edit.start === l.destination?.start),
    );
    if (link?.destination === undefined) continue;
    pending.push({ ...link.destination, url });
    edits.set(file, pending);
    if (finding.rule === "index-line") indexed.add(target);
    fixed.push(finding);
  }
  for (const [file, pending] of edits) {
    let text = await readFile(file, "utf8");
    for (const edit of pending.sort((a, b) => b.start - a.start)) {
      text = text.slice(0, edit.start) + edit.url + text.slice(edit.end);
    }
    await writeFile(file, text);
  }

  if (unlisted.length > 0) {
    let text = await readFile(index, "utf8");
    for (const finding of unlisted) {
      const folder = paraFolderOf(finding.file);
      if (folder === undefined) continue;
      if (indexed.has(join(root, finding.file))) {
        fixed.push(finding);
        continue;
      }
      const page = await readFile(join(root, finding.file), "utf8");
      const line = indexLine(page, finding.file);
      text = insertInSection(text, indexSections[folder], line);
      fixed.push(finding);
    }
    await writeFile(index, text);
  }
  return fixed;
}

/**
 * The link rewritten to the one file in the wiki named like its missing
 * target, keeping its anchor, and that file; `undefined` when there isn't
 * exactly one.
 */
async function repairedLink(
  file: string,
  url: string,
  byName: Map<string, string[]>,
): Promise<{ url: string; target: string } | undefined> {
  const link = resolveLink(file, url);
  if (typeof link !== "object" || (await kindOf(link.target)) !== undefined) {
    return undefined;
  }
  const matches = byName.get(basename(link.target)) ?? [];
  if (matches.length !== 1 || matches[0] === undefined) return undefined;
  const path = relative(dirname(file), matches[0])
    .split(sep)
    .map(encodeURIComponent)
    .join("/");
  const hash = url.indexOf("#");
  return {
    url: hash === -1 ? path : path + url.slice(hash),
    target: matches[0],
  };
}

/** Every file in the wiki, by file name, skipping hidden folders. */
async function filesByName(root: string): Promise<Map<string, string[]>> {
  const byName = new Map<string, string[]>();
  const walk = async (dir: string): Promise<void> => {
    let entries: Dirent[];
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(path);
      } else if (entry.isFile()) {
        byName.set(entry.name, [...(byName.get(entry.name) ?? []), path]);
      }
    }
  };
  await walk(root);
  return byName;
}

/**
 * A page's index line, from its text and its path from the wiki root: its
 * link, the first sentence of its lead paragraph and its kind, as in
 * `- [Title](areas/x.md): What it is. (concept)`.
 */
export function indexLine(text: string, file: string): string {
  const outline = readOutline(text);
  const title = pageTitle(outline, file);
  const frontMatter = readFrontMatter(text);
  const kind =
    frontMatter.ok &&
    typeof frontMatter.data === "object" &&
    frontMatter.data !== null &&
    "kind" in frontMatter.data &&
    typeof frontMatter.data.kind === "string"
      ? frontMatter.data.kind
      : undefined;
  const summary = outline.lead?.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? outline.lead;
  const url = file.split("/").map(encodeURIComponent).join("/");
  return [
    `- [${escapeText(title)}](${url})`,
    summary ? `: ${escapeText(summary)}` : "",
    kind ? ` (${kind})` : "",
  ].join("");
}

/** A page's title: its first top-level heading, or else its file name. */
export function pageTitle(outline: MarkdownOutline, file: string): string {
  return (
    outline.headings.find((h) => h.depth === 1)?.text ?? basename(file, ".md")
  );
}

/**
 * Escapes plain text for a line of Markdown, in a link's label or beside the
 * link, so nothing in it reads as a link, code or HTML.
 */
export function escapeText(text: string): string {
  return text.replace(/[[\]\\`<]/g, "\\$&");
}

/**
 * Adds `line` at the end of the index section headed `section`, or in a new
 * section at the end of the index when there is none.
 */
export function insertInSection(
  text: string,
  section: string,
  line: string,
): string {
  const lines = text.split("\n");
  const outline = readOutline(text);
  const heading = outline.headings.find(
    (h) => h.text.trim().toLowerCase() === section.toLowerCase(),
  );
  if (!heading) {
    const body = text.endsWith("\n") ? text : `${text}\n`;
    return `${body}\n## ${section}\n\n${line}\n`;
  }
  const next = outline.headings.find((h) => h.line > heading.line);
  const end = next ? next.line - 1 : lines.length;
  let last = heading.line;
  for (let i = heading.line; i < end; i++) {
    if ((lines[i] ?? "").trim() !== "") last = i + 1;
  }
  const insert = last === heading.line ? ["", line] : [line];
  lines.splice(last, 0, ...insert);
  if (last === heading.line && (lines[last + 2] ?? "").trim() !== "") {
    lines.splice(last + 2, 0, "");
  }
  return lines.join("\n");
}

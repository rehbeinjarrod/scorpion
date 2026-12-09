import type { Dirent } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { kindOf, Outlines, resolveLink } from "../markdown/links.ts";
import { type MarkdownOutline, readOutline } from "../markdown/parse.ts";
import type { Finding } from "./findings.ts";
import {
  indexFile,
  indexSections,
  logFile,
  paraFolderOf,
} from "./structure.ts";

function mayRewrite(file: string): boolean {
  return file !== logFile && !file.startsWith("archives/");
}

export async function fixWiki(
  root: string,
  findings: readonly Finding[],
): Promise<Finding[]> {
  const fixed: Finding[] = [];
  const index = join(root, indexFile);
  const unlisted = findings.filter(
    (f) => f.rule === "orphan" || f.rule === "index-missing",
  );
  if (unlisted.length > 0) await createIndexIfMissing(index);
  const byName = await filesByName(root);
  const edits = new Map<
    string,
    { start: number; end: number; url: string }[]
  >();
  const outlines = new Outlines();
  const reachedByIndex = new Set<string>();

  for (const finding of findings) {
    if (finding.rule !== "relative-link" && finding.rule !== "index-line") {
      continue;
    }
    if (!mayRewrite(finding.file)) continue;
    const file = join(root, finding.file);
    const repair = await repairedLink(file, finding.link, byName);
    if (repair === undefined) continue;
    const { url, target } = repair;
    const pending = edits.get(file) ?? [];
    const link = (await outlines.get(file)).links.find(
      (l) =>
        l.line === finding.line &&
        l.url === finding.link &&
        l.verbatimDestination !== undefined &&
        !pending.some((edit) => edit.start === l.verbatimDestination?.start),
    );
    if (link?.verbatimDestination === undefined) continue;
    pending.push({ ...link.verbatimDestination, url });
    edits.set(file, pending);
    if (finding.rule === "index-line") reachedByIndex.add(target);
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
      if (reachedByIndex.has(join(root, finding.file))) {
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

async function createIndexIfMissing(index: string): Promise<void> {
  if ((await kindOf(index)) === undefined) {
    await writeFile(index, "# Research index\n");
  }
}

async function repairedLink(
  file: string,
  url: string,
  byName: Map<string, string[]>,
): Promise<{ url: string; target: string } | undefined> {
  const link = resolveLink(file, url);
  if (link.kind !== "relative" || (await kindOf(link.target)) !== undefined) {
    return undefined;
  }
  const [target, ...others] = byName.get(basename(link.target)) ?? [];
  if (target === undefined || others.length > 0) return undefined;
  const path = relative(dirname(file), target)
    .split(sep)
    .map(encodeURIComponent)
    .join("/");
  const hash = url.indexOf("#");
  return { url: hash === -1 ? path : path + url.slice(hash), target };
}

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

export function indexLine(text: string, file: string): string {
  const outline = readOutline(text);
  const title = pageTitle(outline, file);
  const frontMatter = readFrontMatter(text);
  const kind =
    frontMatter.ok && isMapping(frontMatter.data)
      ? frontMatter.data.kind
      : undefined;
  const summary = outline.firstParagraph?.split(/(?<=[.!?])\s/)[0];
  const url = file.split("/").map(encodeURIComponent).join("/");
  return [
    `- [${escapeText(title)}](${url})`,
    summary ? `: ${escapeText(summary)}` : "",
    typeof kind === "string" && kind ? ` (${kind})` : "",
  ].join("");
}

export function pageTitle(outline: MarkdownOutline, file: string): string {
  return (
    outline.headings.find((h) => h.depth === 1)?.text ?? basename(file, ".md")
  );
}

export function escapeText(text: string): string {
  return text.replace(/[[\]\\`<]/g, "\\$&");
}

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

import { constants } from "node:fs";
import {
  access,
  mkdir,
  readFile,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import {
  isMap,
  isNode,
  isScalar,
  isSeq,
  parseDocument,
  type Scalar,
} from "yaml";
import { resolveLink } from "../markdown/links.ts";
import { type MarkdownOutline, readOutline } from "../markdown/parse.ts";
import { displayPath } from "./findings.ts";
import { escapeText, indexLine, insertInSection, pageTitle } from "./fix.ts";
import { isMissing, markdownFiles } from "./lint.ts";
import {
  indexFile,
  indexSections,
  logFile,
  type ParaFolder,
  paraFolderOf,
  paraFolders,
} from "./structure.ts";

/** One change a move makes to a file. */
export type MoveChange =
  /** A link's URL, rewritten in place. */
  | { change: "link"; line: number; from: string; to: string }
  /** A path in the moved page's `raw` or `promoted-to`, rewritten in place. */
  | { change: "front-matter-path"; property: string; from: string; to: string }
  /** The moved page's `archived` date, set or cleared. */
  | { change: "archived"; from: string | null; to: string | null }
  /** An index line moved from one folder's section to another's. */
  | { change: "index-section"; line: number; from: string; to: string }
  /** An index line added for a page the index didn't list. */
  | { change: "index-line"; text: string }
  /** The `move` entry appended to the log. */
  | { change: "log-entry"; heading: string };

export type FileChanges = {
  /** Path from the wiki root. */
  file: string;
  /** Where the file moves to, for the moved page. */
  movesTo?: string;
  changes: MoveChange[];
};

/** Everything a move would do, and the files' new text. */
export type MovePlan = {
  /** The page's path from the wiki root, before and after. */
  from: string;
  to: string;
  files: FileChanges[];
  /** The text each changed file ends up with, by absolute path. */
  writes: Map<string, string>;
  /** The file the move takes away: the page's old path. */
  removes: string;
};

/** A reason a move can't be made, for the person who asked for it. */
export class MoveError extends Error {}

type Edit = { start: number; end: number; text: string };

/**
 * Plans moving `page`, an absolute path, into the PARA folder `folder` of
 * the wiki at `root`, without changing anything. The plan rewrites the
 * page's outbound links and every inbound link from pages, the index and the
 * log, moves the page's index line to its new section, sets `archived` to
 * `date` when the page goes into the archive and clears it when it comes
 * out, and appends a `move` log entry. Links are rewritten at their source
 * positions; no file is re-serialised.
 */
export async function planMove(
  root: string,
  page: string,
  folder: ParaFolder,
  date: string,
): Promise<MovePlan> {
  const from = displayPath(root, page);
  const fromFolder = paraFolderOf(from);
  if (fromFolder === undefined || !page.endsWith(".md")) {
    throw new MoveError(`${from} isn't a page in a PARA folder`);
  }
  if (!(await isFile(page))) throw new MoveError(`No page at ${from}`);
  if (fromFolder === folder) {
    throw new MoveError(`${from} is already in ${folder}`);
  }
  const target = join(root, folder, basename(page));
  const to = displayPath(root, target);
  if (await exists(target)) throw new MoveError(`${to} already exists`);

  const files: FileChanges[] = [];
  const writes = new Map<string, string>();
  /** The pages, other than the moved one, whose links change. */
  const changedPages: { file: string; title: string }[] = [];

  // The moved page: its links, its front matter paths and its archive date.
  const pageText = await readFile(page, "utf8");
  const pageOutline = readOutline(pageText);
  const pageLinks = linkEdits(pageOutline, page, target, page);
  const frontMatter = frontMatterEdits(pageText, page, target, {
    from: fromFolder,
    to: folder,
    date,
  });
  const movedText = applyEdits(pageText, [
    ...pageLinks.edits,
    ...frontMatter.edits,
  ]);
  files.push({
    file: from,
    movesTo: to,
    changes: [...pageLinks.changes, ...frontMatter.changes],
  });
  writes.set(target, movedText);

  // Every other page's links to it.
  const pages = (
    await Promise.all(paraFolders.map((f) => markdownFiles(join(root, f))))
  ).flat();
  for (const other of pages) {
    if (other === page) continue;
    const text = await readFile(other, "utf8");
    const outline = readOutline(text);
    const { edits, changes } = linkEdits(outline, other, other, page, target);
    if (changes.length === 0) continue;
    const file = displayPath(root, other);
    files.push({ file, changes });
    writes.set(other, applyEdits(text, edits));
    changedPages.push({ file, title: pageTitle(outline, file) });
  }

  // The index: its links, then the page's line moved to its new section.
  const index = join(root, indexFile);
  const indexText = await readIfFile(index);
  {
    const text = indexText ?? "# Research index\n";
    const outline = readOutline(text);
    const { edits, changes, lines } = linkEdits(
      outline,
      index,
      index,
      page,
      target,
    );
    let updated = applyEdits(text, edits);
    const sections = Object.values(indexSections).map((s) => s.toLowerCase());
    const listed = lines.filter((line) =>
      sections.includes(sectionAt(outline, line)?.toLowerCase() ?? ""),
    );
    const section = indexSections[folder];
    if (listed.length === 0) {
      const added = indexLine(movedText, to);
      updated = insertInSection(updated, section, added);
      changes.push({ change: "index-line", text: added });
    } else {
      const all = updated.split("\n");
      const moving = [...new Set(listed)].sort((a, b) => a - b);
      const moved = moving.map((line) => all[line - 1] ?? "");
      for (const line of [...moving].reverse()) {
        all.splice(line - 1, 1);
        // Don't leave two blank lines where the line was.
        if (all[line - 2]?.trim() === "" && all[line - 1]?.trim() === "") {
          all.splice(line - 1, 1);
        }
      }
      updated = all.join("\n");
      for (const [i, line] of moving.entries()) {
        const current = sectionAt(outline, line) ?? "";
        if (current.toLowerCase() !== section.toLowerCase()) {
          changes.push({
            change: "index-section",
            line,
            from: current,
            to: section,
          });
        }
        updated = insertInSection(updated, section, moved[i] ?? "");
      }
    }
    if (updated !== indexText) {
      files.push({ file: indexFile, changes });
      writes.set(index, updated);
    }
  }

  // The log: its links, then the move's entry.
  const log = join(root, logFile);
  {
    const text = (await readIfFile(log)) ?? "# Research log\n";
    const outline = readOutline(text);
    const { edits, changes } = linkEdits(outline, log, log, page, target);
    const title = pageTitle(pageOutline, from);
    const heading = `## [${date}] move | ${title}`;
    const nl = text.includes("\r\n") ? "\r\n" : "\n";
    const entry = [
      heading,
      "",
      `Moved \`${from}\` to \`${to}\`.`,
      "",
      "- **Pages**:",
      ...[{ file: to, title }, ...changedPages].map(
        ({ file, title }) =>
          `  - [${escapeText(title)}](${encodePath(file)}) (updated)`,
      ),
      "",
    ].join(nl);
    let updated = applyEdits(text, edits);
    updated = `${updated}${updated.endsWith("\n") ? "" : nl}${nl}${entry}`;
    changes.push({ change: "log-entry", heading });
    files.push({ file: logFile, changes });
    writes.set(log, updated);
  }

  return { from, to, files, writes, removes: page };
}

/**
 * Carries out a plan. Every file is first written beside its destination, so
 * a failure there changes nothing; only then are they renamed into place and
 * the page's old path removed.
 */
export async function applyMove(plan: MovePlan): Promise<void> {
  const staged: { temporary: string; path: string }[] = [];
  try {
    for (const [path, text] of plan.writes) {
      await mkdir(dirname(path), { recursive: true });
      const temporary = `${path}.move-${process.pid}.tmp`;
      staged.push({ temporary, path });
      await writeFile(temporary, text, { flag: "wx" });
      await access(path, constants.W_OK).catch((error: unknown) => {
        if (!isMissing(error)) throw error;
      });
    }
  } catch (error) {
    await Promise.all(
      staged.map(({ temporary }) => rm(temporary, { force: true })),
    );
    const reason = error instanceof Error ? error.message : String(error);
    throw new MoveError(`Nothing was moved: ${reason}`);
  }
  for (const { temporary, path } of staged) await rename(temporary, path);
  await rm(plan.removes);
}

/**
 * The edits that keep `file`'s relative links pointing at the same files
 * once the file sits at `future` and the page at `page` sits at `moved`, with
 * no detour through the file's own folder once it has moved there.
 * Also returns the lines whose first link pointed at the page: in the index,
 * the page's own line, rather than another line that mentions it.
 */
function linkEdits(
  outline: MarkdownOutline,
  file: string,
  future: string,
  page: string,
  moved: string = future,
): { edits: Edit[]; changes: MoveChange[]; lines: number[] } {
  const edits: Edit[] = [];
  const changes: MoveChange[] = [];
  const lines: number[] = [];
  const seen = new Set<number>();
  for (const link of outline.links) {
    const first = !seen.has(link.line);
    seen.add(link.line);
    const resolved = resolveLink(file, link.url);
    if (typeof resolved !== "object") continue;
    const end = link.url.search(/[?#]/);
    const path = end === -1 ? link.url : link.url.slice(0, end);
    if (path === "") continue;
    const target = resolved.target === page ? moved : resolved.target;
    if (resolved.target === page && first) lines.push(link.line);
    const shortest = relative(dirname(future), target);
    if (resolve(dirname(future), decodeURIComponent(path)) === target) {
      // The link still works, so leave it, unless the page has moved into its
      // target's folder: `../areas/x.md` in areas becomes `x.md`, as it was
      // before a move out of areas made it longer.
      const inFolder = shortest !== "" && !shortest.startsWith("..");
      const shortens = file !== future && inFolder && path.startsWith("../");
      if (!shortens || link.destination === undefined) continue;
    }
    const url =
      encodePath(shortest) +
      (path.endsWith("/") ? "/" : "") +
      link.url.slice(path.length);
    if (link.destination === undefined) {
      throw new MoveError(
        `Can't rewrite the link "${link.url}" on line ${link.line} of ${file} in place; write it without escapes and try again`,
      );
    }
    edits.push({ ...link.destination, text: url });
    changes.push({ change: "link", line: link.line, from: link.url, to: url });
  }
  return { edits, changes, lines };
}

/**
 * The edits to the moved page's front matter: relative paths in `raw` and
 * `promoted-to` that its new folder would break, and its `archived` date.
 */
function frontMatterEdits(
  text: string,
  page: string,
  target: string,
  folders: { from: ParaFolder; to: ParaFolder; date: string },
): { edits: Edit[]; changes: MoveChange[] } {
  const edits: Edit[] = [];
  const changes: MoveChange[] = [];
  const archiving = folders.to === "archives";
  const unarchiving = folders.from === "archives";
  const block =
    /^(﻿?---\r?\n)([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/.exec(text);
  if (!block) {
    if (archiving) {
      throw new MoveError(
        `${basename(page)} has no front matter to record its archive date in`,
      );
    }
    return { edits, changes };
  }
  const offset = (block[1] ?? "").length;
  const yaml = block[2] ?? "";
  const doc = parseDocument(yaml, { schema: "core" });
  if (!isMap(doc.contents)) {
    if (archiving) {
      throw new MoveError(`${basename(page)}'s front matter isn't a mapping`);
    }
    return { edits, changes };
  }

  for (const pair of doc.contents.items) {
    const key = isScalar(pair.key) ? String(pair.key.value) : undefined;
    if (key !== "raw" && key !== "promoted-to") continue;
    if (!isSeq(pair.value)) continue;
    for (const item of pair.value.items) {
      if (!isScalar(item) || typeof item.value !== "string" || !item.range) {
        continue;
      }
      const path = item.value;
      if (/^[a-z][a-z\d+.-]*:/i.test(path) || path.startsWith("/")) continue;
      const absolute = resolve(dirname(page), path);
      if (resolve(dirname(target), path) === absolute) continue;
      const moved = relative(dirname(target), absolute).split(sep).join("/");
      edits.push({
        start: offset + item.range[0],
        end: offset + item.range[1],
        text: yamlString(moved, item),
      });
      changes.push({
        change: "front-matter-path",
        property: key,
        from: path,
        to: moved,
      });
    }
  }

  const archived = doc.contents.items.find(
    (pair) => isScalar(pair.key) && pair.key.value === "archived",
  );
  const value =
    archived && isScalar(archived.value) ? String(archived.value.value) : null;
  if (archiving) {
    if (archived?.value && isNode(archived.value) && archived.value.range) {
      const [start, end] = archived.value.range;
      edits.push({
        start: offset + start,
        end: offset + end,
        text: folders.date,
      });
    } else {
      const newline = block[1]?.endsWith("\r\n") ? "\r\n" : "\n";
      const at = offset + yaml.length;
      edits.push({
        start: at,
        end: at,
        text: `${newline}archived: ${folders.date}`,
      });
    }
    changes.push({ change: "archived", from: value, to: folders.date });
  } else if (unarchiving && archived && isScalar(archived.key)) {
    const keyStart = archived.key.range?.[0] ?? 0;
    const valueEnd =
      archived.value && isScalar(archived.value)
        ? (archived.value.range?.[1] ?? keyStart)
        : keyStart;
    const lineStart = yaml.lastIndexOf("\n", keyStart - 1) + 1;
    const newlineAfter = yaml.indexOf("\n", valueEnd);
    const [start, end] =
      newlineAfter === -1
        ? // The last line: take the newline before it instead.
          [
            Math.max(0, lineStart - (yaml[lineStart - 2] === "\r" ? 2 : 1)),
            yaml.length,
          ]
        : [lineStart, newlineAfter + 1];
    edits.push({ start: offset + start, end: offset + end, text: "" });
    changes.push({ change: "archived", from: value, to: null });
  }
  return { edits, changes };
}

/** A string as a YAML scalar, plain when the original was and it's safe. */
function yamlString(value: string, original: Scalar): string {
  return original.type === "PLAIN" && /^[\w./-]+$/.test(value)
    ? value
    : JSON.stringify(value);
}

/** Applies edits that don't overlap, from the end of the text backwards. */
function applyEdits(text: string, edits: readonly Edit[]): string {
  let result = text;
  for (const edit of [...edits].sort((a, b) => b.start - a.start)) {
    result = result.slice(0, edit.start) + edit.text + result.slice(edit.end);
  }
  return result;
}

/** A relative path as a link URL, each segment percent-encoded. */
function encodePath(path: string): string {
  return path.split(sep).join("/").split("/").map(encodeURIComponent).join("/");
}

/** The text of the last heading at or above `line`. */
function sectionAt(outline: MarkdownOutline, line: number): string | undefined {
  return outline.headings.findLast((h) => h.line <= line)?.text.trim();
}

async function readIfFile(path: string): Promise<string | undefined> {
  return (await isFile(path)) ? readFile(path, "utf8") : undefined;
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

import { dirname, resolve } from "node:path";
import { type Outlines, resolveLink } from "../markdown/links.ts";
import type { MarkdownOutline } from "../markdown/parse.ts";
import { displayPath, type Finding } from "./findings.ts";
import { bulletLines, type LogEntry, logOperations, readLog } from "./log.ts";

/** The PARA folders that hold pages, in filing order. */
export const paraFolders = [
  "projects",
  "areas",
  "resources",
  "archives",
] as const;

export type ParaFolder = (typeof paraFolders)[number];

/** The PARA folder that holds `file`, a path from the wiki root, if one does. */
export function paraFolderOf(file: string): ParaFolder | undefined {
  const [top] = file.split("/");
  return paraFolders.find((folder) => folder === top);
}

/** The index section that lists each folder's pages. */
export const indexSections: Record<ParaFolder, string> = {
  projects: "Projects",
  areas: "Areas",
  resources: "Resources",
  archives: "Archives",
};

/** The index and log, at the wiki root. */
export const indexFile = "index.md";
export const logFile = "log.md";

/** The index section that queues captured sources. */
const queueSection = "Sources awaiting ingest";

export type Page = {
  path: string;
  folder: ParaFolder;
  /** The page's front matter, when it has a block that parses to a mapping. */
  frontMatter: Record<string, unknown> | undefined;
};

export type Source = {
  path: string;
  /** Whether the source's front matter matches the source schema. */
  validFrontMatter: boolean;
};

export type WikiFiles = {
  root: string;
  pages: Page[];
  sources: Source[];
  /** The index and log, as text, or `undefined` when the file is missing. */
  index: { path: string; text: string | undefined };
  log: { path: string; text: string | undefined };
  outlines: Outlines;
};

/** A property each PARA folder requires of its pages. */
const folderRules: Partial<
  Record<ParaFolder, { property: string; message: string }>
> = {
  projects: {
    property: "goal",
    message:
      "A page in projects needs a goal: one fixed link to the build outcome it serves",
  },
  archives: {
    property: "archived",
    message: "A page in archives needs the date it was archived",
  },
};

/**
 * The structure rules: folder rules, orphans, index coverage, capture and
 * ingest of sources, and log headings. Links and front matter are checked
 * elsewhere.
 */
export async function checkStructure(wiki: WikiFiles): Promise<Finding[]> {
  const log = wiki.log.text === undefined ? [] : readLog(wiki.log.text);
  return [
    ...checkFolderRules(wiki),
    ...(await checkIndexCoverage(wiki)),
    ...(await checkSources(wiki, log)),
    ...checkLogHeadings(wiki, log),
  ];
}

function checkFolderRules(wiki: WikiFiles): Finding[] {
  const findings: Finding[] = [];
  for (const page of wiki.pages) {
    const rule = folderRules[page.folder];
    if (!rule || !page.frontMatter) continue;
    if (page.frontMatter[rule.property] === undefined) {
      findings.push({
        rule: "folder-rule",
        file: displayPath(wiki.root, page.path),
        property: rule.property,
        message: rule.message,
      });
    }
  }
  return findings;
}

/**
 * Reports each page the index doesn't link to: as an orphan when no other
 * page links to it either, otherwise as missing from the index.
 */
async function checkIndexCoverage(wiki: WikiFiles): Promise<Finding[]> {
  const linkedFromPages = new Set<string>();
  for (const page of wiki.pages) {
    for (const target of await targets(page.path, wiki.outlines)) {
      if (target !== page.path) linkedFromPages.add(target);
    }
  }
  const indexed = new Set(await indexTargets(wiki));
  const findings: Finding[] = [];
  for (const page of wiki.pages) {
    if (indexed.has(page.path)) continue;
    const file = displayPath(wiki.root, page.path);
    findings.push(
      linkedFromPages.has(page.path)
        ? {
            rule: "index-missing",
            file,
            message: `No line in the index links to this page; add one under "${indexSections[page.folder]}"`,
          }
        : {
            rule: "orphan",
            file,
            message:
              "Nothing links to this page and the index doesn't list it, so nothing reaches it",
          },
    );
  }
  return findings;
}

/**
 * Reports sources that aren't captured, and captured sources that aren't
 * ingested yet. An uncaptured source is a job for capture first, so it isn't
 * also reported as uningested.
 */
async function checkSources(
  wiki: WikiFiles,
  log: LogEntry[],
): Promise<Finding[]> {
  const queued = new Set(await indexTargets(wiki, queueSection));
  const cited = new Set<string>();
  for (const page of wiki.pages) {
    const raw = page.frontMatter?.raw;
    if (!Array.isArray(raw)) continue;
    for (const path of raw) {
      if (typeof path === "string")
        cited.add(resolve(dirname(page.path), path));
    }
  }
  const logOutline =
    wiki.log.text === undefined
      ? undefined
      : await wiki.outlines.get(wiki.log.path);
  const sourceEntries = log.filter((entry) => entry.operation === "source");
  const skipped = log.map((entry) => bulletLines(entry, "Skipped"));

  const findings: Finding[] = [];
  for (const source of wiki.sources) {
    const file = displayPath(wiki.root, source.path);
    const names = (lines: LogEntry["body"]) =>
      logOutline !== undefined &&
      linesName(wiki, logOutline, lines, source.path);
    const ingested =
      cited.has(source.path) || skipped.some((lines) => names(lines));

    const missing: string[] = [];
    if (!source.validFrontMatter) missing.push("valid source front matter");
    if (!ingested && !queued.has(source.path)) {
      missing.push(`a line under "${queueSection}" in the index`);
    }
    if (!sourceEntries.some((entry) => names(entry.body))) {
      missing.push("a source log entry naming it");
    }
    if (missing.length > 0) {
      findings.push({
        rule: "uncaptured-source",
        file,
        message: `Not captured yet: it lacks ${listed(missing)}. Capture it.`,
      });
    } else if (!ingested) {
      findings.push({
        rule: "uningested-source",
        file,
        message:
          "Not ingested yet: no page lists it in raw and no log entry's Skipped bullet names it",
      });
    }
  }
  return findings;
}

/** Joins items as prose: "a", "a and b", "a, b and c". */
function listed(items: string[]): string {
  return items.length < 2
    ? items.join("")
    : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

function checkLogHeadings(wiki: WikiFiles, log: LogEntry[]): Finding[] {
  const file = displayPath(wiki.root, wiki.log.path);
  return log
    .filter((entry) => entry.operation === undefined)
    .map((entry) => ({
      rule: "log-heading",
      file,
      line: entry.line,
      message: `"${entry.heading}" isn't a log heading: write "## [YYYY-MM-DD] <operation> | <Title>", where the operation is one of ${logOperations.join(", ")}`,
    }));
}

/**
 * Whether the given log lines name `source`: with a link to it, or with its
 * path from the wiki root written out, such as `raw/2026-12-04-x.md`.
 */
function linesName(
  wiki: WikiFiles,
  logOutline: MarkdownOutline,
  lines: LogEntry["body"],
  source: string,
): boolean {
  const path = displayPath(wiki.root, source);
  const numbers = new Set(lines.map((l) => l.line));
  return (
    lines.some((l) => l.text.includes(path)) ||
    logOutline.links.some(
      (link) =>
        numbers.has(link.line) && targetOf(wiki.log.path, link.url) === source,
    )
  );
}

/**
 * The files the index links to, in every section or only in the section with
 * the given heading.
 */
async function indexTargets(
  wiki: WikiFiles,
  section?: string,
): Promise<string[]> {
  if (wiki.index.text === undefined) return [];
  const outline = await wiki.outlines.get(wiki.index.path);
  return outline.links
    .filter(
      (link) =>
        section === undefined ||
        sectionAt(outline, link.line)?.toLowerCase() === section.toLowerCase(),
    )
    .flatMap((link) => targetOf(wiki.index.path, link.url) ?? []);
}

/** The text of the last heading at or above `line`. */
function sectionAt(outline: MarkdownOutline, line: number): string | undefined {
  return outline.headings.findLast((h) => h.line <= line)?.text.trim();
}

/** The files the links in `file` point at. */
async function targets(file: string, outlines: Outlines): Promise<string[]> {
  return (await outlines.get(file)).links.flatMap(
    (link) => targetOf(file, link.url) ?? [],
  );
}

/** The file a link points at, or `undefined` for a link that isn't relative. */
function targetOf(file: string, url: string): string | undefined {
  const link = resolveLink(file, url);
  return typeof link === "object" ? link.target : undefined;
}

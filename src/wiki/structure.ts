import { dirname, resolve } from "node:path";
import { type Outlines, resolveLink } from "../markdown/links.ts";
import type { MarkdownOutline } from "../markdown/parse.ts";
import { displayPath, type Finding } from "./findings.ts";
import { bulletLines, type LogEntry, logOperations, readLog } from "./log.ts";

export const paraFolders = [
  "projects",
  "areas",
  "resources",
  "archives",
] as const;

export type ParaFolder = (typeof paraFolders)[number];

export function paraFolderOf(file: string): ParaFolder | undefined {
  const [top] = file.split("/");
  return paraFolders.find((folder) => folder === top);
}

export const indexSections: Record<ParaFolder, string> = {
  projects: "Projects",
  areas: "Areas",
  resources: "Resources",
  archives: "Archives",
};

export const indexFile = "index.md";
export const logFile = "log.md";

const queueSection = "Sources awaiting ingest";

export type Page = {
  path: string;
  folder: ParaFolder;
  frontMatter: Record<string, unknown> | undefined;
};

export function frontMatterPaths(
  page: Pick<Page, "path" | "frontMatter">,
  key: "raw" | "promoted-to",
): string[] {
  const value = page.frontMatter?.[key];
  return Array.isArray(value)
    ? value
        .filter((path): path is string => typeof path === "string")
        .map((path) => resolve(dirname(page.path), path))
    : [];
}

export type Source = {
  path: string;
  validFrontMatter: boolean;
};

export type WikiFiles = {
  root: string;
  pages: Page[];
  sources: Source[];
  index: { path: string; text: string | undefined };
  log: { path: string; text: string | undefined };
  outlines: Outlines;
};

const folderRules: Partial<
  Record<ParaFolder, { property: string; message: string }>
> = {
  projects: {
    property: "objective",
    message:
      "A page in projects needs an objective: one fixed link to the build outcome it serves",
  },
  archives: {
    property: "archived",
    message: "A page in archives needs the date it was archived",
  },
};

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
  const logLinks =
    wiki.log.text === undefined
      ? []
      : (await wiki.outlines.get(wiki.log.path)).links;
  const sourceEntries = log.filter((entry) => entry.operation === "source");
  const skipped = log.map((entry) => bulletLines(entry, "Skipped"));

  const findings: Finding[] = [];
  for (const source of wiki.sources) {
    const file = displayPath(wiki.root, source.path);
    const names = (lines: LogEntry["body"]) =>
      linesName(wiki, logLinks, lines, source.path);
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
      message: `"${entry.heading}" isn't a log heading: write "## [YYYY-MM-DD] <operation> | <Title>", where the operation is one of ${logOperations.join(", ")}, so that \`grep "^## \\[" docs/research/log.md | tail -5\` lists the last five entries`,
    }));
}

function linesName(
  wiki: WikiFiles,
  logLinks: MarkdownOutline["links"],
  lines: LogEntry["body"],
  source: string,
): boolean {
  const path = displayPath(wiki.root, source);
  const numbers = new Set(lines.map((l) => l.line));
  return (
    lines.some((l) => l.text.includes(path)) ||
    logLinks.some(
      (link) =>
        numbers.has(link.line) && targetOf(wiki.log.path, link.url) === source,
    )
  );
}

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

function sectionAt(outline: MarkdownOutline, line: number): string | undefined {
  return outline.headings.findLast((h) => h.line <= line)?.text.trim();
}

async function targets(file: string, outlines: Outlines): Promise<string[]> {
  return (await outlines.get(file)).links.flatMap(
    (link) => targetOf(file, link.url) ?? [],
  );
}

function targetOf(file: string, url: string): string | undefined {
  const link = resolveLink(file, url);
  return link.kind === "relative" ? link.target : undefined;
}

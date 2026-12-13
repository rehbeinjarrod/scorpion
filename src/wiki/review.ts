import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { Outlines, resolveLink } from "../markdown/links.ts";
import { displayPath } from "./findings.ts";
import { markdownFiles } from "./lint.ts";
import { bulletLines, type LogEntry, openingLine, readLog } from "./log.ts";
import { logFile, type ParaFolder, paraFolders } from "./structure.ts";

export const staleAreaDays = 90;

type EntryRef = { line: number; heading: string };

export type AreaTouch =
  | { by: "entry"; heading: string; date: string }
  | { by: "page-date"; date: string }
  | { by: "nothing" };

export type ReviewReport = {
  date: string;
  drafts: {
    page: string;
    disputedLine: boolean;
    undoableIngests: EntryRef[];
  }[];
  disputed: { page: string }[];
  projects: { page: string; objective: string | null }[];
  areas: {
    page: string;
    touch: AreaTouch;
    days: number | null;
    stale: boolean;
  }[];
};

type ReviewPage = {
  path: string;
  folder: ParaFolder;
  frontMatter: Record<string, unknown>;
  body: string;
};

type LoggedEntry = {
  entry: LogEntry;
  pages: Set<string>;
  sources: Set<string>;
  rejected: Set<string>;
};

const disputedMarker = /^[^\S\n]*(?:>[^\S\n]*)*Disputed \d{4}-\d{2}-\d{2}:/mu;

export async function reviewWiki(
  root: string,
  date: string,
): Promise<ReviewReport> {
  const pages = (await readPages(root)).filter((p) => p.folder !== "archives");
  const log = await readLogEntries(join(root, logFile));
  const rejected = rejectedIngests(log);
  const listing = (page: ReviewPage) =>
    log.filter((e) => e.pages.has(page.path)).map((e) => e.entry);
  const show = (page: ReviewPage) => displayPath(root, page.path);

  const report: ReviewReport = {
    date,
    drafts: [],
    disputed: [],
    projects: [],
    areas: [],
  };
  for (const page of pages) {
    const entries = listing(page);
    const { status, objective } = page.frontMatter;
    if (status === "draft") {
      report.drafts.push({
        page: show(page),
        disputedLine: disputedMarker.test(page.body),
        undoableIngests: undoableIngests(entries),
      });
    } else if (status === "disputed") {
      report.disputed.push({ page: show(page) });
    }
    if (page.folder === "projects") {
      report.projects.push({
        page: show(page),
        objective: typeof objective === "string" ? objective : null,
      });
    }
    if (page.folder === "areas") {
      report.areas.push({
        page: show(page),
        ...lastTouch(page, entries, rejected, date),
      });
    }
  }
  return report;
}

function undoableIngests(entries: LogEntry[]): EntryRef[] {
  const lastReview = entries.findLastIndex((e) => e.operation === "review");
  return entries
    .slice(lastReview + 1)
    .filter((e) => e.operation === "ingest" && unwatched(e))
    .map((e) => ({ line: e.line, heading: e.heading }));
}

function lastTouch(
  page: ReviewPage,
  entries: LogEntry[],
  rejected: Set<LogEntry>,
  date: string,
): Omit<ReviewReport["areas"][number], "page"> {
  const entry = latestDated(
    entries.filter(
      (e) =>
        (e.operation === "ingest" || e.operation === "query") &&
        !rejected.has(e),
    ),
  );
  const created = page.frontMatter.date;
  const touch: AreaTouch =
    entry?.date !== undefined
      ? { by: "entry", heading: entry.heading, date: entry.date }
      : typeof created === "string"
        ? { by: "page-date", date: created }
        : { by: "nothing" };
  const days = touch.by === "nothing" ? null : daysBetween(touch.date, date);
  return {
    touch,
    days,
    stale: days === null || days >= staleAreaDays,
  };
}

function latestDated(entries: LogEntry[]): LogEntry | undefined {
  let latest: LogEntry | undefined;
  for (const entry of entries) {
    if ((entry.date ?? "") >= (latest?.date ?? "")) latest = entry;
  }
  return latest;
}

const unwatchedOpening = /\bunwatched\b/i;
const legacyUnwatchedOpening = /started by the model/i;

function unwatched(entry: LogEntry): boolean {
  const opening = openingLine(entry);
  return unwatchedOpening.test(opening) || legacyUnwatchedOpening.test(opening);
}

function rejectedIngests(log: LoggedEntry[]): Set<LogEntry> {
  const rejected = new Set<LogEntry>();
  log.forEach(({ entry, sources }, i) => {
    if (entry.operation !== "ingest" || !unwatched(entry)) return;
    const undone = log
      .slice(i + 1)
      .some(
        (later) =>
          later.entry.operation === "review" &&
          [...sources].some((source) => later.rejected.has(source)),
      );
    if (undone) rejected.add(entry);
  });
  return rejected;
}

async function readPages(root: string): Promise<ReviewPage[]> {
  const pages: ReviewPage[] = [];
  for (const folder of paraFolders) {
    for (const path of await markdownFiles(join(root, folder))) {
      const frontMatter = readFrontMatter(await readFile(path, "utf8"));
      if (!frontMatter.ok || !isMapping(frontMatter.data)) continue;
      const { data, body } = frontMatter;
      pages.push({ path, folder, frontMatter: data, body });
    }
  }
  return pages;
}

async function readLogEntries(logPath: string): Promise<LoggedEntry[]> {
  let text: string;
  try {
    text = await readFile(logPath, "utf8");
  } catch {
    return [];
  }
  const links = (await new Outlines().get(logPath)).links;
  const linked = (lines: LogEntry["body"]) => {
    const numbers = new Set(lines.map((l) => l.line));
    const files = new Set<string>();
    for (const link of links) {
      if (!numbers.has(link.line)) continue;
      const resolved = resolveLink(logPath, link.url);
      if (resolved.kind === "relative") files.add(resolved.target);
    }
    return files;
  };
  return readLog(text).map((entry) => ({
    entry,
    pages: linked(bulletLines(entry, "Pages")),
    sources: linked(bulletLines(entry, "Source")),
    rejected: linked(
      bulletLines(entry, "Skipped").filter((l) => /\brejected\b/i.test(l.text)),
    ),
  }));
}

function daysBetween(from: string, to: string): number {
  const day = 24 * 60 * 60 * 1000;
  return Math.round((Date.parse(to) - Date.parse(from)) / day);
}

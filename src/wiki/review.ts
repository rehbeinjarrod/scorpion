import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { readFrontMatter } from "../markdown/front-matter.ts";
import { Outlines, resolveLink } from "../markdown/links.ts";
import { displayPath } from "./findings.ts";
import { markdownFiles } from "./lint.ts";
import { bulletLines, type LogEntry, openingLine, readLog } from "./log.ts";
import { logFile, type ParaFolder, paraFolders } from "./structure.ts";

/** How many days without an ingest or filed query make an area stale. */
export const staleAreaDays = 90;

/** A log entry, named by its heading and line. */
type EntryRef = { line: number; heading: string };

/**
 * What the weekly review settles, as of `date`: the pages to accept or
 * reject, the projects whose goals to check, and when each area was last
 * touched. Archived pages are point-in-time records, so the review leaves
 * them out apart from moves. Nothing here changes a file; the review skill
 * acts on it.
 */
export type ReviewReport = {
  date: string;
  /**
   * Draft pages, each with the unwatched ingest entries since the last
   * review entry that lists it: the ingests a rejection undoes. A watched
   * ingest leaves a draft a draft, but isn't undone.
   * `disputedLine` says the body carries a Disputed line, so accepting the
   * page means `disputed`.
   */
  drafts: { page: string; disputedLine: boolean; ingests: EntryRef[] }[];
  disputed: { page: string }[];
  projects: { page: string; goal: string | null }[];
  /**
   * Every area with the date of the last ingest or query entry that lists it
   * under Pages (`touchedBy` is that entry's heading), or else its `date`
   * (`touchedBy` is null). An ingest a later review rejected doesn't count.
   * An area with neither is stale, with no date.
   */
  areas: {
    page: string;
    lastTouched: string | null;
    touchedBy: string | null;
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

/** A log entry with the files some of its bullets link. */
type LoggedEntry = {
  entry: LogEntry;
  /** The files its Pages bullet links. */
  pages: Set<string>;
  /** The files its Source bullet links. */
  sources: Set<string>;
  /** The files linked on lines of its Skipped bullet that say "rejected". */
  rejected: Set<string>;
};

const disputedLine = /^[^\S\n]*(?:>[^\S\n]*)*Disputed \d{4}-\d{2}-\d{2}:/mu;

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
    const { status, goal } = page.frontMatter;
    if (status === "draft") {
      report.drafts.push({
        page: show(page),
        disputedLine: disputedLine.test(page.body),
        ingests: ingestsSinceReview(entries),
      });
    } else if (status === "disputed") {
      report.disputed.push({ page: show(page) });
    }
    if (page.folder === "projects") {
      report.projects.push({
        page: show(page),
        goal: typeof goal === "string" ? goal : null,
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

/** The unwatched ingests after the last review entry in `entries`. */
function ingestsSinceReview(entries: LogEntry[]): EntryRef[] {
  const lastReview = entries.findLastIndex((e) => e.operation === "review");
  return entries
    .slice(lastReview + 1)
    .filter((e) => e.operation === "ingest" && unwatched(e))
    .map((e) => ({ line: e.line, heading: e.heading }));
}

/** When an area was last touched by an ingest or filed query, as of `date`. */
function lastTouch(
  page: ReviewPage,
  entries: LogEntry[],
  rejected: Set<LogEntry>,
  date: string,
): Omit<ReviewReport["areas"][number], "page"> {
  let touch: LogEntry | undefined;
  for (const e of entries) {
    if (e.operation !== "ingest" && e.operation !== "query") continue;
    if (rejected.has(e)) continue;
    if (touch?.date === undefined || (e.date ?? "") >= touch.date) touch = e;
  }
  const created = page.frontMatter.date;
  const lastTouched =
    touch?.date ?? (typeof created === "string" ? created : null);
  const days = lastTouched === null ? null : daysBetween(lastTouched, date);
  return {
    lastTouched,
    touchedBy: touch?.heading ?? null,
    days,
    stale: days === null || days >= staleAreaDays,
  };
}

/**
 * Whether an ingest entry's opening line says it was unwatched: "Unwatched,
 * so its pages are drafts.", or the older "Started by the model, so its
 * pages are drafts." that earlier entries keep.
 */
function unwatched(entry: LogEntry): boolean {
  return /\bunwatched\b|started by the model/i.test(openingLine(entry));
}

/**
 * The unwatched ingest entries a later review rejected: a `review`
 * entry after them names their source as rejected under Skipped.
 */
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

/** Every page in a PARA folder whose front matter parses to a mapping. */
async function readPages(root: string): Promise<ReviewPage[]> {
  const pages: ReviewPage[] = [];
  for (const folder of paraFolders) {
    for (const path of await markdownFiles(join(root, folder))) {
      const frontMatter = readFrontMatter(await readFile(path, "utf8"));
      if (!frontMatter.ok) continue;
      const { data, body } = frontMatter;
      if (typeof data !== "object" || data === null || Array.isArray(data)) {
        continue;
      }
      pages.push({
        path,
        folder,
        frontMatter: data as Record<string, unknown>,
        body,
      });
    }
  }
  return pages;
}

/** Each log entry, in order, with the files some of its bullets link. */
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
      const target = resolveLink(logPath, link.url);
      if (typeof target === "object") files.add(target.target);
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

/** Whole days from `from` to `to`, both written YYYY-MM-DD. */
function daysBetween(from: string, to: string): number {
  const day = 24 * 60 * 60 * 1000;
  return Math.round((Date.parse(to) - Date.parse(from)) / day);
}

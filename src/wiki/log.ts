import { isoDate } from "../schemas/common.ts";

/** The operations a log entry can record. */
export const logOperations = [
  "source",
  "ingest",
  "query",
  "lint",
  "review",
  "move",
  "promote",
] as const;

type LogOperation = (typeof logOperations)[number];

/** One `## ` heading in the log and the lines up to the next one. */
export type LogEntry = {
  /** The heading's line, counted from 1. */
  line: number;
  /** The heading line as written, without surrounding whitespace. */
  heading: string;
  /** The operation, when the heading is in the agreed form. */
  operation: LogOperation | undefined;
  /** The heading's date, when the heading is in the agreed form. */
  date: string | undefined;
  /** The heading's title, after the `|`, when the heading is in the agreed form. */
  title: string | undefined;
  /** The lines after the heading, up to the next entry. */
  body: { line: number; text: string }[];
};

/** Matches a trimmed heading, so its title is never blank. */
const headingForm = /^## \[(\d{4}-\d{2}-\d{2})\] ([a-z]+) \| (.+)$/;

/**
 * Splits the log into entries at each heading outside a fenced code block
 * that is level two or looks like an entry (it opens with `[`), so an entry
 * written at the wrong level is still found and reported. Text before the
 * first entry, such as the title, belongs to none.
 */
export function readLog(text: string): LogEntry[] {
  const entries: LogEntry[] = [];
  let fence: string | undefined;
  text.split(/\r?\n/).forEach((content, index) => {
    const line = index + 1;
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(content)?.[1];
    if (fence === undefined && marker !== undefined) {
      fence = marker;
    } else if (
      fence !== undefined &&
      marker !== undefined &&
      marker[0] === fence[0] &&
      marker.length >= fence.length &&
      content.trim() === marker
    ) {
      fence = undefined;
    } else if (fence === undefined && /^(## |#{1,6} +\[)/.test(content)) {
      const heading = content.trim();
      const match = parseHeading(heading);
      entries.push({
        line,
        heading,
        operation: match?.operation,
        date: match?.date,
        title: match?.title,
        body: [],
      });
      return;
    }
    entries.at(-1)?.body.push({ line, text: content });
  });
  return entries;
}

/**
 * The heading's date, operation and title, or `undefined` when it isn't in
 * the agreed form.
 */
function parseHeading(
  heading: string,
): { date: string; operation: LogOperation; title: string } | undefined {
  const match = headingForm.exec(heading);
  if (!match?.[1] || !isoDate.safeParse(match[1]).success) return undefined;
  const operation = logOperations.find((op) => op === match[2]);
  return operation === undefined
    ? undefined
    : { date: match[1], operation, title: match[3] ?? "" };
}

/**
 * The URL a `source` entry names as waiting to be clipped: its title, when
 * its body opens with a line starting "Not captured:". Capture writes one
 * when it couldn't get a page's full text, titled after the page's URL, and
 * puts nothing in `raw/`.
 */
export function waitingToBeClipped(entry: LogEntry): string | undefined {
  return entry.operation === "source" &&
    /^\s*not captured:/i.test(openingLine(entry))
    ? entry.title
    : undefined;
}

/** The first non-blank line of an entry's body, or "" when it has none. */
export function openingLine(entry: LogEntry): string {
  return entry.body.find((l) => l.text.trim() !== "")?.text ?? "";
}

/**
 * The body lines of an entry's bullet with the given bold name, such as
 * `Skipped` or `Pages`: the bullet itself and what continues it, up to the
 * next top-level bullet.
 */
export function bulletLines(entry: LogEntry, name: string): LogEntry["body"] {
  const lines: LogEntry["body"] = [];
  let inside = false;
  for (const bodyLine of entry.body) {
    if (/^[-*+] /.test(bodyLine.text)) {
      inside = bodyLine.text.startsWith(`**${name}**`, 2);
    }
    if (inside) lines.push(bodyLine);
  }
  return lines;
}

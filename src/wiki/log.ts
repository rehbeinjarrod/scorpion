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
  /** The lines after the heading, up to the next entry. */
  body: { line: number; text: string }[];
};

const headingForm = /^## \[(\d{4}-\d{2}-\d{2})\] ([a-z]+) \| (.*\S.*)$/;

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
      entries.push({
        line,
        heading,
        operation: operationOf(heading),
        body: [],
      });
      return;
    }
    entries.at(-1)?.body.push({ line, text: content });
  });
  return entries;
}

/** The heading's operation, or `undefined` when it isn't in the agreed form. */
function operationOf(heading: string): LogOperation | undefined {
  const match = headingForm.exec(heading);
  if (!match || !isoDate.safeParse(match[1]).success) return undefined;
  return logOperations.find((operation) => operation === match[2]);
}

/**
 * The body lines of an entry's Skipped bullet: the bullet itself and what
 * continues it, up to the next top-level bullet.
 */
export function skippedLines(entry: LogEntry): LogEntry["body"] {
  const lines: LogEntry["body"] = [];
  let inside = false;
  for (const bodyLine of entry.body) {
    if (/^[-*+] /.test(bodyLine.text)) {
      inside = /^[-*+] \*\*Skipped\*\*/.test(bodyLine.text);
    }
    if (inside) lines.push(bodyLine);
  }
  return lines;
}

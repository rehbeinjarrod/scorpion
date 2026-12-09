import { isoDate } from "../schemas/common.ts";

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

export type LogEntry = {
  line: number;
  heading: string;
  operation: LogOperation | undefined;
  date: string | undefined;
  title: string | undefined;
  body: { line: number; text: string }[];
};

const headingForm = /^## \[(\d{4}-\d{2}-\d{2})\] ([a-z]+) \| (.+)$/;

const levelTwoOrBracketedHeading = /^(## |#{1,6} +\[)/;

const notCapturedOpening = /^\s*not captured:/i;

export function readLog(text: string): LogEntry[] {
  const entries: LogEntry[] = [];
  const inFence = fenceTracker();
  text.split(/\r?\n/).forEach((content, index) => {
    const line = index + 1;
    if (!inFence(content) && levelTwoOrBracketedHeading.test(content)) {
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

function fenceTracker(): (line: string) => boolean {
  let fence: string | undefined;
  return (line) => {
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker === undefined) return fence !== undefined;
    if (fence === undefined) {
      fence = marker;
    } else if (
      marker[0] === fence[0] &&
      marker.length >= fence.length &&
      line.trim() === marker
    ) {
      fence = undefined;
    }
    return true;
  };
}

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

export function waitingToBeClipped(entry: LogEntry): string | undefined {
  return entry.operation === "source" &&
    notCapturedOpening.test(openingLine(entry))
    ? entry.title
    : undefined;
}

export function openingLine(entry: LogEntry): string {
  return entry.body.find((l) => l.text.trim() !== "")?.text ?? "";
}

export function bulletLines(entry: LogEntry, name: string): LogEntry["body"] {
  const lines: LogEntry["body"] = [];
  let inside = false;
  for (const bodyLine of entry.body) {
    const bullet = /^[-*+] (.*)$/s.exec(bodyLine.text)?.[1];
    if (bullet !== undefined) inside = bullet.startsWith(`**${name}**`);
    if (inside) lines.push(bodyLine);
  }
  return lines;
}

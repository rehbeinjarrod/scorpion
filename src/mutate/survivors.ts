import type { Report } from "./stryker.ts";

/** A mutant no test notices. */
export type Survivor = {
  /** Path from the repo root, with forward slashes. */
  file: string;
  line: number;
  /** Whether tests ran it and passed, or none reaches it. */
  status: "survived" | "no-coverage";
  original: string;
  replacement: string;
};

type Location = Report["files"][string]["mutants"][number]["location"];

/** Every survivor in the report, by file and line. */
export function listSurvivors(report: Report): Survivor[] {
  return Object.entries(report.files)
    .flatMap(([file, { source, mutants }]) =>
      mutants.flatMap(({ status, location, replacement = "" }) => {
        const named = survivorStatus(status);
        if (named === undefined) return [];
        return {
          file,
          line: location.start.line,
          status: named,
          original: textAt(source, location),
          replacement,
        };
      }),
    )
    .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

function survivorStatus(status: string): Survivor["status"] | undefined {
  if (status === "Survived") return "survived";
  if (status === "NoCoverage") return "no-coverage";
  return undefined;
}

/**
 * The percentage of mutants the tests detect, by failing or by running out of
 * time, or null when there are none. A mutant that couldn't run counts as
 * neither, as in StrykerJS's own score.
 */
export function mutationScore(report: Report): number | null {
  const statuses = Object.values(report.files).flatMap(({ mutants }) =>
    mutants.map(({ status }) => status),
  );
  const detected = statuses.filter((s) => s === "Killed" || s === "Timeout");
  const undetected = statuses.filter((s) => survivorStatus(s) !== undefined);
  const total = detected.length + undetected.length;
  return total === 0 ? null : (100 * detected.length) / total;
}

/** The source between two positions, whose lines and columns count from 1. */
function textAt(source: string, { start, end }: Location): string {
  const lines = source.split("\n").slice(start.line - 1, end.line);
  // The end first, as the start can be on the same line.
  lines.push((lines.pop() ?? "").slice(0, end.column - 1));
  lines.unshift((lines.shift() ?? "").slice(start.column - 1));
  return lines.join("\n");
}

import type { Mutant, Report } from "./stryker.ts";

/** A mutant no test notices. */
export type Survivor = {
  /** Path from the repo root, with forward slashes. */
  file: string;
  /** The line it starts on. */
  line: number;
  /** Whether tests ran it and passed, or none reaches it. */
  status: "survived" | "no-coverage";
  original: string;
  replacement: string;
};

/** Every survivor in the report, by file and line. */
export function listSurvivors(report: Report): Survivor[] {
  return Object.entries(report.files)
    .flatMap(([file, { source, mutants }]) =>
      mutants.flatMap(({ status, location, replacement }) => {
        const named = survivorStatus(status);
        if (named === undefined) return [];
        const original = source.slice(
          offsetOf(source, location.start),
          offsetOf(source, location.end),
        );
        const { line } = location.start;
        return { file, line, status: named, original, replacement };
      }),
    )
    .sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line);
}

function survivorStatus(
  status: Mutant["status"],
): Survivor["status"] | undefined {
  if (status === "Survived") return "survived";
  if (status === "NoCoverage") return "no-coverage";
  return undefined;
}

/**
 * The percentage of mutants the tests detect, by failing or by running out of
 * time; NaN, which is below no floor, when there are none. A mutant that
 * couldn't run counts as neither, as in StrykerJS's own score.
 */
export function mutationScore(report: Report): number {
  const statuses = Object.values(report.files).flatMap(({ mutants }) =>
    mutants.map(({ status }) => status),
  );
  const detected = statuses.filter((s) => s === "Killed" || s === "Timeout");
  const undetected = statuses.filter((s) => survivorStatus(s) !== undefined);
  return (100 * detected.length) / (detected.length + undetected.length);
}

/** Where a position is in the source, counted from 0. */
function offsetOf(
  source: string,
  { line, column }: Mutant["location"]["start"],
): number {
  return source
    .split("\n")
    .slice(0, line - 1)
    .reduce((offset, { length }) => offset + length + 1, column - 1);
}

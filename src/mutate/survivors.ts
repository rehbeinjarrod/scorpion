import type { Mutant, Report } from "./stryker.ts";

export type Survivor = {
  file: string;
  line: number;
  status: "survived" | "no-coverage";
  original: string;
  replacement: string;
};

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

const statusClass = {
  Killed: "detected",
  Timeout: "detected",
  Survived: "survived",
  NoCoverage: "no-coverage",
  CompileError: "unscored",
  RuntimeError: "unscored",
  Ignored: "unscored",
  Pending: "unscored",
} as const satisfies Record<
  Mutant["status"],
  Survivor["status"] | "detected" | "unscored"
>;

function survivorStatus(
  status: Mutant["status"],
): Survivor["status"] | undefined {
  const outcome = statusClass[status];
  if (outcome === "detected" || outcome === "unscored") return undefined;
  return outcome;
}

export function mutationScore(report: Report): number | undefined {
  const statuses = Object.values(report.files).flatMap(({ mutants }) =>
    mutants.map(({ status }) => status),
  );
  const detected = statuses.filter((s) => statusClass[s] === "detected").length;
  const undetected = statuses.filter(
    (s) => survivorStatus(s) !== undefined,
  ).length;
  const scored = detected + undetected;
  if (scored === 0) return undefined;
  return (100 * detected) / scored;
}

function offsetOf(
  source: string,
  { line, column }: Mutant["location"]["start"],
): number {
  return source
    .split("\n")
    .slice(0, line - 1)
    .reduce((offset, { length }) => offset + length + 1, column - 1);
}

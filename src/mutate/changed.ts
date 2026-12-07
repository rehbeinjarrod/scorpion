import type { ThrowawayClone } from "../git/clone.ts";
import type { ChangedLines } from "./scope.ts";
import {
  listMutants,
  type Mutant,
  type Report,
  runStryker,
} from "./stryker.ts";

type Location = Mutant["location"];

/**
 * Runs StrykerJS on the mutants that start or end on a changed line. That
 * takes in an expression of several lines with one changed, and leaves out a
 * function around the change. StrykerJS's own line ranges hold only mutants
 * that lie wholly inside one, so they are found first, without running tests.
 */
export async function mutateChanged(
  clone: ThrowawayClone,
  changed: ChangedLines,
): Promise<Report> {
  const found = onChangedLines(
    await listMutants(clone, [...changed.keys()]),
    changed,
  );
  const patterns = Object.entries(found.files).flatMap(([file, { mutants }]) =>
    outermost(mutants.map(({ location }) => location)).map(
      (location) => `${file}:${rangeOf(location)}`,
    ),
  );
  if (patterns.length === 0) return found;
  // A range also holds the mutants inside it, on lines that didn't change.
  return onChangedLines(await runStryker(clone, patterns), changed);
}

/** The report with only the mutants that start or end on a changed line. */
function onChangedLines(report: Report, changed: ChangedLines): Report {
  const files = Object.entries(report.files).map(([file, result]) => {
    const isChanged = (line: number) =>
      changed.get(file)?.some(({ start, end }) => start <= line && line <= end);
    const mutants = result.mutants.filter(
      ({ location: { start, end } }) =>
        isChanged(start.line) || isChanged(end.line),
    );
    return [file, { ...result, mutants }] as const;
  });
  return { files: Object.fromEntries(files) };
}

/** The locations that lie in no other, each once. */
function outermost(locations: readonly Location[]): Location[] {
  const kept: Location[] = [];
  // From the first start, and the last end among those that share one.
  const sorted = [...locations].sort(
    (a, b) => compare(a.start, b.start) || compare(b.end, a.end),
  );
  for (const location of sorted) {
    const last = kept.at(-1);
    if (!last || compare(location.end, last.end) > 0) kept.push(location);
  }
  return kept;
}

function compare(a: Location["start"], b: Location["start"]): number {
  return a.line - b.line || a.column - b.column;
}

/** A location as StrykerJS's patterns write it, with columns from 0. */
function rangeOf({ start, end }: Location): string {
  return `${start.line}:${start.column - 1}-${end.line}:${end.column - 1}`;
}

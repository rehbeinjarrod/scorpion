import type { ThrowawayClone } from "../git/clone.ts";
import type { ChangedLines } from "./scope.ts";
import {
  listMutants,
  type Mutant,
  type Report,
  runStryker,
} from "./stryker.ts";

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
    mutants.map(({ location }) => `${file}:${rangeOf(location)}`),
  );
  if (patterns.length === 0) return found;
  // A range also holds the mutants inside it, on lines that didn't change.
  return onChangedLines(
    await runStryker(clone, [...new Set(patterns)]),
    changed,
  );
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

/** A location as StrykerJS's patterns write it, with columns from 0. */
function rangeOf({ start, end }: Mutant["location"]): string {
  return `${start.line}:${start.column - 1}-${end.line}:${end.column - 1}`;
}

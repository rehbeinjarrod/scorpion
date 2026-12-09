import type { ThrowawayClone } from "../git/clone.ts";
import type { ChangedLines } from "./scope.ts";
import {
  listMutants,
  type Mutant,
  type Report,
  runStryker,
} from "./stryker.ts";

// StrykerJS's line ranges hold only mutants that lie wholly inside one, so
// the mutants are listed first, without running tests, then run by their own
// ranges.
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
  return onChangedLines(
    await runStryker(clone, [...new Set(patterns)]),
    changed,
  );
}

function onChangedLines(report: Report, changed: ChangedLines): Report {
  const files = Object.entries(report.files).map(([file, result]) => {
    const isChanged = (line: number) =>
      changed
        .get(file)
        ?.some(
          ({ firstLine, lastLine }) => firstLine <= line && line <= lastLine,
        );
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

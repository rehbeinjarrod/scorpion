import { realpath, writeFile } from "node:fs/promises";
import { join, sep } from "node:path";
import { type ThrowawayClone, withClone } from "../git/clone.ts";
import { displayPath } from "../markdown/links.ts";
import type {
  LedgerMutation,
  LedgerRow,
  StoryLedger,
} from "../schemas/ledger.ts";
import type { Finding } from "./check.ts";
import { readIfFile, readLedger, staleMutation, storyLabel } from "./ledger.ts";
import { type Outcome, runTests } from "./run-tests.ts";

export type PinnedOptions = {
  env: NodeJS.ProcessEnv;
  tempFolder: string;
  timeout: number;
};

type MutatedRow = LedgerRow & { mutation: LedgerMutation[] };

export async function checkPinned(
  paths: readonly string[],
  cwd: string,
  options: PinnedOptions,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const ledgers: { file: string; ledger: StoryLedger }[] = [];
  for (const path of paths) {
    const file = displayPath(cwd, path);
    const read = await readLedger(path, file);
    findings.push(...read.findings);
    if (read.ledger) ledgers.push({ file, ledger: read.ledger });
  }
  await withClone(cwd, options.env, options.tempFolder, async (clone) => {
    for (const { file, ledger } of ledgers) {
      for (const [index, row] of ledger.rows.entries()) {
        if (!hasMutations(row)) continue;
        const place = { file, property: `rows.${index}` };
        findings.push(...(await checkRow(clone, row, place, options.timeout)));
      }
    }
  });
  return findings;
}

function hasMutations(row: LedgerRow): row is MutatedRow {
  return row.mutation !== null;
}

async function checkRow(
  clone: ThrowawayClone,
  row: MutatedRow,
  { file, property }: { file: string; property: string },
  timeout: number,
): Promise<Finding[]> {
  const story = storyLabel(row);
  const { unmutated, run } = await prepareNamedTests(clone, row.tests, timeout);

  const blocked: Finding[] = [];
  for (const [t, test] of row.tests.entries()) {
    const outcome = unmutated[t];
    if (outcome === "passed") continue;
    const named = `the test "${test.name}" in ${test.file}`;
    blocked.push({
      rule: outcome === "failed" ? "test-fails" : "test-not-run",
      file,
      property: `${property}.tests.${t}`,
      message:
        outcome === "failed"
          ? `Story ${story} names ${named}, which fails with nothing mutated`
          : `Story ${story} names ${named}, which doesn't run: it is missing, skipped or todo, a hook fails, or its file doesn't load or finish`,
    });
  }
  const targets: {
    file: string;
    path: string;
    source: string;
    mutated: string;
  }[] = [];
  for (const [m, mutation] of row.mutation.entries()) {
    const path = await pathInClone(clone, mutation.file);
    const source = path === null ? null : await readIfFile(path);
    const place = { file, property: `${property}.mutation.${m}`, story };
    const stale = staleMutation(mutation, source, place);
    if (stale) blocked.push(stale);
    else if (path !== null && source !== null)
      targets.push({
        file: mutation.file,
        path,
        source,
        mutated: mutate(source, mutation),
      });
  }
  if (blocked.length > 0) return blocked;

  const findings: Finding[] = [];
  const catchers = new Set<number>();
  for (const [m, target] of targets.entries()) {
    let outcomes: Outcome[];
    await writeFile(target.path, target.mutated);
    try {
      outcomes = await run();
    } finally {
      await writeFile(target.path, target.source);
    }
    for (const [t, outcome] of outcomes.entries())
      if (outcome === "failed") catchers.add(t);
    if (outcomes.includes("failed")) continue;
    const notRun = outcomes.includes("not-run")
      ? "; with it applied, some didn't run, which doesn't count as catching it"
      : "";
    findings.push({
      rule: "mutation-uncaught",
      file,
      property: `${property}.mutation.${m}`,
      message: `Story ${story} has a mutation of ${target.file} that none of its named tests catches${notRun}`,
    });
  }
  for (const [t, named] of row.tests.entries()) {
    if (catchers.has(t)) continue;
    findings.push({
      rule: "test-catches-nothing",
      file,
      property: `${property}.tests.${t}`,
      message: `Story ${story} names the test "${named.name}" in ${named.file}, which catches none of the row's mutations`,
    });
  }
  return findings;
}

type NamedTests = {
  unmutated: Outcome[];
  run: () => Promise<Outcome[]>;
};

async function prepareNamedTests(
  clone: ThrowawayClone,
  tests: LedgerRow["tests"],
  timeout: number,
): Promise<NamedTests> {
  const run = (wholeFiles: ReadonlySet<string>) =>
    runNamedTests(clone, tests, timeout, wholeFiles);
  const filtered = await run(new Set());
  const wholeFiles = new Set(
    tests.filter((_, t) => filtered[t] === "not-run").map(({ file }) => file),
  );
  return {
    unmutated: wholeFiles.size > 0 ? await run(wholeFiles) : filtered,
    run: () => run(wholeFiles),
  };
}

async function runNamedTests(
  clone: ThrowawayClone,
  tests: LedgerRow["tests"],
  timeout: number,
  wholeFiles: ReadonlySet<string>,
): Promise<Outcome[]> {
  const files = [...new Set(tests.map((t) => t.file))];
  const byFile = new Map(
    await Promise.all(
      files.map(async (file) => {
        const names = tests.filter((t) => t.file === file).map((t) => t.name);
        const outcomes = await runTests(clone, file, names, {
          wholeFile: wholeFiles.has(file),
          timeout,
        });
        return [file, outcomes] as const;
      }),
    ),
  );
  return tests.map(
    ({ file, name }) => byFile.get(file)?.get(name) ?? "not-run",
  );
}

async function pathInClone(
  clone: ThrowawayClone,
  file: string,
): Promise<string | null> {
  try {
    const path = await realpath(join(clone.realRoot, file));
    return path.startsWith(clone.realRoot + sep) ? path : null;
  } catch {
    return null;
  }
}

function mutate(source: string, mutation: LedgerMutation): string {
  const start = source.indexOf(mutation.text);
  return (
    source.slice(0, start) +
    mutation.replacement +
    source.slice(start + mutation.text.length)
  );
}

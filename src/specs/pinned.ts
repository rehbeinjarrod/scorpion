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
  /** The environment git and the tests run in. */
  env: NodeJS.ProcessEnv;
  /** The folder the throwaway clone goes in. */
  tempFolder: string;
  /** How long one test file may run, in milliseconds. */
  timeout: number;
};

/** A row that has mutations to prove. */
type MutatedRow = LedgerRow & { mutation: LedgerMutation[] };

/**
 * Proves the rows of the ledgers at `paths` are pinned: in a throwaway clone
 * of the repo at `cwd`, applies each row's mutations one at a time and runs
 * the row's named tests. Each mutation must fail at least one of them, and
 * each of them must catch at least one mutation. A row that names no tests has
 * no mutations, and is skipped.
 */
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
  const tests = new NamedTests(clone, row.tests, timeout);

  // Until every test passes unmutated and every mutation applies, what the
  // tests catch says nothing about the row.
  const blocked: Finding[] = [];
  const unmutated = await tests.runUnmutated();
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
  /** The indexes of the tests that caught some mutation. */
  const catchers = new Set<number>();
  for (const [m, target] of targets.entries()) {
    let outcomes: Outcome[];
    await writeFile(target.path, target.mutated);
    try {
      outcomes = await tests.run();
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

/** A row's named tests, run together, one process for each file. */
class NamedTests {
  readonly #clone: ThrowawayClone;
  readonly #tests: LedgerRow["tests"];
  readonly #timeout: number;
  /** Files whose named tests Node's name filter doesn't reach. */
  readonly #wholeFiles = new Set<string>();

  constructor(
    clone: ThrowawayClone,
    tests: LedgerRow["tests"],
    timeout: number,
  ) {
    this.#clone = clone;
    this.#tests = tests;
    this.#timeout = timeout;
  }

  /**
   * Each test's outcome with nothing mutated, in the row's order. Finds the
   * files that must run whole, so call it before `run`.
   */
  async runUnmutated(): Promise<Outcome[]> {
    const outcomes = await this.run();
    for (const [t, { file }] of this.#tests.entries())
      if (outcomes[t] === "not-run") this.#wholeFiles.add(file);
    return this.#wholeFiles.size > 0 ? this.run() : outcomes;
  }

  /** Each test's outcome, in the row's order. */
  async run(): Promise<Outcome[]> {
    const files = [...new Set(this.#tests.map((t) => t.file))];
    const byFile = new Map(
      await Promise.all(
        files.map(async (file) => {
          const names = this.#tests
            .filter((t) => t.file === file)
            .map((t) => t.name);
          const outcomes = await runTests(this.#clone, file, names, {
            wholeFile: this.#wholeFiles.has(file),
            timeout: this.#timeout,
          });
          return [file, outcomes] as const;
        }),
      ),
    );
    return this.#tests.map(
      ({ file, name }) => byFile.get(file)?.get(name) ?? "not-run",
    );
  }
}

/**
 * The real path of a file in the clone, or null when it is missing or a link
 * takes it outside, where writing to it could change the checkout.
 */
async function pathInClone(
  clone: ThrowawayClone,
  file: string,
): Promise<string | null> {
  try {
    const path = await realpath(join(clone.root, file));
    return path.startsWith(clone.root + sep) ? path : null;
  } catch {
    return null;
  }
}

/** Replaces the one place the mutation's text appears. */
function mutate(source: string, mutation: LedgerMutation): string {
  const start = source.indexOf(mutation.text);
  return (
    source.slice(0, start) +
    mutation.replacement +
    source.slice(start + mutation.text.length)
  );
}

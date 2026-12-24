import type { Stats } from "node:fs";
import { stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { CloneError } from "../git/clone.ts";
import { GitError } from "../git/run.ts";
import { checkSpecs, type Finding } from "./check.ts";
import { checkClosure, closureFolders } from "./closure.ts";
import { ledgerNames } from "./ledger.ts";
import { checkPinned, type PinnedOptions, proveTouchedRows } from "./pinned.ts";
import { touchedLedgers } from "./touched.ts";

export type SpecsInput = {
  args: readonly string[];
  repoRoot: string;
  childEnv?: NodeJS.ProcessEnv;
  tempFolder?: string;
  testTimeout?: number;
};

export type SpecsOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const defaultSpecsPath = "docs/specs";

const defaultTestTimeout = 2 * 60 * 1000;

const usage = `Usage: specs <command> [options]

Commands:
  check [--specs <dir>]
                        Check every story ledger (*.ledger.json) in the
                        specs folder: it matches the ledger schema (which
                        requires mutations on every row that names tests),
                        each test it names is in a file that exists and
                        parses as TypeScript, as the string literal title
                        of a test( or it( call, and
                        each mutation's text appears exactly once in its
                        file. A ledger whose issue a landed spec in the
                        folder carries must also be named after that spec,
                        and have a row for each of its stories, none for a
                        story it lacks, and distinct part labels on every
                        row of a split story. Every landed spec must have
                        a ledger beside it, and be named in kebab-case
                        after its title. A superseded row's supersededBy
                        must name a landed spec whose ledger has a row for
                        its story, and for a split story its part, and be
                        listed in that spec's Supersedes section. Each line
                        of a landed spec's Supersedes section must name a
                        story or part of a landed ledger, by a story or part
                        of the spec's own, and that row's supersededBy must
                        name it back. A static read; nothing is run.
                        Prints JSON findings and exits 1 when there are
                        any. --specs defaults to ${defaultSpecsPath}.
  pinned (<ledger> | --base <ref> | --all)
                        Prove that the rows of one ledger, with --base of
                        each row a change touches, or with --all of every
                        ledger in ${defaultSpecsPath}, are pinned: run
                        each row's named tests, which must pass, then apply
                        its mutations one at a time and run them again.
                        Reports a mutation none of them catches, and a test
                        that catches no mutation, doesn't run, or fails with
                        nothing mutated. Skips a row that names no tests.
                        Works in a throwaway clone in the system temp
                        folder, holding the checkout's files as they
                        stand, uncommitted and untracked ones
                        included, but not ignored ones, so the checkout
                        never changes. Prints JSON findings and exits 1
                        when there are any; exits 2 when git fails. Needs a
                        ledger, --base or --all, and takes only one. Not a
                        step of check: the weekly workflow runs it with
                        --all.
                        With --base, finds the rows touched since HEAD's
                        merge base with <ref>, uncommitted and untracked
                        work included, in a ledger beside its landed spec,
                        leaving out superseded ones. A change in a file a
                        row names, but outside its tests, the code they use,
                        and its mutations' text and what surrounds it,
                        doesn't touch the row.
                        The JSON also holds settled, the touched rows whose
                        only cause is shared-code and whose proof has no
                        finding, each with its ledger, story and part when
                        split, and judge, the touched rows left to judge,
                        those that name no tests included.
                        Each row to judge also has
                        every cause that applies: row-edited, added ones
                        included; test-changed, when the whole call of a
                        test it names changed, was renamed or is gone;
                        shared-code, when code in its own file that a test
                        it names uses changed: a top-level declaration it
                        reaches by name, directly or through another, a
                        hook, declaration or setup statement of a describe
                        block or other callback around it, or a hook or setup statement at
                        the top of the file, where an import counts only as
                        its own line;
                        mutation-text, when a mutation's text no longer
                        appears exactly once in its file, or on an edited
                        row doesn't; mutation-surroundings, when a
                        mutation's text appears exactly once on both sides
                        but what surrounds it changed: in a JavaScript or
                        TypeScript file, the top-level statements it
                        overlaps, in a Markdown file, the text from the
                        heading above it to the next heading of any level,
                        and in any other file, nothing; file-unparsed,
                        when a test file it names, or a JavaScript or
                        TypeScript file it mutates, can't be parsed on
                        either side; and proof-finding, when its proof has
                        a finding. Rows left to judge don't change the
                        exit code. Makes no clone when no touched row names
                        tests.
  closure --base <ref>  Check a closure branch: diff HEAD against its merge
                        base with <ref> and report a branch that adds
                        no spec to docs/specs/, each changed path
                        outside ${closureFolders.join(" and ")}, each
                        changed or deleted file already in docs/specs/ but
                        a ledger, such as a landed spec, and each change to
                        a ledger other than one beside a spec the branch
                        adds, unless it only marks rows superseded: rows
                        compared one by one, each unchanged or gaining
                        supersededBy with no tests and null mutation and
                        evalCase. A file moved in from outside is reported
                        by its old path. Prints JSON findings and exits 1
                        when there are any; exits 2 when git fails, e.g. on
                        an unknown ref. CI runs it with --base origin/main
                        on a PR from a close-spec- branch.
  touched --base <ref>  List each ledger in ${defaultSpecsPath} that the diff
                        from HEAD's merge base with <ref> changes, or one of
                        whose rows names a test file or mutation file that
                        diff changes, so that its rows can be reviewed
                        again. Prints the ledgers as JSON and exits 0,
                        whether or not it lists any; exits 2 when git
                        fails, e.g. on an unknown ref. Not a step of
                        check.
`;

export async function runSpecs(input: SpecsInput): Promise<SpecsOutput> {
  if (input.args.includes("--help"))
    return { exitCode: 0, stdout: usage, stderr: "" };
  const [command, ...rest] = input.args;
  switch (command) {
    case "check":
      return check(rest, input.repoRoot);
    case "pinned":
      return pinned(rest, input);
    case "closure":
      return closure(rest, input.repoRoot, input.childEnv ?? process.env);
    case "touched":
      return touched(rest, input.repoRoot, input.childEnv ?? process.env);
    default:
      return { exitCode: 2, stdout: "", stderr: usage };
  }
}

async function check(args: string[], repoRoot: string): Promise<SpecsOutput> {
  let specs: string;
  try {
    const { values } = parseArgs({
      args,
      options: { specs: { type: "string", default: defaultSpecsPath } },
    });
    specs = resolve(repoRoot, values.specs);
  } catch (error) {
    return usageError(error instanceof Error ? error.message : String(error));
  }
  if (!(await statIfExists(specs))?.isDirectory()) {
    return usageError(`No specs folder at ${specs}`);
  }
  const findings = await checkSpecs(specs, repoRoot);
  return report(findings);
}

async function pinned(args: string[], input: SpecsInput): Promise<SpecsOutput> {
  const { repoRoot } = input;
  let named: string[];
  let all: boolean | undefined;
  let base: string | undefined;
  try {
    const parsed = parseArgs({
      args,
      allowPositionals: true,
      options: { all: { type: "boolean" }, base: { type: "string" } },
    });
    named = parsed.positionals;
    ({ all, base } = parsed.values);
  } catch (error) {
    return usageError(error instanceof Error ? error.message : String(error));
  }
  const scopes = [named.length > 0, base !== undefined, all].filter(Boolean);
  if (scopes.length === 0)
    return usageError(
      "pinned needs a ledger, --base <ref>, or --all for every ledger",
    );
  if (scopes.length > 1)
    return usageError("pinned takes only one of a ledger, --base and --all");
  if (named.length > 1) return usageError("pinned takes only one ledger");
  const options = {
    env: input.childEnv ?? process.env,
    tempFolder: input.tempFolder ?? tmpdir(),
    timeout: input.testTimeout ?? defaultTestTimeout,
  };
  if (base !== undefined) return pinnedSince(base, repoRoot, options);
  let paths: string[];
  if (named[0] !== undefined) {
    const path = resolve(repoRoot, named[0]);
    if (!(await statIfExists(path))?.isFile())
      return usageError(`No ledger at ${path}`);
    paths = [path];
  } else {
    const specs = resolve(repoRoot, defaultSpecsPath);
    if (!(await statIfExists(specs))?.isDirectory())
      return usageError(`No specs folder at ${specs}`);
    paths = (await ledgerNames(specs)).map((name) => join(specs, name));
  }
  try {
    return report(await checkPinned(paths, repoRoot, options));
  } catch (error) {
    return runFailure(error);
  }
}

async function pinnedSince(
  base: string,
  repoRoot: string,
  options: PinnedOptions,
): Promise<SpecsOutput> {
  const specs = resolve(repoRoot, defaultSpecsPath);
  if (!(await statIfExists(specs))?.isDirectory())
    return usageError(`No specs folder at ${specs}`);
  try {
    const proof = await proveTouchedRows(
      repoRoot,
      defaultSpecsPath,
      base,
      options,
    );
    const stdout = `${JSON.stringify(proof, null, 2)}\n`;
    return { ...report(proof.findings), stdout };
  } catch (error) {
    return runFailure(error);
  }
}

async function closure(
  args: string[],
  repoRoot: string,
  childEnv: NodeJS.ProcessEnv,
): Promise<SpecsOutput> {
  const base = baseOf("closure", args);
  if (typeof base !== "string") return base;
  try {
    const findings = await checkClosure(repoRoot, base, childEnv);
    return report(findings);
  } catch (error) {
    return runFailure(error);
  }
}

async function touched(
  args: string[],
  repoRoot: string,
  childEnv: NodeJS.ProcessEnv,
): Promise<SpecsOutput> {
  const base = baseOf("touched", args);
  if (typeof base !== "string") return base;
  const specs = resolve(repoRoot, defaultSpecsPath);
  if (!(await statIfExists(specs))?.isDirectory())
    return usageError(`No specs folder at ${specs}`);
  try {
    const ledgers = await touchedLedgers(
      repoRoot,
      defaultSpecsPath,
      base,
      childEnv,
    );
    return {
      exitCode: 0,
      stdout: `${JSON.stringify({ touched: ledgers }, null, 2)}\n`,
      stderr: "",
    };
  } catch (error) {
    return runFailure(error);
  }
}

function baseOf(command: string, args: string[]): string | SpecsOutput {
  let base: string | undefined;
  try {
    const { values } = parseArgs({
      args,
      options: { base: { type: "string" } },
    });
    base = values.base;
  } catch (error) {
    return usageError(error instanceof Error ? error.message : String(error));
  }
  return base ?? usageError(`${command} needs --base <ref>`);
}

function report(findings: Finding[]): SpecsOutput {
  return {
    exitCode: findings.length > 0 ? 1 : 0,
    stdout: `${JSON.stringify({ findings }, null, 2)}\n`,
    stderr: "",
  };
}

function usageError(reason: string): SpecsOutput {
  return { exitCode: 2, stdout: "", stderr: `${reason}\n\n${usage}` };
}

function runFailure(error: unknown): SpecsOutput {
  if (!(error instanceof GitError || error instanceof CloneError)) throw error;
  return { exitCode: 2, stdout: "", stderr: `${error.message}\n` };
}

function statIfExists(path: string): Promise<Stats | undefined> {
  return stat(path).catch(() => undefined);
}

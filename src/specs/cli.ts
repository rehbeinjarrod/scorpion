import { stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { GitError } from "../git/run.ts";
import { checkSpecs } from "./check.ts";
import { checkClosure, closureFolders } from "./closure.ts";
import { ledgerNames } from "./ledger.ts";
import { checkPinned } from "./pinned.ts";

export type SpecsInput = {
  /** Arguments after the command name, e.g. `["check"]`. */
  args: readonly string[];
  /** The repo root: relative paths, and test files ledgers name, resolve against it. */
  cwd: string;
  /** The environment git and named tests run in; defaults to `process.env`. */
  env?: NodeJS.ProcessEnv;
  /** Where `pinned` puts its clone; defaults to the system temp folder. */
  tempFolder?: string;
  /** How long `pinned` lets one test file run, in milliseconds; defaults to two minutes. */
  testTimeout?: number;
};

export type SpecsOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

/** The specs folder, from the repo root. */
const defaultSpecsPath = "docs/specs";

const defaultTestTimeout = 2 * 60 * 1000;

const usage = `Usage: specs <command> [options]

Commands:
  check [--specs <dir>]
                        Check every story ledger (*.ledger.json) in the
                        specs folder: it matches the ledger schema, and each
                        test it names is in a file that exists, as the
                        string literal title of a test( or it( call, and
                        each mutation's text appears exactly once in its
                        file. A ledger whose issue a landed spec in the
                        folder carries must also be named after that spec,
                        and have a row for each of its stories, none for a
                        story it lacks, and distinct part labels on every
                        row of a split story. Every landed spec must have
                        a ledger beside it, and be named in kebab-case
                        after its title. A static read; nothing is run.
                        Prints JSON findings and exits 1 when there are
                        any. --specs defaults to ${defaultSpecsPath}.
  pinned [<ledger>]     Prove that the rows of one ledger, or of every ledger
                        in ${defaultSpecsPath}, are pinned: run each row's
                        named tests, which must pass, then apply its
                        mutations one at a time and run them again. Reports
                        a mutation none of them catches, and a test that
                        catches no mutation, doesn't run, or fails with
                        nothing mutated. Skips a row whose mutations are
                        null. Works in a throwaway clone holding the
                        checkout's files as they stand, so the checkout
                        never changes. Prints JSON findings and exits 1 when
                        there are any; exits 2 when git fails.
  closure --base <ref>  Check a closure branch: diff HEAD against its merge
                        base with <ref> and report each changed path
                        outside ${closureFolders.join(" and ")}. A file
                        moved in from outside is reported by its old path. Prints
                        JSON findings and exits 1 when there are any; exits
                        2 when git fails, e.g. on an unknown ref.
`;

/**
 * The specs command's entry point. The CLI and tests call this, so it never
 * touches process state: output and the exit code are returned.
 */
export async function runSpecs(input: SpecsInput): Promise<SpecsOutput> {
  const [command, ...rest] = input.args;
  switch (command) {
    case "check":
      return check(rest, input.cwd);
    case "pinned":
      return pinned(rest, input);
    case "closure":
      return closure(rest, input.cwd, input.env ?? process.env);
    default:
      return { exitCode: 2, stdout: "", stderr: usage };
  }
}

async function check(args: string[], cwd: string): Promise<SpecsOutput> {
  let specs: string;
  try {
    const { values } = parseArgs({
      args,
      options: { specs: { type: "string", default: defaultSpecsPath } },
    });
    specs = resolve(cwd, values.specs);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, stdout: "", stderr: `${reason}\n\n${usage}` };
  }
  if (!(await isDirectory(specs))) {
    return {
      exitCode: 2,
      stdout: "",
      stderr: `No specs folder at ${specs}\n\n${usage}`,
    };
  }
  const findings = await checkSpecs(specs, cwd);
  return {
    exitCode: findings.length > 0 ? 1 : 0,
    stdout: `${JSON.stringify({ findings }, null, 2)}\n`,
    stderr: "",
  };
}

async function pinned(args: string[], input: SpecsInput): Promise<SpecsOutput> {
  const { cwd } = input;
  const fail = (reason: string): SpecsOutput => ({
    exitCode: 2,
    stdout: "",
    stderr: `${reason}\n\n${usage}`,
  });
  let named: string[];
  try {
    named = parseArgs({ args, allowPositionals: true }).positionals;
  } catch (error) {
    return fail(error instanceof Error ? error.message : String(error));
  }
  if (named.length > 1) return fail("pinned takes one ledger, or none for all");
  let paths: string[];
  if (named[0] !== undefined) {
    const path = resolve(cwd, named[0]);
    if (!(await isFile(path))) return fail(`No ledger at ${path}`);
    paths = [path];
  } else {
    const specs = resolve(cwd, defaultSpecsPath);
    if (!(await isDirectory(specs))) return fail(`No specs folder at ${specs}`);
    paths = (await ledgerNames(specs)).map((name) => join(specs, name));
  }
  try {
    const findings = await checkPinned(paths, cwd, {
      env: input.env ?? process.env,
      tempFolder: input.tempFolder ?? tmpdir(),
      timeout: input.testTimeout ?? defaultTestTimeout,
    });
    return {
      exitCode: findings.length > 0 ? 1 : 0,
      stdout: `${JSON.stringify({ findings }, null, 2)}\n`,
      stderr: "",
    };
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return { exitCode: 2, stdout: "", stderr: `${error.message}\n` };
  }
}

async function closure(
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<SpecsOutput> {
  let base: string | undefined;
  try {
    const { values } = parseArgs({
      args,
      options: { base: { type: "string" } },
    });
    base = values.base;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, stdout: "", stderr: `${reason}\n\n${usage}` };
  }
  if (base === undefined) {
    return {
      exitCode: 2,
      stdout: "",
      stderr: `closure needs --base <ref>\n\n${usage}`,
    };
  }
  try {
    const findings = await checkClosure(cwd, base, env);
    return {
      exitCode: findings.length > 0 ? 1 : 0,
      stdout: `${JSON.stringify({ findings }, null, 2)}\n`,
      stderr: "",
    };
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return { exitCode: 2, stdout: "", stderr: `${error.message}\n` };
  }
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { checkSpecs } from "./check.ts";

export type SpecsInput = {
  /** Arguments after the command name, e.g. `["check"]`. */
  args: readonly string[];
  /** The repo root: relative paths, and test files ledgers name, resolve against it. */
  cwd: string;
};

export type SpecsOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

/** The specs folder, from the repo root. */
const defaultSpecsPath = "docs/specs";

const usage = `Usage: specs <command> [options]

Commands:
  check [--specs <dir>]
                        Check every story ledger (*.ledger.json) in the
                        specs folder: it matches the ledger schema, and each
                        test it names is in a file that exists, as the
                        string literal title of a test( or it( call. A
                        ledger whose issue a landed spec in the folder
                        carries must also be named after that spec, and
                        have a row for each of its stories, none for a
                        story it lacks, and distinct part labels on every
                        row of a split story. Every landed spec must have
                        a ledger beside it. A static read; nothing is
                        run. Prints JSON findings and exits 1 when there
                        are any. --specs defaults to ${defaultSpecsPath}.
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

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

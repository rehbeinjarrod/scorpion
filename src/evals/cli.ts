import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { GitError } from "../git/run.ts";
import { casesFolder, isEvalCase } from "./cases.ts";
import { evalState, ledgerPath } from "./check.ts";
import { RepoFiles } from "./repo-files.ts";
import { overlayFolder, scaffold } from "./workspace.ts";

export type EvalsInput = {
  args: readonly string[];
  repoRoot: string;
  childEnv?: NodeJS.ProcessEnv;
};

export type EvalsOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: evals <command>

An eval case is a folder evals/cases/<skill>/<case> holding a case.yaml or a
prompt.md. Its hash covers its own folder, its skill's folder
.claude/skills/<skill>, every file the scaffold copies (the list in
src/evals/workspace.ts), the generated eval plugin's manifest (from src/) and
hooks (the wiki's, in .claude/settings.json), the model and judge model
pinned in ${ledgerPath}, and the claude CLI version pinned in package.json.
A case tagged trigger also hashes every skill's description. Only files git
sees count: tracked ones, and untracked ones not ignored. A case is stale
when its entry in ${ledgerPath} records another hash, or no result.

Commands:
  check   Fail on a case with no entry in ${ledgerPath}, an entry with no
          case, or a bad tag: a story: tag not story:<n><part>, a spec: tag
          naming no ledger in docs/specs, or story tags without exactly one
          spec: tag. Also fails when the ledger, package.json's CLI pin, a
          case file or .claude/settings.json can't be read. Lists stale
          cases without failing. Prints JSON findings and stale cases, and
          exits 1 when there are any findings. A step of check.
  stale   List the stale cases, each with its current hash, as JSON. Exits
          0; exits 2 when the inputs can't be read, saying why.
  scaffold <case> <workspace>
          Lay a case's workspace: every file on the list in
          src/evals/workspace.ts, the fixture wiki evals/fixtures/wiki as
          docs/research, and from node_modules only the production packages
          package-lock.json lists; then the case's own files from
          <case>/${overlayFolder}/, over them. Reads the same files git sees as
          the hash. <case> is a folder ${casesFolder}/<skill>/<case> holding a
          case.yaml or a prompt.md, and <workspace> an empty folder. A case's
          scaffold_script runs it from the repo root. Exits 2, saying why, on
          a missing case, a workspace that isn't an empty folder, or when git
          fails.
`;

export async function runEvals(input: EvalsInput): Promise<EvalsOutput> {
  if (input.args.includes("--help"))
    return { exitCode: 0, stdout: usage, stderr: "" };
  const [command, ...rest] = input.args;
  const env = input.childEnv ?? process.env;
  if (command !== "scaffold" && rest.length > 0)
    return { exitCode: 2, stdout: "", stderr: usage };
  switch (command) {
    case "check":
      return check(input.repoRoot, env);
    case "stale":
      return stale(input.repoRoot, env);
    case "scaffold":
      return scaffoldCase(input.repoRoot, rest, env);
    default:
      return { exitCode: 2, stdout: "", stderr: usage };
  }
}

const caseFolder = new RegExp(`^${casesFolder}/[^/.][^/]*/[^/.][^/]*$`);

async function scaffoldCase(
  repoRoot: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<EvalsOutput> {
  const [evalCase, workspace, ...extra] = args;
  if (
    evalCase === undefined ||
    workspace === undefined ||
    extra.length > 0 ||
    !caseFolder.test(evalCase)
  )
    return { exitCode: 2, stdout: "", stderr: usage };
  if (!(await isEvalCase(repoRoot, evalCase)))
    return refuse(
      `${evalCase}: is no eval case: it has no case.yaml or prompt.md`,
    );
  const target = resolve(repoRoot, workspace);
  if (!(await isEmptyFolder(target)))
    return refuse(`${workspace}: isn't an empty folder`);
  let files: RepoFiles;
  try {
    files = await RepoFiles.list(repoRoot, env);
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return refuse(error.message);
  }
  await scaffold(repoRoot, files, evalCase, target);
  return { exitCode: 0, stdout: "", stderr: "" };
}

function refuse(reason: string): EvalsOutput {
  return { exitCode: 2, stdout: "", stderr: `${reason}\n` };
}

async function isEmptyFolder(path: string): Promise<boolean> {
  const entries = await readdir(path).catch(() => undefined);
  return entries?.length === 0;
}

async function check(
  repoRoot: string,
  env: NodeJS.ProcessEnv,
): Promise<EvalsOutput> {
  const state = await evalState(repoRoot, env);
  const { findings } = state;
  const stale = state.readable ? state.stale : [];
  return {
    exitCode: findings.length > 0 ? 1 : 0,
    stdout: `${JSON.stringify({ findings, stale }, null, 2)}\n`,
    stderr: "",
  };
}

async function stale(
  repoRoot: string,
  env: NodeJS.ProcessEnv,
): Promise<EvalsOutput> {
  const state = await evalState(repoRoot, env);
  if (!state.readable) {
    const reasons = state.findings.map((f) => `${f.path}: ${f.message}\n`);
    return { exitCode: 2, stdout: "", stderr: reasons.join("") };
  }
  return {
    exitCode: 0,
    stdout: `${JSON.stringify({ stale: state.stale }, null, 2)}\n`,
    stderr: "",
  };
}

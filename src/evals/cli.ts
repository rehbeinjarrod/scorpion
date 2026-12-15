import { readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { GitError } from "../git/run.ts";
import { caseFile, casesFolder } from "./cases.ts";
import { evalState, ledgerPath } from "./check.ts";
import { triggerTag } from "./hash.ts";
import { type EvalsOutput, refuse } from "./output.ts";
import { evalPluginFolder } from "./plugin.ts";
import { RepoFiles } from "./repo-files.ts";
import {
  canaryTag,
  gatedTools,
  maxCostUsd,
  type RunOptions,
  resultsFolder,
  runCases,
  tempFolderPrefix,
  tokenFile,
  tokenVariable,
  tracesFolder,
} from "./run.ts";
import { overlayFolder, scaffold } from "./workspace.ts";

export type EvalsInput = {
  args: readonly string[];
  repoRoot: string;
  childEnv?: NodeJS.ProcessEnv;
};

export type { EvalsOutput } from "./output.ts";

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
          case file or .claude/settings.json can't be read, and on a grader
          in a case's graders/ whose front matter is missing or isn't
          YAML, which claude plugin eval won't load. Lists stale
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
          scaffold_script runs it from the repo root. Marks the workspace, so
          that temp sweep removes one under the system temp folder once
          nothing in it has changed for an hour; delete one laid anywhere
          else by hand. Don't lay one in a scorpion-* folder directly in the
          temp folder, or name it so: temp sweep removes that folder by its
          own age, even when a file in it changed since. Exits 2, saying why,
          on a missing case, a workspace that isn't an empty folder, or when
          git fails.
  run (--stale [--case <glob>] | --case <glob> | --all) [--no-skill-arm]
          Run eval cases and record their results. Needs a scope, and with
          none prints this and exits 2:
            --stale        the stale cases; with --case, those it matches
            --case <glob>  the cases whose <skill>/<case> the glob matches;
                           repeat it to run every case any glob matches
            --all          every case, and takes no other scope
          With --no-skill-arm, each case also runs with no plugin, to show
          what the skills add to its score. That doubles the cost, and only
          the baseline run needs it. A case tagged ${triggerTag} still runs with the
          plugin only, since a second arm leaves its Skill graders unscored.
          Generates the eval plugin into ${evalPluginFolder}, with every case in
          its evals/, then runs each case on its own, with the claude CLI
          pinned in node_modules, never a global one: claude plugin eval
          <case file> --scaffold --trust-plugin --no-publish --model <model>
          --judge-model <judge model> --max-cost-usd ${maxCostUsd} --ablation
          none (with-without with --no-skill-arm, unless tagged ${triggerTag})
          --keep-temp --allow-tools <tools> --json, with the models pinned
          in ${ledgerPath}. The --max-cost-usd is a size guard on each case, not on the run. It
          grants a case only the tools its own allowed_tools lists from
          ${gatedTools.join(", ")}, which allowed_tools can't grant itself,
          and passes no --allow-tools when it lists none.
          Gives claude the ${tokenVariable} from the environment or,
          when the environment has none, from a line
          ${tokenVariable}=<token>, export allowed, in ~/${tokenFile},
          and exits 2 naming both when neither has one. Before each case
          it takes group and other write off every file in ${evalPluginFolder},
          since claude won't load a plugin others can write. First it runs every case tagged ${canaryTag}: when one
          doesn't score 1 on a clean run, it exits 1 and records nothing,
          naming each grader that failed when it scored below 1.
          Gives each claude a fresh TMPDIR, ~/${tempFolderPrefix}*, and removes it
          when that claude ends. claude lays the workspace there, and its
          sandbox denies Bash all writes to /tmp, /var/tmp and /dev/shm, so in
          the system temp folder the workspace would be read-only. With
          --keep-temp, claude leaves each run's folder, its trace.jsonl
          included, in the TMPDIR. Before removing the TMPDIR, after a failed
          run too, it copies every trace.jsonl in it to
          ${tracesFolder}/<skill>/<case>/, at the same path below the
          TMPDIR. claude seals each folder it keeps, so it restores the
          owner's permissions first. A killed run, or a failed removal,
          leaves the folder behind: run chmod -R u+rwx on it, then delete it. claude writes its result files to
          ${resultsFolder}/, which the next run removes.
          A case whose run ends partial, skips its paid graders, has a run
          that ended on an error (a usage or rate limit included), or prints
          no readable result keeps its entry unchanged and is listed to
          rerun. Every other case's entry gets its hash, the models, the CLI
          version, its runs, score and costUsd, today's date, and where it
          ran: the Actions run URL on GitHub Actions, or local. Prints JSON
          recorded, each with its case and score, and rerun, each with its
          case and reason. Exits 1 when any case is listed to rerun or
          scored below 1. Exits 2, saying why, when evals check finds
          anything, there is no canary case, a --case glob matches no case,
          the pinned CLI isn't installed, there is no token, or git fails. A case the CLI can't
          start for is listed to rerun, and what ran before it stays
          recorded. Runs nothing, not even
          the canary, when the scope picks no case.
`;

export async function runEvals(input: EvalsInput): Promise<EvalsOutput> {
  const [command, ...rest] = input.args;
  if (input.args.includes("--help"))
    return {
      exitCode: 0,
      stdout: usage,
      stderr: "",
    };
  const env = input.childEnv ?? process.env;
  if (command === "run") {
    const options = runOptions(rest);
    if (options === undefined)
      return { exitCode: 2, stdout: "", stderr: usage };
    return runCases(input.repoRoot, options, env);
  }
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

function runOptions(args: readonly string[]): RunOptions | undefined {
  let values: {
    all?: boolean;
    stale?: boolean;
    case?: string[];
    "no-skill-arm"?: boolean;
  };
  try {
    ({ values } = parseArgs({
      args: [...args],
      options: {
        all: { type: "boolean" },
        stale: { type: "boolean" },
        case: { type: "string", multiple: true },
        "no-skill-arm": { type: "boolean" },
      },
    }));
  } catch {
    return undefined;
  }
  const stale = values.stale ?? false;
  const noSkillArm = values["no-skill-arm"] ?? false;
  if (values.all)
    return stale || values.case !== undefined
      ? undefined
      : { stale, globs: [], noSkillArm };
  if (!stale && values.case === undefined) return undefined;
  return { stale, globs: values.case ?? [], noSkillArm };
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
  if ((await caseFile(repoRoot, evalCase)) === undefined)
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

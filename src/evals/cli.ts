import { readdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import { evalFolderPrefix } from "../git/eval-folder.ts";
import {
  agreementPassMark,
  entriesFile,
  passKRuns,
  passKTag,
} from "./agreement.ts";
import { canaryTag, casesFolder } from "./cases.ts";
import { newCase } from "./causes.ts";
import { evalState } from "./check.ts";
import { stubBody } from "./cores.ts";
import {
  type CaseHashes,
  layWorkspace,
  previousCaseHashes,
  readAndBuildCase,
} from "./environment.ts";
import { addFakeGh, originFolder } from "./fake-gh.ts";
import {
  fakeGh,
  overlayFolder,
  routingTag,
  settingsPath,
  skillsFolder,
  triggerTag,
} from "./inputs.ts";
import { compareWithBase } from "./merge-base.ts";
import { type EvalsOutput, refuse, refuseFor } from "./output.ts";
import { evalPluginFolder } from "./plugin.ts";
import { rehash } from "./rehash.ts";
import {
  costCeilingUsd,
  gatedTools,
  type RunOptions,
  resultsFolder,
  runCases,
  tokenFile,
  tokenVariable,
  tracesFolder,
} from "./run.ts";
import { ledgerPath } from "./sources.ts";

export type EvalsInput = {
  args: readonly string[];
  repoRoot: string;
  childEnv?: NodeJS.ProcessEnv;
  previousCaseHashes?: CaseHashes;
  tempFolder?: string;
};

export type { EvalsOutput } from "./output.ts";

const usage = `Usage: evals <command>

An eval case is a folder evals/cases/<skill>/<case> holding a case.yaml or a
prompt.md. Its case.yaml may declare, as lists, the inputs: it reads beyond
its own skill, repo paths of files or folders, and the cores: it calls, skill
names in ${skillsFolder}; a prompt.md's front matter declares neither.

Each case has one case environment, everything that can change its result:
  the pins       The model and judge model pinned in ${ledgerPath}, and
                 the claude CLI version pinned in package.json.
  the workspace  Each CLI the case uses, scripts/wiki.ts or
                 scripts/specs.ts, as a bundle with its packages inside,
                 and beside specs the test reporter specs pinned needs; a
                 generated package.json holding only the module type and a
                 script for each CLI laid; the case's declared inputs, with
                 evals/fixtures/wiki as docs/research and
                 ${fakeGh.from} as ${fakeGh.to}; and over them the case's own
                 files from its ${overlayFolder}/.
  the plugin     The case's own folder, its prompt and graders included, its
                 skill, and each core and skill it declares, whole. An input
                 in ${skillsFolder}/<skill> or ${settingsPath} goes
                 here, not in the workspace: the skill whole, or the wiki's
                 hooks. A case tagged ${triggerTag} also gets every other skill as
                 a stub. A case tagged ${routingTag} gets each core it declares
                 as a stub, not whole.
A case gets a CLI when its prompt, or any file of a skill it mounts whole,
names that CLI's npm command, npm run wiki or npm run specs. A stub doesn't
count, and nor does the rest of the case, such as its description. A case that
declares ${settingsPath} gets the wiki CLI too, which the wiki's hooks
run. This is worked out, never declared, and a case that uses neither CLI gets
neither.
The bundles are built from the checkout as it stands, by the code that builds
the plugin's, never read from plugin/dist. So a change to what a CLI does, or
to a package it bundles, makes stale only the cases that get that CLI, or
declare the file changed, and one to its comments or types only the cases that
declare the file. A change to the lockfile, or to anything in package.json but
the claude CLI pin, makes no case stale by itself. No packages are installed in
the workspace, and npm run on a script not laid there fails with npm's "Missing
script" error. A case that needs a CLI's source files declares them as inputs.
A stub is the skill's own SKILL.md front matter, and this body:
${stubBody}So an edit to a skill's body leaves fresh the cases that only stub it, and an
edit to its front matter, such as its description, makes them stale.

A case's hash is the digest of its case environment, and its workspace and
eval plugin are written from one too, so what is hashed is what is laid. In a
run, the case's scaffold_script builds the environment again to lay the
workspace, so don't edit what a case uses while it waits or runs: an edit
still there when its call to claude ends lists it to rerun, and one undone by
then goes unnoticed. Only files git sees count: tracked ones, and untracked
ones not ignored.
A case is stale when its entry in ${ledgerPath} records another hash, or
no result.

The environment leaves out the runner's own code: run, the steps of scaffold
and the git setup of fake-gh. So a change to the runner makes no case stale:
after one that matters, start a full run by hand, with run --all.
The environment also leaves out a case's coverage tags, spec: and story:, so
recording what a case covers reruns nothing. Its other tags stay, such as
${canaryTag}, ${triggerTag}, ${routingTag} and ${passKTag}, which decide how it runs.

A skill is a core when another skill's SKILL.md body tells it to call it, as
"call the \`<core>\` skill".

Commands:
  check   Fail on a case with no entry in ${ledgerPath}, an entry with no
          case, or a bad tag: a story: tag not story:<n><part>, a spec: tag
          naming no ledger in docs/specs, or story tags without a
          spec: tag. Also fails when the ledger, package.json's CLI pin, a
          case file or ${settingsPath} can't be read, when the CLIs can't
          be bundled, on a grader in a case's graders/ whose front matter
          is missing or isn't YAML, which claude plugin eval won't load,
          on a grader or prompt.md whose front matter holds --- before
          its closing line or closes with ..., since claude plugin eval
          ends front matter at the first ---, wherever it falls,
          and on a declared input that names no file git sees or a skill
          in part, a declared core that is no skill, a core that sets
          disable-model-invocation: true or doesn't set user-invocable:
          false, and a case tagged ${routingTag}
          with a tool_used grader on Skill whose input_match matches a
          call to a core it doesn't declare, or an input_match that
          can't be read as a regular expression, or with no tool_used
          grader on Skill grading a call to a core it declares. Fails
          on a regex grader on target: files whose pattern is a fixed
          path or path ending, with no other regular expression syntax,
          that a path the scaffold lays matches: that target lists only
          the paths a run creates. And fails on an entry with more
          passes than runs, a verdict that disagrees with its
          passes and runs, or, for a case but the canary, runs neither 3
          nor 5. A case tagged ${passKTag} is held instead to ${passKRuns} runs and
          exactly one landed spec, docs/specs/<slug>.md, in its inputs:, and
          its entry to an agreement, with a verdict that follows it; any
          other entry with an agreement fails. Lists stale cases without failing. Prints JSON findings and stale cases, and
          exits 1 when there are any findings. A step of check.
  stale [--base <ref>]
          List the stale cases, each with its current hash, as JSON. Exits
          0; exits 2 when an environment can't be built, saying why.
          With --base, takes any ref and splits them in two: changed, the
          stale cases whose environment differs from the one at HEAD's merge
          base with <ref>, or that aren't there, and other, every other
          stale case. Uncommitted files count, and so do untracked ones not
          ignored. A case with a result for its current environment is in
          neither list.
          Each case in changed lists its causes, sorted: the repo path of
          each thing that moved: a skill's folder, mounted whole or as a
          stub, a CLI's entry script, whichever of its source files changed,
          the case's own folder, a declared input,
          ${settingsPath} for the wiki's hooks, and
          ${ledgerPath} or package.json for a pin. A case that isn't at
          the merge base has the one cause ${newCase}. An input, skill or CLI
          that an edit brings in unchanged is no cause: the edited case or
          skill is. A case in other has no causes.
          The environments at the merge base are built by this checkout's
          code with its installed packages, in a throwaway clone in the
          system temp folder, so the checkout never changes. So other holds
          cases already stale at the merge base, and cases moved by a
          package upgrade or by a change to how environments are built,
          which look the same on both sides.
          Also exits 2, saying why, when <ref> doesn't exist, it has no merge
          base with HEAD, or the environments there can't be built.
  rehash  Move every case's recorded hash from the previous hash function
          to the current one, so that a change to what a case hashes
          starts no run. Refuses, naming them, and changes nothing while
          any case is stale under the previous function. Records nothing
          else and runs no case. Prints JSON moved, the cases it moved.
          Run it by hand, on the PR that changes the hash function, never
          in CI; that PR then deletes the previous function. Exits 2,
          saying why, when it refuses or an environment can't be built.
  scaffold <case> <workspace>
          Lay the workspace of a case's environment. <case> is a folder
          ${casesFolder}/<skill>/<case> holding a case.yaml or a prompt.md,
          and <workspace> an empty folder. A case's scaffold_script runs it
          from the repo root. Marks the workspace, so
          that temp sweep removes one under the system temp folder once
          nothing in it has changed for an hour; delete one laid anywhere
          else by hand. Don't lay one in a scorpion-* folder directly in the
          temp folder, or name it so: temp sweep removes that folder by its
          own age, even when a file in it changed since. Exits 2, saying why,
          on a missing or unreadable case, a workspace that isn't an empty
          folder, or when the environment can't be built: the ledger, the
          CLI pin or ${settingsPath} can't be read, the CLIs
          can't be bundled, or git fails.
          A case that declares ${fakeGh.from} gets the fake gh as
          ${fakeGh.to}/gh, and a ${fakeGh.to}/.gitignore that keeps the folder out
          of git. The fake logs each call it receives to ${fakeGh.to}/gh.log, as a
          line of JSON, {"args": [<its arguments>], "body": <text>}. The
          body is what --body-file, -F or --input gives it, piped in with -
          or read from a file; on gh api, -F is a field, so there it is
          what --input or -F body=@<file> gives. A call given no body has none in the log, and never
          waits for one; a body file it can't read exits 1.
          It then looks up its arguments, less any --jq, --jq= or -q filter,
          joined by spaces, in ${fakeGh.to}/gh.json, which the case lays from its
          own ${overlayFolder}/: an object from each command line it fakes to
          its reply, {"stdout": <JSON, or text printed as it is>,
          "exitCode": <n, 0 if left out>}. A key ending in " *", such as
          "pr create *", fakes every command line that opens with those
          words. One faked word for word wins, then the longest opening. It
          prints the reply's stdout, through the --jq filter if given, and
          exits with its exitCode; on a command line it fakes neither way,
          it prints "gh <command line>: not faked" to stderr and exits 1,
          and with no readable ${fakeGh.to}/gh.json it says so and exits 1.
  fake-gh <workspace>
          Finish laying the fake gh in a workspace that scaffold laid it in
          and the case's scaffold_script then made a git repo with a main
          branch: add a bare repo at ${originFolder}, holding main, as
          origin, by its absolute path, with main tracking origin/main,
          and put ${fakeGh.to} first on PATH by appending an export to
          $HOME/.bashrc, which the agent's Bash reads. A case's
          scaffold_script runs it from the repo root, where HOME is the
          run's temporary home; run by hand, it changes your own
          ~/.bashrc. Exits 2, saying why and changing nothing, when the
          workspace has no ${fakeGh.to}/gh, no main, or already an origin;
          exits 2, saying why, when git fails.
  run (--stale [--base <ref>] [--case <glob>] | --case <glob> | --all)
      [--no-skill-arm] [--runs <n>] [--no-record]
          Run eval cases and record their results, or with --no-record
          only measure them. Needs a scope, and with
          none prints this and exits 2:
            --stale        the stale cases; with --case, those it matches
            --case <glob>  the cases whose <skill>/<case> the glob matches;
                           repeat it to run every case any glob matches
            --all          every case, and takes no other scope
          With --stale, --base <ref> runs only the cases stale --base <ref>
          lists as changed, and none it lists as other. --case narrows
          those too. The canary still runs first, whichever list it is in.
          Without --stale, --base prints this and exits 2.
          With --no-skill-arm, each case also runs with no plugin, to show
          what the skills add to its score. That doubles the cost, and only
          the baseline run needs it. A case tagged ${triggerTag} still runs with the
          plugin only, since a second arm leaves its Skill graders unscored.
          With --runs <n>, a whole number above 0, each case but the canary
          runs n times, passed to claude as --runs <n>, with its
          --max-cost-usd multiplied by n; it needs --no-record, and
          without it prints this and exits 2, so a recorded verdict always
          comes from 3 or 5 runs. With
          --no-record it records nothing and leaves ${ledgerPath}
          untouched: it prints JSON measured, each with its case, scores,
          one a run, and their mean, and rerun as below, and exits 1 only
          when a case is listed to rerun or the canary fails.
          Before each case, writes the eval plugin of its case environment
          into ${evalPluginFolder}, with only that case in its evals/; then runs it,
          with the claude CLI pinned in node_modules, never a global one: claude plugin eval
          <case file> --scaffold --trust-plugin --no-publish --model <model>
          --judge-model <judge model> --max-cost-usd ${costCeilingUsd} --ablation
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
          Gives each claude a fresh TMPDIR, ~/${evalFolderPrefix}*, and removes it
          when that claude ends. claude lays the workspace there, and its
          sandbox denies Bash all writes to /tmp, /var/tmp and /dev/shm, so in
          the system temp folder the workspace would be read-only. With
          --keep-temp, claude leaves each run's folder, its trace.jsonl
          included, in the TMPDIR. Before removing the TMPDIR, after a failed
          run too, it copies every trace.jsonl in it to
          ${tracesFolder}/<skill>/<case>/, at the same path below the
          TMPDIR. claude seals each folder it keeps, so it restores the
          owner's permissions first. A killed run, or a failed removal,
          leaves the folder behind: npm run temp -- sweep removes it once
          nothing in it has changed for an hour. claude writes its result files to
          ${resultsFolder}/, which the next run removes.
          A case whose run ends partial, skips its paid graders, has a run
          that ended on an error (a usage or rate limit included), or prints
          no readable result, or that ran neither 3 nor 5 times in all,
          keeps its entry unchanged and is listed to rerun. Every other
          case's entry gets its hash, the models, the CLI version, its runs, its passes (runs in which every scored grader
          passed), its verdict (pass at 3 of 3 or at 4 or more of 5), score
          and costUsd, today's date, and where it ran: the Actions run URL on GitHub Actions, or local.
          After each call to claude, it builds the case's environment again
          and compares its digest with the one taken when the run started.
          When it moved, or can't be built, the case keeps its entry
          unchanged and is listed to rerun, with a reason saying so, and
          starts no extra runs; the run's other cases are recorded as usual.
          When the canary's moved, nothing is recorded. With --no-record, a
          case whose environment moved is listed to rerun, not measured.
          Each case but the canary runs 3 times, the CLI's default; when 1
          or 2 of the 3 are passing runs, it runs claude again with the same
          flags and --runs 2, and the entry covers all 5: its runs and passes
          count both calls, its costUsd is their sum and its score the mean
          of all 5 runs' scores. When those 2 extra runs fail as above, the
          case keeps its entry unchanged and is listed to rerun. With
          --no-record it never adds runs. Prints JSON
          recorded, each with its case and score, regressed, each with its
          case, passes and runs, and rerun, each with its case and reason.
          A regressed case, one with a verdict of fail, is listed under
          regressed and doesn't fail the run; on GitHub Actions it also
          prints, to stderr, a line
          ::warning title=Eval regression::<case> passed <passes> of <runs> runs
          for each, so each shows as an annotation. Exits 1 only when the
          canary fails or a case is listed to rerun, whatever the verdicts.
          Exits 2, saying why, when evals check finds
          anything, there is no canary case, a --case glob matches no case,
          the comparison with --base's <ref> can't be made, the pinned CLI
          isn't installed, there is no token, or git fails. A case the CLI can't
          start for is listed to rerun, and what ran before it stays
          recorded. Runs nothing, not even
          the canary, when the scope picks no case.
          A case tagged ${passKTag} runs ${passKRuns} times in one call, never
          more, whatever --runs says, with a cost ceiling ${passKRuns} times a case's.
          Each run's workspace must hold ${entriesFile}, a JSON array of
          classify-stories entries, read from the run's kept folder before
          the TMPDIR goes; a run whose file is missing or malformed lists
          the case to rerun, recording nothing. Its story agreement is the
          share of its stories, those its spec lists or any run classes,
          whose (part, class) set is the same in all ${passKRuns} runs, a story
          missing from a run, or from every run, disagreeing; its verdict is
          pass at ${agreementPassMark} or more, a regression alarm the operator can
          revise, and its entry gains that agreement. A regressed one is
          listed with its agreement, and its annotation reads
          ::warning title=Eval regression::<case> had a story agreement of <agreement>, below ${agreementPassMark}
          The JSON then also lists agreement, each such case with its
          storyAgreement and, from the committed story ledger of the spec
          it declares, ledger: the share of stories whose ${passKRuns}-run
          consensus matches the ledger's rows, a story superseded in whole
          or part left out, with each mismatch, or unreadable and why. It is
          never recorded and never changes the exit code.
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
  const tempFolder = input.tempFolder ?? tmpdir();
  if (command === "run") {
    const options = runOptions(rest);
    if (options === undefined)
      return { exitCode: 2, stdout: "", stderr: usage };
    return runCases(input.repoRoot, options, env, tempFolder);
  }
  if (command === "fake-gh") {
    const [workspace, ...extra] = rest;
    if (
      workspace === undefined ||
      workspace.startsWith("-") ||
      extra.length > 0
    )
      return { exitCode: 2, stdout: "", stderr: usage };
    return addFakeGh(resolve(input.repoRoot, workspace), env);
  }
  if (command === "stale") {
    const options = staleOptions(rest);
    if (options === undefined)
      return { exitCode: 2, stdout: "", stderr: usage };
    if (options.base === undefined) return stale(input.repoRoot, env);
    return staleSince(input.repoRoot, options.base, env, tempFolder);
  }
  if (command !== "scaffold" && rest.length > 0)
    return { exitCode: 2, stdout: "", stderr: usage };
  switch (command) {
    case "check":
      return check(input.repoRoot, env);
    case "rehash":
      return rehash(
        input.repoRoot,
        env,
        input.previousCaseHashes ?? previousCaseHashes,
      );
    case "scaffold":
      return scaffoldCase(input.repoRoot, rest, env);
    default:
      return { exitCode: 2, stdout: "", stderr: usage };
  }
}

function staleOptions(
  args: readonly string[],
): { base?: string | undefined } | undefined {
  try {
    return parseArgs({
      args: [...args],
      options: { base: { type: "string" } },
    }).values;
  } catch {
    return undefined;
  }
}

function runOptions(args: readonly string[]): RunOptions | undefined {
  let values: {
    all?: boolean;
    stale?: boolean;
    base?: string;
    case?: string[];
    "no-skill-arm"?: boolean;
    runs?: string;
    "no-record"?: boolean;
  };
  try {
    ({ values } = parseArgs({
      args: [...args],
      options: {
        all: { type: "boolean" },
        stale: { type: "boolean" },
        base: { type: "string" },
        case: { type: "string", multiple: true },
        "no-skill-arm": { type: "boolean" },
        runs: { type: "string" },
        "no-record": { type: "boolean" },
      },
    }));
  } catch {
    return undefined;
  }
  const { base } = values;
  if (base !== undefined && !values.stale) return undefined;
  const stale = values.stale ? { base } : false;
  const noRecord = values["no-record"] ?? false;
  if (values.runs !== undefined && !/^[1-9]\d*$/.test(values.runs))
    return undefined;
  const runs = values.runs === undefined ? undefined : Number(values.runs);
  if (runs !== undefined && !noRecord) return undefined;
  const noSkillArm = values["no-skill-arm"] ?? false;
  const howToRun = { noSkillArm, runs, noRecord };
  if (values.all)
    return stale || values.case !== undefined
      ? undefined
      : { stale, globs: [], ...howToRun };
  if (!stale && values.case === undefined) return undefined;
  return { stale, globs: values.case ?? [], ...howToRun };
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
  const read = await readAndBuildCase(repoRoot, evalCase, env);
  if (!read.ok) return refuseFor(read.findings);
  const target = resolve(repoRoot, workspace);
  if (!(await isEmptyFolder(target)))
    return refuse(`${workspace}: isn't an empty folder`);
  await layWorkspace(read.built.environment, target);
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
  if (!state.readable) return refuseFor(state.findings);
  return {
    exitCode: 0,
    stdout: `${JSON.stringify({ stale: state.stale }, null, 2)}\n`,
    stderr: "",
  };
}

async function staleSince(
  repoRoot: string,
  base: string,
  env: NodeJS.ProcessEnv,
  tempFolder: string,
): Promise<EvalsOutput> {
  const state = await evalState(repoRoot, env);
  if (!state.readable) return refuseFor(state.findings);
  const compared = await compareWithBase(
    state,
    repoRoot,
    base,
    env,
    tempFolder,
  );
  if (!compared.ok) return refuse(compared.reason);
  return {
    exitCode: 0,
    stdout: `${JSON.stringify(compared.split, null, 2)}\n`,
    stderr: "",
  };
}

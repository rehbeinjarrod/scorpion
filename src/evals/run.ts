import { spawn } from "node:child_process";
import {
  access,
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
} from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join, matchesGlob, relative } from "node:path";
import * as z from "zod";
import { storyNumbers } from "../markdown/stories.ts";
import type { EvalLedger, Verdict } from "../schemas/eval-ledger.ts";
import { ledgerSuffix, storyLedger } from "../schemas/ledger.ts";
import {
  agreementPassMark,
  agreementVerdict,
  entriesFile,
  isPassK,
  type Kept,
  type LedgerMismatch,
  landedSpecsOf,
  ledgerAgreement,
  passKRuns,
  passKTag,
  type Scored,
  scoreRuns,
} from "./agreement.ts";
import {
  CaseFileError,
  canaryTag,
  casesFolder,
  type EvalCase,
  readCase,
} from "./cases.ts";
import { evalState } from "./check.ts";
import { buildCases, type HashedCase, layPlugin } from "./environment.ts";
import { reasonOf } from "./files.ts";
import { triggerTag } from "./inputs.ts";
import { type EvalsOutput, refuse, refuseFor } from "./output.ts";
import {
  evalPluginFolder,
  keepWritesToOwner,
  pluginCasesFolder,
  pluginResultsFolder,
} from "./plugin.ts";
import { readSources, writeLedger } from "./sources.ts";
import {
  extraRuns,
  givesVerdict,
  needsExtraRuns,
  verdictOf,
  verdictRunsRule,
} from "./verdict.ts";

export const costCeilingUsd = 10;

export const gatedTools = ["Bash", "Write", "Edit", "WebFetch", "WebSearch"];

export const tempFolderPrefix = ".scorpion-evals-";

const pinnedClaude = "node_modules/.bin/claude";

export const resultsFolder = `${evalPluginFolder}/${pluginCasesFolder}/${pluginResultsFolder}`;

export const tracesFolder = `${resultsFolder}/traces`;

export const tokenVariable = "CLAUDE_CODE_OAUTH_TOKEN";

export const tokenFile = ".config/scorpion/evals.env";

export type RunOptions = {
  stale: boolean;
  globs: string[];
  noSkillArm: boolean;
  runs: number | undefined;
  noRecord: boolean;
};

const runResult = z.looseObject({
  tracePath: z.string().optional(),
  score: z.number().min(0).max(1).nullish(),
  error: z.string().nullish(),
  skippedPaidGraders: z.boolean().optional(),
  graders: z
    .array(
      z.looseObject({
        name: z.string(),
        passed: z.boolean(),
        scored: z.boolean().optional(),
      }),
    )
    .default([]),
});

const evalResult = z.looseObject({
  partial: z.boolean().optional(),
  costUsd: z.number().nonnegative(),
  cases: z.tuple([
    z.looseObject({
      aggregates: z.looseObject({ score: z.number().min(0).max(1) }),
      arms: z.looseObject({
        with: z.array(runResult).min(1),
        without: z.array(runResult).optional(),
      }),
    }),
  ]),
});

type Ran = {
  ok: true;
  score: number;
  scores: number[];
  failedGraders: string[];
  runs: number;
  passes: number;
  costUsd: number;
  tracePaths: (string | undefined)[];
  kept: Kept[];
};

type Failed = { ok: false; reason: string };

type Outcome = Ran | Failed;

type Counted = Omit<Ran, "failedGraders" | "tracePaths" | "kept">;

function meanOf(scores: number[]): number {
  return scores.reduce((sum, score) => sum + score, 0) / scores.length;
}

function merged(first: Ran, extra: Ran): Counted {
  const scores = [...first.scores, ...extra.scores];
  return {
    ok: true,
    score: meanOf(scores),
    scores,
    runs: first.runs + extra.runs,
    passes: first.passes + extra.passes,
    costUsd: first.costUsd + extra.costUsd,
  };
}

function readOutcome(stdout: string): Outcome {
  let parsed: z.infer<typeof evalResult>;
  try {
    parsed = evalResult.parse(JSON.parse(stdout));
  } catch (error) {
    return {
      ok: false,
      reason: `printed no readable result: ${reasonOf(error)}`,
    };
  }
  if (parsed.partial) return { ok: false, reason: "ended partial" };
  const [result] = parsed.cases;
  const runs = [...result.arms.with, ...(result.arms.without ?? [])];
  const error = runs.find((run) => run.error)?.error;
  if (error) return { ok: false, reason: `a run ended on an error: ${error}` };
  if (runs.some((run) => run.skippedPaidGraders))
    return { ok: false, reason: "skipped its paid graders" };
  const scores = result.arms.with.flatMap((run) =>
    typeof run.score === "number" ? [run.score] : [],
  );
  if (scores.length < result.arms.with.length)
    return { ok: false, reason: "a run has no score" };
  const failedIn = (run: z.infer<typeof runResult>) =>
    run.graders
      .filter((grader) => !grader.passed && grader.scored !== false)
      .map((grader) => grader.name);
  const failedGraders = result.arms.with.flatMap(failedIn);
  return {
    ok: true,
    score: result.aggregates.score,
    scores,
    failedGraders: [...new Set(failedGraders)],
    runs: result.arms.with.length,
    passes: result.arms.with.filter((run) => failedIn(run).length === 0).length,
    costUsd: parsed.costUsd,
    tracePaths: result.arms.with.map((run) => run.tracePath),
    kept: [],
  };
}

function evalCli(
  root: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((done, fail) => {
    const child = spawn(join(root, pinnedClaude), args, {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr += chunk;
    });
    child.on("error", fail);
    child.on("close", () => done({ stdout, stderr }));
  });
}

async function unsealedTraces(
  folder: string,
  traces: string[] = [],
): Promise<string[]> {
  try {
    await chmod(folder, 0o700);
    for (const entry of await readdir(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) await unsealedTraces(path, traces);
      else if (entry.isFile() && entry.name === "trace.jsonl")
        traces.push(path);
    }
  } catch {}
  return traces;
}

async function keepTraces(
  folder: string,
  traces: string[],
  keepIn: string,
): Promise<void> {
  for (const trace of traces) {
    const kept = join(keepIn, relative(folder, trace));
    try {
      await mkdir(dirname(kept), { recursive: true });
      await copyFile(trace, kept);
    } catch {}
  }
}

function keptRunOf(tracePath: string): {
  runFolder: string;
  sealed: string;
  workspace: string;
} {
  const runFolder = dirname(dirname(tracePath));
  const sealed = join(runFolder, "sealed");
  return { runFolder, sealed, workspace: join(sealed, "home", "cwd") };
}

async function keptEntries(
  folder: string,
  tracePath: string | undefined,
  run: number,
): Promise<Kept> {
  if (tracePath === undefined)
    return {
      reason: `run ${run}'s result names no trace, so its workspace can't be found`,
    };
  const { runFolder, sealed, workspace } = keptRunOf(tracePath);
  let inFolder: boolean;
  try {
    inFolder = dirname(await realpath(runFolder)) === (await realpath(folder));
  } catch (error) {
    return {
      reason: `run ${run}'s kept folder ${runFolder} can't be found: ${reasonOf(error)}`,
    };
  }
  if (!inFolder)
    return {
      reason: `run ${run}'s trace ${tracePath} isn't in the TMPDIR claude was given, so its workspace can't be found`,
    };
  try {
    await chmod(runFolder, 0o700);
    await chmod(sealed, 0o700);
    return { text: await readFile(join(workspace, entriesFile), "utf8") };
  } catch (error) {
    return {
      reason: `run ${run} left no readable ${entriesFile}: ${reasonOf(error)}`,
    };
  }
}

async function removeIfPossible(folder: string): Promise<void> {
  try {
    await rm(folder, { recursive: true, maxRetries: 3 });
  } catch {}
}

async function withTempFolder<T>(
  env: NodeJS.ProcessEnv,
  keepTracesIn: string,
  use: (env: NodeJS.ProcessEnv, folder: string) => Promise<T>,
): Promise<T> {
  // The sandbox denies Bash all writes to /tmp, /var/tmp and /dev/shm, even to
  // the workspace that claude plugin eval lays in its temp folder.
  const folder = await mkdtemp(join(env.HOME ?? homedir(), tempFolderPrefix));
  try {
    return await use({ ...env, TMPDIR: folder }, folder);
  } finally {
    // With --keep-temp, claude seals each run's folder: read-only, with a
    // folder inside it that no one can open.
    const traces = await unsealedTraces(folder);
    await keepTraces(folder, traces, keepTracesIn);
    await removeIfPossible(folder);
  }
}

function caseName(folder: string): string {
  return folder.slice(`${casesFolder}/`.length);
}

function grants(evalCase: EvalCase): string[] {
  const granted = evalCase.allowedTools.filter((tool) =>
    gatedTools.includes(tool.replace(/\(.*/, "")),
  );
  return granted.length > 0 ? ["--allow-tools", ...granted] : [];
}

async function runCase(
  root: string,
  { evalCase, environment }: HashedCase,
  ledger: EvalLedger,
  options: RunOptions,
  runs: number | undefined,
  maxCostUsd: number,
  env: NodeJS.ProcessEnv,
): Promise<Outcome> {
  const target = join(
    root,
    evalPluginFolder,
    pluginCasesFolder,
    caseName(evalCase.folder),
    evalCase.file,
  );
  const args = [
    "plugin",
    "eval",
    target,
    "--scaffold",
    "--trust-plugin",
    "--no-publish",
    "--model",
    ledger.model,
    "--judge-model",
    ledger.judgeModel,
    "--max-cost-usd",
    String(maxCostUsd),
    "--ablation",
    options.noSkillArm && !evalCase.tags.includes(triggerTag)
      ? "with-without"
      : "none",
    "--keep-temp",
    ...(runs === undefined ? [] : ["--runs", String(runs)]),
    ...grants(evalCase),
    "--json",
  ];
  let ran: { outcome: Outcome; stderr: string };
  try {
    await layPlugin(environment, root);
    await keepWritesToOwner(join(root, evalPluginFolder));
    ran = await withTempFolder(
      env,
      join(root, tracesFolder, caseName(evalCase.folder)),
      async (caseEnv, folder) => {
        const { stdout, stderr } = await evalCli(root, args, caseEnv);
        const outcome = readOutcome(stdout);
        if (outcome.ok && isPassK(evalCase.tags))
          for (const [i, tracePath] of outcome.tracePaths.entries())
            outcome.kept.push(await keptEntries(folder, tracePath, i + 1));
        return { outcome, stderr };
      },
    );
  } catch (error) {
    return { ok: false, reason: `the CLI couldn't start: ${reasonOf(error)}` };
  }
  const { outcome, stderr } = ran;
  if (!outcome.ok && stderr.trim() !== "")
    return { ok: false, reason: `${outcome.reason}\n${stderr.trim()}` };
  return outcome;
}

async function hashNow(
  root: string,
  folder: string,
  env: NodeJS.ProcessEnv,
): Promise<string | undefined> {
  const evalCase = await readCase(root, folder);
  if (evalCase === undefined)
    throw new Error("it has no case.yaml or prompt.md");
  const read = await readSources(root, env);
  if (!read.ok)
    throw new Error(
      read.findings.map((f) => `${f.path}: ${f.message}`).join("; "),
    );
  const [built] = await buildCases([evalCase], read.sources);
  return built?.hash;
}

async function environmentMoved(
  root: string,
  { evalCase, hash }: HashedCase,
  env: NodeJS.ProcessEnv,
): Promise<string | undefined> {
  try {
    if ((await hashNow(root, evalCase.folder, env)) === hash) return undefined;
  } catch (error) {
    const path = error instanceof CaseFileError ? `${error.path}: ` : "";
    return `its case environment can't be rebuilt after the run: ${path}${reasonOf(error)}`;
  }
  return "its case environment changed during the run, so its result may not come from the files its hash covers";
}

function lowScore({ score, failedGraders }: Ran): string {
  const failing =
    failedGraders.length > 0 ? `, failing ${failedGraders.join(", ")}` : "";
  return `it scored ${score}${failing}`;
}

type Regressed = {
  case: string;
  passes: number;
  runs: number;
  agreement?: number;
};

function annotations(regressed: Regressed[]): string {
  return regressed
    .map(
      (r) =>
        `::warning title=Eval regression::${r.case} ${
          r.agreement === undefined
            ? `passed ${r.passes} of ${r.runs} runs`
            : `had a story agreement of ${r.agreement}, below ${agreementPassMark}`
        }\n`,
    )
    .join("");
}

type LedgerReport =
  | { path: string; agreement: number; mismatches: LedgerMismatch[] }
  | { path: string; unreadable: string };

type AgreementReport = {
  case: string;
  storyAgreement: number;
  ledger: LedgerReport | null;
};

async function specStoriesOf(
  root: string,
  evalCase: EvalCase,
): Promise<Set<number>> {
  const texts = await Promise.all(
    landedSpecsOf(evalCase.inputs).map((spec) =>
      readFile(join(root, spec), "utf8"),
    ),
  );
  return new Set(texts.flatMap((text) => [...storyNumbers(text)]));
}

async function ledgerReport(
  root: string,
  evalCase: EvalCase,
  scored: Extract<Scored, { ok: true }>,
): Promise<LedgerReport | null> {
  const [spec] = landedSpecsOf(evalCase.inputs);
  if (spec === undefined) return null;
  const path = `${spec.slice(0, -".md".length)}${ledgerSuffix}`;
  let rows: z.infer<typeof storyLedger>["rows"];
  try {
    rows = storyLedger.parse(
      JSON.parse(await readFile(join(root, path), "utf8")),
    ).rows;
  } catch (error) {
    return { path, unreadable: reasonOf(error) };
  }
  return { path, ...ledgerAgreement(scored.consensus, rows) };
}

function today(): string {
  return new Date().toLocaleDateString("sv-SE");
}

function ranOn(env: NodeJS.ProcessEnv): string {
  return env.GITHUB_ACTIONS === "true"
    ? `${env.GITHUB_SERVER_URL}/${env.GITHUB_REPOSITORY}/actions/runs/${env.GITHUB_RUN_ID}`
    : "local";
}

function matches(globs: string[]) {
  return ({ evalCase }: HashedCase) =>
    globs.length === 0 ||
    globs.some((glob) => matchesGlob(caseName(evalCase.folder), glob));
}

const tokenLine = new RegExp(
  `^\\s*(?:export\\s+)?${tokenVariable}=(["']?)([^\\r\\n]*?)\\1\\s*$`,
  "m",
);

async function envWithToken(
  env: NodeJS.ProcessEnv,
): Promise<NodeJS.ProcessEnv | undefined> {
  if (env[tokenVariable]) return env;
  const file = join(env.HOME ?? homedir(), tokenFile);
  const token = (await readFile(file, "utf8").catch(() => "")).match(
    tokenLine,
  )?.[2];
  return token ? { ...env, [tokenVariable]: token } : undefined;
}

export async function runCases(
  root: string,
  options: RunOptions,
  env: NodeJS.ProcessEnv,
): Promise<EvalsOutput> {
  const state = await evalState(root, env);
  if (!state.readable || state.findings.length > 0)
    return refuseFor(state.findings);
  const { ledger, cases, sources } = state;
  const stale = new Set(state.stale.map((c) => c.case));
  const canaries = cases.filter((c) => c.evalCase.tags.includes(canaryTag));
  if (canaries.length === 0)
    return refuse(`${casesFolder} has no canary case, tagged ${canaryTag}`);
  const unmatched = options.globs.find((glob) => !cases.some(matches([glob])));
  if (unmatched !== undefined)
    return refuse(`${unmatched} matches no eval case`);
  const picked = cases
    .filter(matches(options.globs))
    .filter(({ evalCase }) => !options.stale || stale.has(evalCase.folder));
  const recorded: { case: string; score: number }[] = [];
  const regressed: Regressed[] = [];
  const measured: { case: string; scores: number[]; mean: number }[] = [];
  const rerun: { case: string; reason: string }[] = [];
  const agreement: AgreementReport[] = [];
  const report = (exitCode: number): EvalsOutput => ({
    exitCode,
    stdout: `${JSON.stringify(
      {
        ...(options.noRecord
          ? { measured, rerun }
          : { recorded, regressed, rerun }),
        ...(agreement.length > 0 ? { agreement } : {}),
      },
      null,
      2,
    )}\n`,
    stderr: env.GITHUB_ACTIONS === "true" ? annotations(regressed) : "",
  });
  if (picked.length === 0) return report(0);
  try {
    await access(join(root, pinnedClaude));
  } catch {
    return refuse(`${pinnedClaude} is missing: run npm install`);
  }
  const claudeEnv = await envWithToken(env);
  if (claudeEnv === undefined)
    return refuse(
      `no ${tokenVariable} in the environment or in ~/${tokenFile}: set it, or add a line ${tokenVariable}=<token> to the file`,
    );
  await rm(join(root, evalPluginFolder), { recursive: true, force: true });
  const evaluate = async (
    hashed: HashedCase,
    runs: number | undefined,
    maxCostUsd: number,
  ): Promise<Outcome> => {
    const outcome = await runCase(
      root,
      hashed,
      ledger,
      options,
      runs,
      maxCostUsd,
      claudeEnv,
    );
    const moved = await environmentMoved(root, hashed, env);
    if (moved === undefined) return outcome;
    return {
      ok: false,
      reason: outcome.ok ? moved : `${outcome.reason}\n${moved}`,
    };
  };
  const evaluateCase = async (
    hashed: HashedCase,
  ): Promise<Counted | Failed> => {
    const maxCostUsd = costCeilingUsd * (options.runs ?? 1);
    const first = await evaluate(hashed, options.runs, maxCostUsd);
    if (
      !first.ok ||
      options.noRecord ||
      !needsExtraRuns(first.passes, first.runs)
    )
      return first;
    const extra = await evaluate(hashed, extraRuns, maxCostUsd);
    if (!extra.ok)
      return {
        ok: false,
        reason: `in its ${extraRuns} extra runs: ${extra.reason}`,
      };
    return merged(first, extra);
  };

  const verdictFor = (outcome: Counted, agreement?: number): Verdict =>
    agreement === undefined
      ? verdictOf(outcome.passes, outcome.runs)
      : agreementVerdict(agreement);
  const entryFor = (
    hashed: HashedCase,
    outcome: Counted,
    agreement?: number,
  ) => ({
    hash: hashed.hash,
    model: ledger.model,
    judgeModel: ledger.judgeModel,
    cliVersion: sources.pins.cliVersion,
    runs: outcome.runs,
    passes: outcome.passes,
    verdict: verdictFor(outcome, agreement),
    ...(agreement === undefined ? {} : { agreement }),
    score: outcome.score,
    costUsd: outcome.costUsd,
    date: today(),
    ranOn: ranOn(env),
  });
  const settle = async (
    hashed: HashedCase,
    outcome: Counted,
    agreement?: number,
  ): Promise<void> => {
    const folder = hashed.evalCase.folder;
    if (options.noRecord) {
      const { scores } = outcome;
      measured.push({ case: folder, scores, mean: meanOf(scores) });
      return;
    }
    ledger.cases[folder] = entryFor(hashed, outcome, agreement);
    recorded.push({ case: folder, score: outcome.score });
    const { passes, runs } = outcome;
    if (verdictFor(outcome, agreement) === "fail")
      regressed.push({
        case: folder,
        passes,
        runs,
        ...(agreement === undefined ? {} : { agreement }),
      });
    await writeLedger(root, ledger);
  };
  const scorePassK = async (hashed: HashedCase): Promise<void> => {
    const specStories = await specStoriesOf(root, hashed.evalCase);
    const outcome = await evaluate(
      hashed,
      passKRuns,
      costCeilingUsd * passKRuns,
    );
    const toRerun = (reason: string) =>
      rerun.push({ case: hashed.evalCase.folder, reason });
    if (!outcome.ok) return void toRerun(outcome.reason);
    const scored: Scored =
      outcome.runs === passKRuns
        ? scoreRuns(outcome.kept, specStories)
        : {
            ok: false,
            reason: `it ran ${outcome.runs} times, but a ${passKTag} case makes ${passKRuns}`,
          };
    if (!scored.ok) return void toRerun(scored.reason);
    agreement.push({
      case: hashed.evalCase.folder,
      storyAgreement: scored.agreement,
      ledger: await ledgerReport(root, hashed.evalCase, scored),
    });
    await settle(hashed, outcome, scored.agreement);
  };
  const passed: [HashedCase, Ran][] = [];
  for (const hashed of canaries) {
    const outcome = await evaluate(hashed, undefined, costCeilingUsd);
    if (!outcome.ok || outcome.score < 1)
      return {
        exitCode: 1,
        stdout: "",
        stderr: `The canary case ${hashed.evalCase.folder} failed, so nothing recorded: ${
          outcome.ok ? lowScore(outcome) : outcome.reason
        }\n`,
      };
    passed.push([hashed, outcome]);
  }
  for (const [hashed, outcome] of passed) await settle(hashed, outcome);
  for (const hashed of picked) {
    if (canaries.includes(hashed)) continue;
    if (isPassK(hashed.evalCase.tags)) {
      await scorePassK(hashed);
      continue;
    }
    const outcome = await evaluateCase(hashed);
    if (!outcome.ok) {
      rerun.push({ case: hashed.evalCase.folder, reason: outcome.reason });
      continue;
    }
    if (!options.noRecord && !givesVerdict(outcome.runs)) {
      rerun.push({
        case: hashed.evalCase.folder,
        reason: `it ran ${outcome.runs} times, but ${verdictRunsRule}`,
      });
      continue;
    }
    await settle(hashed, outcome);
  }
  return report(rerun.length > 0 ? 1 : 0);
}

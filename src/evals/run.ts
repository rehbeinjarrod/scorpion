import { spawn } from "node:child_process";
import { writeFile } from "node:fs/promises";
import { join, matchesGlob } from "node:path";
import * as z from "zod";
import { GitError } from "../git/run.ts";
import type { EvalLedger } from "../schemas/eval-ledger.ts";
import { caseFile, casesFolder } from "./cases.ts";
import { evalState, type HashedCase, ledgerPath } from "./check.ts";
import { reasonOf } from "./files.ts";
import {
  evalPluginFolder,
  pluginCasesFolder,
  writeEvalPlugin,
} from "./plugin.ts";
import { RepoFiles } from "./repo-files.ts";

export const canaryTag = "canary";

export const maxCostUsd = 10;

export const grantedTools = ["Bash", "Write", "Edit"];

const pinnedClaude = "node_modules/.bin/claude";

export type RunScope =
  | { kind: "all" }
  | { kind: "stale"; glob: string | undefined }
  | { kind: "case"; glob: string };

export type RunOutcome = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const runResult = z.looseObject({
  error: z.string().nullish(),
  skippedPaidGraders: z.boolean().optional(),
});

const evalResult = z.looseObject({
  partial: z.boolean().optional(),
  costUsd: z.number().nonnegative(),
  cases: z
    .array(
      z.looseObject({
        aggregates: z.looseObject({ score: z.number().min(0).max(1) }),
        arms: z.looseObject({
          with: z.array(runResult).min(1),
          without: z.array(runResult).optional(),
        }),
      }),
    )
    .length(1),
});

type Outcome =
  | { ok: true; score: number; runs: number; costUsd: number }
  | { ok: false; reason: string };

function judge(stdout: string): Outcome {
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
  if (result === undefined) return { ok: false, reason: "ran no case" };
  const runs = [...result.arms.with, ...(result.arms.without ?? [])];
  const error = runs.find((run) => run.error)?.error;
  if (error) return { ok: false, reason: `a run ended on an error: ${error}` };
  if (runs.some((run) => run.skippedPaidGraders))
    return { ok: false, reason: "skipped its paid graders" };
  return {
    ok: true,
    score: result.aggregates.score,
    runs: result.arms.with.length,
    costUsd: parsed.costUsd,
  };
}

function evalCli(
  root: string,
  args: readonly string[],
  env: NodeJS.ProcessEnv,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((done, fail) => {
    const child = spawn(join(root, pinnedClaude), args, {
      cwd: root,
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

async function runCase(
  root: string,
  folder: string,
  ledger: EvalLedger,
  env: NodeJS.ProcessEnv,
): Promise<Outcome> {
  const file = await caseFile(root, folder);
  const target = join(
    root,
    evalPluginFolder,
    pluginCasesFolder,
    folder.slice(`${casesFolder}/`.length),
    file ?? "case.yaml",
  );
  const { stdout, stderr } = await evalCli(
    root,
    [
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
      "--allow-tools",
      ...grantedTools,
      "--json",
    ],
    env,
  );
  const outcome = judge(stdout);
  if (!outcome.ok && stderr.trim() !== "")
    return { ok: false, reason: `${outcome.reason}\n${stderr.trim()}` };
  return outcome;
}

function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function ranOn(env: NodeJS.ProcessEnv): string {
  const {
    GITHUB_ACTIONS,
    GITHUB_SERVER_URL,
    GITHUB_REPOSITORY,
    GITHUB_RUN_ID,
  } = env;
  return GITHUB_ACTIONS === "true" &&
    GITHUB_SERVER_URL &&
    GITHUB_REPOSITORY &&
    GITHUB_RUN_ID
    ? `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`
    : "local";
}

function refuse(reason: string): RunOutcome {
  return { exitCode: 2, stdout: "", stderr: `${reason}\n` };
}

function chosen(
  cases: readonly HashedCase[],
  stale: ReadonlySet<string>,
  scope: RunScope,
): HashedCase[] {
  return cases.filter(({ evalCase }) => {
    if (scope.kind === "all") return true;
    if (scope.kind === "stale" && !stale.has(evalCase.folder)) return false;
    return (
      scope.glob === undefined ||
      matchesGlob(evalCase.folder.slice(`${casesFolder}/`.length), scope.glob)
    );
  });
}

export async function runCases(
  root: string,
  scope: RunScope,
  env: NodeJS.ProcessEnv,
): Promise<RunOutcome> {
  const state = await evalState(root, env);
  if (!state.readable || state.findings.length > 0)
    return refuse(
      state.findings.map((f) => `${f.path}: ${f.message}`).join("\n"),
    );
  const { ledger, cases, inputs } = state;
  const stale = new Set(state.stale.map((c) => c.case));
  const canaries = cases.filter((c) => c.evalCase.tags.includes(canaryTag));
  if (canaries.length === 0)
    return refuse(`${casesFolder} has no canary case, tagged ${canaryTag}`);
  const picked = chosen(cases, stale, scope);
  if (scope.kind === "case" && picked.length === 0)
    return refuse(`${scope.glob} matches no eval case`);
  let files: RepoFiles;
  try {
    files = await RepoFiles.list(root, env);
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return refuse(error.message);
  }
  await writeEvalPlugin(root, inputs.pluginHooks, files);

  const result = (hashed: HashedCase, outcome: Outcome & { ok: true }) => ({
    hash: hashed.hash,
    model: ledger.model,
    judgeModel: ledger.judgeModel,
    cliVersion: inputs.pins.cliVersion,
    runs: outcome.runs,
    score: outcome.score,
    costUsd: outcome.costUsd,
    date: today(),
    ranOn: ranOn(env),
  });
  const recorded: { case: string; score: number }[] = [];
  const rerun: { case: string; reason: string }[] = [];
  const updated = { ...ledger.cases };
  for (const hashed of canaries) {
    const outcome = await runCase(root, hashed.evalCase.folder, ledger, env);
    if (!outcome.ok || outcome.score < 1)
      return {
        exitCode: 1,
        stdout: "",
        stderr: `The canary case ${hashed.evalCase.folder} failed, so nothing recorded: ${
          outcome.ok ? `it scored ${outcome.score}` : outcome.reason
        }\n`,
      };
    updated[hashed.evalCase.folder] = result(hashed, outcome);
    recorded.push({ case: hashed.evalCase.folder, score: outcome.score });
  }
  for (const hashed of picked) {
    if (canaries.includes(hashed)) continue;
    const folder = hashed.evalCase.folder;
    const outcome = await runCase(root, folder, ledger, env);
    if (!outcome.ok) {
      rerun.push({ case: folder, reason: outcome.reason });
      continue;
    }
    updated[folder] = result(hashed, outcome);
    recorded.push({ case: folder, score: outcome.score });
  }
  const sorted = Object.fromEntries(
    Object.entries(updated).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
  await writeFile(
    join(root, ledgerPath),
    `${JSON.stringify({ ...ledger, cases: sorted }, null, 2)}\n`,
  );
  const failed = recorded.some((r) => r.score < 1);
  return {
    exitCode: rerun.length > 0 || failed ? 1 : 0,
    stdout: `${JSON.stringify({ recorded, rerun }, null, 2)}\n`,
    stderr: "",
  };
}

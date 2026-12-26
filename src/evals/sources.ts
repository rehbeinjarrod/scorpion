import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import * as z from "zod";
import { GitError } from "../git/run.ts";
import { type EvalLedger, evalLedger } from "../schemas/eval-ledger.ts";
import { type Finding, readJson } from "./files.ts";
import { toolClosure } from "./inputs.ts";
import { type EvalPluginHooks, readEvalPluginHooks } from "./plugin.ts";
import { RepoFiles } from "./repo-files.ts";

export const ledgerPath = "evals/ledger.json";

export async function writeLedger(
  root: string,
  ledger: EvalLedger,
): Promise<void> {
  await writeFile(
    join(root, ledgerPath),
    `${JSON.stringify(ledger, null, 2)}\n`,
  );
}

const cliPackage = "@anthropic-ai/claude-code";

const cliPin = z.object({
  devDependencies: z.object({ [cliPackage]: z.string() }),
});

function pinnedCli(data: unknown): string | undefined {
  return cliPin.safeParse(data).data?.devDependencies[cliPackage];
}

export type Pins = { model: string; judgeModel: string; cliVersion: string };

export type Sources = {
  pins: Pins;
  pluginHooks: EvalPluginHooks;
  toolClosure: string[];
  files: RepoFiles;
};

export type ReadSources =
  | { ok: true; ledger: EvalLedger; sources: Sources }
  | { ok: false; findings: Finding[] };

async function readLedger(root: string): Promise<EvalLedger | Finding> {
  const read = await readJson(root, ledgerPath);
  if (!read.ok) return read.finding;
  const parsed = evalLedger.safeParse(read.data);
  return parsed.success
    ? parsed.data
    : {
        path: ledgerPath,
        message: `breaks its schema: ${parsed.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; ")}`,
      };
}

async function listFiles(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<RepoFiles | Finding> {
  try {
    return await RepoFiles.list(root, env);
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return { path: ".", message: error.message };
  }
}

export async function readSources(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<ReadSources> {
  const findings: Finding[] = [];
  const ledger = await readLedger(root);
  if ("path" in ledger) findings.push(ledger);
  const packageJson = await readJson(root, "package.json");
  const cliVersion = packageJson.ok ? pinnedCli(packageJson.data) : undefined;
  if (cliVersion === undefined)
    findings.push({
      path: "package.json",
      message: `pins no ${cliPackage} version`,
    });
  const hooks = await readEvalPluginHooks(root);
  if (!hooks.ok) findings.push(hooks.finding);
  const closure = await toolClosure(root);
  if (!closure.ok)
    findings.push({
      path: "scripts",
      message: `can't be bundled to find the files the CLIs import: ${closure.reason}`,
    });
  const files = await listFiles(root, env);
  if ("path" in files) findings.push(files);
  if (
    "path" in ledger ||
    cliVersion === undefined ||
    !hooks.ok ||
    !closure.ok ||
    "path" in files
  )
    return { ok: false, findings };
  const { model, judgeModel } = ledger;
  return {
    ok: true,
    ledger,
    sources: {
      pins: { model, judgeModel, cliVersion },
      pluginHooks: hooks.hooks,
      toolClosure: closure.files,
      files,
    },
  };
}

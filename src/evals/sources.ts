import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import * as z from "zod";
import { GitError } from "../git/run.ts";
import { type EvalLedger, evalLedger } from "../schemas/eval-ledger.ts";
import { type Finding, readJson } from "./files.ts";
import { lockfilePath, toolClosure } from "./inputs.ts";
import { type EvalPluginHooks, readEvalPluginHooks } from "./plugin.ts";
import { type FileToLay, RepoFiles } from "./repo-files.ts";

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
  lockfile: FileToLay;
  files: RepoFiles;
};

export type ReadSources =
  | { ok: true; ledger: EvalLedger; sources: Sources }
  | { ok: false; findings: Finding[] };

type Read<T> = { ok: true; value: T } | { ok: false; finding: Finding };

async function readLedger(root: string): Promise<Read<EvalLedger>> {
  const read = await readJson(root, ledgerPath);
  if (!read.ok) return read;
  const parsed = evalLedger.safeParse(read.data);
  return parsed.success
    ? { ok: true, value: parsed.data }
    : {
        ok: false,
        finding: {
          path: ledgerPath,
          message: `breaks its schema: ${parsed.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .join("; ")}`,
        },
      };
}

async function listFiles(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<Read<RepoFiles>> {
  try {
    return { ok: true, value: await RepoFiles.list(root, env) };
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return { ok: false, finding: { path: ".", message: error.message } };
  }
}

export async function readSources(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<ReadSources> {
  const findings: Finding[] = [];
  const ledger = await readLedger(root);
  if (!ledger.ok) findings.push(ledger.finding);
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
  if (!files.ok) findings.push(files.finding);
  const lockfile = files.ok ? await files.value.read(lockfilePath) : undefined;
  if (files.ok && lockfile === undefined)
    findings.push({ path: lockfilePath, message: "is missing" });
  if (
    !ledger.ok ||
    cliVersion === undefined ||
    !hooks.ok ||
    !closure.ok ||
    !files.ok ||
    lockfile === undefined
  )
    return { ok: false, findings };
  const { model, judgeModel } = ledger.value;
  return {
    ok: true,
    ledger: ledger.value,
    sources: {
      pins: { model, judgeModel, cliVersion },
      pluginHooks: hooks.hooks,
      toolClosure: closure.files,
      lockfile,
      files: files.value,
    },
  };
}

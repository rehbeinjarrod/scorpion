import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import * as z from "zod";
import { type EvalLedger, evalLedger } from "../schemas/eval-ledger.ts";
import { bundleClis, type Cli } from "./clis.ts";
import { type Finding, readJson, reasonOf } from "./files.ts";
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
  bundledClis: Cli[];
  files: RepoFiles;
};

export const pinnedModels = z.object({
  model: evalLedger.shape.model,
  judgeModel: evalLedger.shape.judgeModel,
});

export type PinnedModels = z.infer<typeof pinnedModels>;

export type ReadSources<Ledger> =
  | { ok: true; ledger: Ledger; sources: Sources }
  | { ok: false; findings: Finding[] };

type Read<T> = { ok: true; value: T } | { ok: false; finding: Finding };

async function readLedger<Ledger>(
  root: string,
  schema: z.ZodType<Ledger>,
): Promise<Read<Ledger>> {
  const read = await readJson(root, ledgerPath);
  if (!read.ok) return read;
  const parsed = schema.safeParse(read.data);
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
    return { ok: false, finding: { path: ".", message: reasonOf(error) } };
  }
}

export async function readSources<Ledger extends PinnedModels>(
  root: string,
  env: NodeJS.ProcessEnv,
  ledgerSchema: z.ZodType<Ledger>,
): Promise<ReadSources<Ledger>> {
  const findings: Finding[] = [];
  const ledger = await readLedger(root, ledgerSchema);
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
  const bundled = await bundleClis(root);
  findings.push(...bundled.findings);
  const files = await listFiles(root, env);
  if (!files.ok) findings.push(files.finding);
  if (
    !ledger.ok ||
    cliVersion === undefined ||
    !hooks.ok ||
    bundled.findings.length > 0 ||
    !files.ok
  )
    return { ok: false, findings };
  const { model, judgeModel } = ledger.value;
  return {
    ok: true,
    ledger: ledger.value,
    sources: {
      pins: { model, judgeModel, cliVersion },
      pluginHooks: hooks.hooks,
      bundledClis: bundled.clis,
      files: files.value,
    },
  };
}

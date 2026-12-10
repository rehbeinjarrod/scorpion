import { join } from "node:path";
import { GitError } from "../git/run.ts";
import { type EvalLedger, evalLedger } from "../schemas/eval-ledger.ts";
import { CaseFileError, type EvalCase, readCases } from "./cases.ts";
import { readIfPresent, reasonOf } from "./files.ts";
import { caseHashes, type SharedInputs } from "./hash.ts";
import { type EvalPluginHooks, evalPluginHooks } from "./plugin.ts";

export const ledgerPath = "evals/ledger.json";

const cliPackage = "@anthropic-ai/claude-code";

export type Finding = { path: string; message: string };

export type StaleCase = { case: string; hash: string };

export type EvalState =
  | { readable: true; findings: Finding[]; stale: StaleCase[] }
  | { readable: false; findings: Finding[] };

type Loaded =
  | { ok: true; ledger: EvalLedger; cases: EvalCase[]; inputs: SharedInputs }
  | { ok: false; findings: Finding[] };

async function readJson(
  root: string,
  path: string,
  ifMissing?: unknown,
): Promise<{ ok: true; data: unknown } | { ok: false; finding: Finding }> {
  const text = await readIfPresent(join(root, path));
  if (text === undefined)
    return ifMissing === undefined
      ? { ok: false, finding: { path, message: "is missing" } }
      : { ok: true, data: ifMissing };
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch (error) {
    return {
      ok: false,
      finding: { path, message: `isn't JSON: ${reasonOf(error)}` },
    };
  }
}

function pinnedCli(data: unknown): string | undefined {
  if (typeof data !== "object" || data === null) return undefined;
  for (const key of ["devDependencies", "dependencies"]) {
    const deps: unknown = Reflect.get(data, key);
    if (typeof deps !== "object" || deps === null) continue;
    const version: unknown = Reflect.get(deps, cliPackage);
    if (typeof version === "string") return version;
  }
  return undefined;
}

async function load(root: string): Promise<Loaded> {
  const findings: Finding[] = [];
  const ledgerJson = await readJson(root, ledgerPath);
  let ledger: EvalLedger | undefined;
  if (!ledgerJson.ok) findings.push(ledgerJson.finding);
  else {
    const parsed = evalLedger.safeParse(ledgerJson.data);
    if (parsed.success) ledger = parsed.data;
    else
      findings.push({
        path: ledgerPath,
        message: `breaks its schema: ${parsed.error.issues
          .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
          .join("; ")}`,
      });
  }
  const packageJson = await readJson(root, "package.json");
  const cliVersion = packageJson.ok ? pinnedCli(packageJson.data) : undefined;
  if (cliVersion === undefined)
    findings.push({
      path: "package.json",
      message: `pins no ${cliPackage} version`,
    });
  const settingsPath = ".claude/settings.json";
  let pluginHooks: EvalPluginHooks = { hooks: {} };
  const settings = await readJson(root, settingsPath, {});
  if (!settings.ok) findings.push(settings.finding);
  else {
    try {
      pluginHooks = evalPluginHooks(settings.data);
    } catch (error) {
      findings.push({
        path: settingsPath,
        message: `has unreadable hooks: ${reasonOf(error)}`,
      });
    }
  }
  let cases: EvalCase[] = [];
  try {
    cases = await readCases(root);
  } catch (error) {
    if (!(error instanceof CaseFileError)) throw error;
    findings.push({ path: error.path, message: error.message });
  }
  if (ledger === undefined || cliVersion === undefined || findings.length > 0)
    return { ok: false, findings };
  const pins = {
    model: ledger.model,
    judgeModel: ledger.judgeModel,
    cliVersion,
  };
  return { ok: true, ledger, cases, inputs: { pins, pluginHooks } };
}

const storyTag = /^story:\d+[a-z]*$/;

async function tagFindings(
  root: string,
  evalCase: EvalCase,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const path = evalCase.folder;
  const specTags = evalCase.tags.filter((tag) => tag.startsWith("spec:"));
  const storyTags = evalCase.tags.filter((tag) => tag.startsWith("story:"));
  for (const tag of evalCase.tags) {
    if (tag.startsWith("story:") && !storyTag.test(tag))
      findings.push({
        path,
        message: `bad tag ${tag}: a story tag is story:<n><part>`,
      });
    if (tag.startsWith("spec:")) {
      const slug = tag.slice("spec:".length);
      const ledger = `docs/specs/${slug}.ledger.json`;
      if (
        !/^[a-z0-9-]+$/.test(slug) ||
        (await readIfPresent(join(root, ledger))) === undefined
      )
        findings.push({
          path,
          message: `bad tag ${tag}: docs/specs has no such ledger`,
        });
    }
  }
  if (storyTags.length > 0 && specTags.length !== 1)
    findings.push({
      path,
      message: `has ${specTags.length} spec: tags, but a case with story tags has exactly one`,
    });
  return findings;
}

/** The ledger's damage, and the cases whose recorded hash isn't current. */
export async function evalState(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<EvalState> {
  const loaded = await load(root);
  if (!loaded.ok) return { readable: false, findings: loaded.findings };
  const { ledger, cases, inputs } = loaded;
  let hashes: Map<string, string>;
  try {
    hashes = await caseHashes(root, cases, inputs, env);
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return {
      readable: false,
      findings: [{ path: ".", message: error.message }],
    };
  }
  const findings: Finding[] = [];
  const stale: StaleCase[] = [];
  for (const evalCase of cases) {
    const path = evalCase.folder;
    if (!Object.hasOwn(ledger.cases, path))
      findings.push({ path, message: `has no entry in ${ledgerPath}` });
    findings.push(...(await tagFindings(root, evalCase)));
    const hash = hashes.get(path) ?? "";
    if (ledger.cases[path]?.hash !== hash) stale.push({ case: path, hash });
  }
  const folders = new Set(cases.map((c) => c.folder));
  for (const path of Object.keys(ledger.cases).sort()) {
    if (!folders.has(path))
      findings.push({
        path,
        message: `has an entry in ${ledgerPath}, but is no eval case`,
      });
  }
  return { readable: true, findings, stale };
}

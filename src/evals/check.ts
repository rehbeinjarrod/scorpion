import { readdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, normalize } from "node:path";
import * as z from "zod";
import { GitError } from "../git/run.ts";
import { readFrontMatter } from "../markdown/front-matter.ts";
import { type EvalLedger, evalLedger } from "../schemas/eval-ledger.ts";
import { CaseFileError, type EvalCase, readCases } from "./cases.ts";
import { type Finding, isMissing, readIfPresent, readJson } from "./files.ts";
import { caseHashes, type HashedCase, type SharedInputs } from "./hash.ts";
import {
  skillOfInput,
  skillsFolder,
  ToolClosureError,
  toolClosure,
} from "./inputs.ts";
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

export type StaleCase = { case: string; hash: string };

export type EvalState =
  | {
      readable: true;
      findings: Finding[];
      stale: StaleCase[];
      cases: HashedCase[];
      ledger: EvalLedger;
      inputs: SharedInputs;
      files: RepoFiles;
    }
  | { readable: false; findings: Finding[] };

type Loaded =
  | { ok: true; ledger: EvalLedger; cases: EvalCase[]; inputs: SharedInputs }
  | { ok: false; findings: Finding[] };

const cliPin = z.object({
  devDependencies: z.object({ [cliPackage]: z.string() }),
});

function pinnedCli(data: unknown): string | undefined {
  return cliPin.safeParse(data).data?.devDependencies[cliPackage];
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
  let pluginHooks: EvalPluginHooks = { hooks: {} };
  const hooks = await readEvalPluginHooks(root);
  if (hooks.ok) pluginHooks = hooks.hooks;
  else findings.push(hooks.finding);
  let closure: string[] = [];
  try {
    closure = await toolClosure(root);
  } catch (error) {
    if (!(error instanceof ToolClosureError)) throw error;
    findings.push({
      path: "scripts",
      message: `can't be bundled to find the files the CLIs import: ${error.message}`,
    });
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
  return {
    ok: true,
    ledger,
    cases,
    inputs: { pins, pluginHooks, toolClosure: closure },
  };
}

const storyName = /^\d+[a-z]*$/;

async function tagFindings(
  root: string,
  evalCase: EvalCase,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const path = evalCase.folder;
  const specTags = evalCase.tags.filter((tag) => tag.startsWith("spec:"));
  const storyTags = evalCase.tags.filter((tag) => tag.startsWith("story:"));
  for (const tag of evalCase.tags) {
    if (tag.startsWith("story:") && !storyName.test(tag.slice("story:".length)))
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

function declarationFindings(evalCase: EvalCase, files: RepoFiles): Finding[] {
  const findings: Finding[] = [];
  const path = evalCase.folder;
  for (const input of evalCase.inputs) {
    const skill = skillOfInput(input);
    if (
      isAbsolute(input) ||
      normalize(input) !== input ||
      input === ".." ||
      input.startsWith("../")
    )
      findings.push({
        path,
        message: `declares input ${input}, which isn't a path in the repo`,
      });
    else if (skill?.includes("/"))
      findings.push({
        path,
        message: `declares input ${input}, but a skill is declared whole, as ${skillsFolder}/<skill>`,
      });
    else if (!files.holds(input))
      findings.push({
        path,
        message: `declares input ${input}, which names no file git sees`,
      });
  }
  for (const core of evalCase.cores)
    if (core.includes("/") || !files.holds(`${skillsFolder}/${core}/SKILL.md`))
      findings.push({
        path,
        message: `declares core ${core}, which is no skill in ${skillsFolder}`,
      });
  return findings;
}

async function graderFindings(
  root: string,
  evalCase: EvalCase,
): Promise<Finding[]> {
  const folder = `${evalCase.folder}/graders`;
  let names: string[];
  try {
    names = await readdir(join(root, folder));
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
  const findings: Finding[] = [];
  for (const name of names.filter((n) => n.endsWith(".md")).sort()) {
    const path = `${folder}/${name}`;
    const frontMatter = readFrontMatter(
      await readFile(join(root, path), "utf8"),
    );
    if (!frontMatter.ok) findings.push({ path, message: frontMatter.message });
  }
  return findings;
}

export async function evalState(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<EvalState> {
  const loaded = await load(root);
  if (!loaded.ok) return { readable: false, findings: loaded.findings };
  const { ledger, cases, inputs } = loaded;
  let files: RepoFiles;
  try {
    files = await RepoFiles.list(root, env);
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return {
      readable: false,
      findings: [{ path: ".", message: error.message }],
    };
  }
  const hashes = await caseHashes(root, cases, inputs, files);
  const findings: Finding[] = [];
  const stale: StaleCase[] = [];
  for (const { evalCase, hash } of hashes) {
    const path = evalCase.folder;
    if (!Object.hasOwn(ledger.cases, path))
      findings.push({ path, message: `has no entry in ${ledgerPath}` });
    findings.push(...(await tagFindings(root, evalCase)));
    findings.push(...(await graderFindings(root, evalCase)));
    findings.push(...declarationFindings(evalCase, files));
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
  return {
    readable: true,
    findings,
    stale,
    cases: hashes,
    ledger,
    inputs,
    files,
  };
}

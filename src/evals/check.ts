import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, normalize } from "node:path";
import * as z from "zod";
import { GitError } from "../git/run.ts";
import {
  type FrontMatter,
  isMapping,
  readFrontMatter,
} from "../markdown/front-matter.ts";
import { type EvalLedger, evalLedger } from "../schemas/eval-ledger.ts";
import { CaseFileError, canaryTag, type EvalCase, readCases } from "./cases.ts";
import { type RepoSkill, readSkills } from "./cores.ts";
import {
  type Finding,
  isMissing,
  readIfPresent,
  readJson,
  reasonOf,
  subfolders,
} from "./files.ts";
import { caseHashes, type HashedCase, type SharedInputs } from "./hash.ts";
import {
  routingTag,
  rulesFilesNamed,
  skillOfInput,
  skillsFolder,
  toolClosure,
} from "./inputs.ts";
import {
  type EvalPluginHooks,
  pluginManifest,
  readEvalPluginHooks,
} from "./plugin.ts";
import { RepoFiles } from "./repo-files.ts";
import { givesVerdict, verdictOf, verdictRunsRule } from "./verdict.ts";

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
  const closure = await toolClosure(root);
  if (!closure.ok)
    findings.push({
      path: "scripts",
      message: `can't be bundled to find the files the CLIs import: ${closure.reason}`,
    });
  let cases: EvalCase[] = [];
  try {
    cases = await readCases(root);
  } catch (error) {
    if (!(error instanceof CaseFileError)) throw error;
    findings.push({ path: error.path, message: error.message });
  }
  if (
    ledger === undefined ||
    cliVersion === undefined ||
    !closure.ok ||
    findings.length > 0
  )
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
    inputs: { pins, pluginHooks, toolClosure: closure.files },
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
    else
      for (const file of files.under(input))
        if (rulesFilesNamed(basename(file)).length > 0)
          findings.push({
            path,
            message: `declares input ${input}, which lays the rules file ${file}: a case's run never depends on a rules file`,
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

type Grader = { path: string; frontMatter: FrontMatter };

async function readGraders(
  root: string,
  evalCase: EvalCase,
): Promise<Grader[]> {
  const folder = `${evalCase.folder}/graders`;
  let names: string[];
  try {
    names = await readdir(join(root, folder));
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
  const graders: Grader[] = [];
  for (const name of names.filter((n) => n.endsWith(".md")).sort()) {
    const path = `${folder}/${name}`;
    const text = await readFile(join(root, path), "utf8");
    graders.push({ path, frontMatter: readFrontMatter(text) });
  }
  return graders;
}

function graderFindings(graders: readonly Grader[]): Finding[] {
  return graders.flatMap(({ path, frontMatter }) =>
    frontMatter.ok ? [] : [{ path, message: frontMatter.message }],
  );
}

function skillCalls(core: string): string[] {
  return [core, `${pluginManifest.name}:${core}`].flatMap((skill) => [
    JSON.stringify({ skill }),
    `{"skill": ${JSON.stringify(skill)}}`,
  ]);
}

function routingFindings(
  evalCase: EvalCase,
  graders: readonly Grader[],
  callers: ReadonlyMap<string, string[]>,
): Finding[] {
  if (!evalCase.tags.includes(routingTag)) return [];
  const findings: Finding[] = [];
  const patterns: RegExp[] = [];
  for (const { path, frontMatter } of graders) {
    const data = frontMatter.ok ? frontMatter.data : null;
    if (
      !isMapping(data) ||
      data.type !== "tool_used" ||
      data.tool !== "Skill" ||
      typeof data.input_match !== "string"
    )
      continue;
    try {
      patterns.push(new RegExp(data.input_match));
    } catch (error) {
      findings.push({
        path,
        message: `has an input_match that can't be read as a regular expression, so the core it grades can't be checked: ${reasonOf(error)}`,
      });
    }
  }
  const graded = [...callers.keys()].filter((core) =>
    skillCalls(core).some((call) => patterns.some((p) => p.test(call))),
  );
  return findings.concat(
    graded
      .filter((core) => !evalCase.cores.includes(core))
      .map((core) => ({
        path: evalCase.folder,
        message: `is a routing case grading a call to the core ${core}, but doesn't declare it in cores:`,
      })),
  );
}

function coreFindings(
  skills: readonly RepoSkill[],
  callers: ReadonlyMap<string, string[]>,
): Finding[] {
  return skills.flatMap(({ name, frontMatter }) => {
    const calledBy = callers.get(name);
    return calledBy !== undefined &&
      isMapping(frontMatter) &&
      frontMatter["disable-model-invocation"] === true
      ? [
          {
            path: `${skillsFolder}/${name}/SKILL.md`,
            message: `is a core skill, called by ${calledBy.join(", ")}, but sets disable-model-invocation: true, which blocks that call`,
          },
        ]
      : [];
  });
}

async function rulesFileFindings(root: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  for (const skill of await subfolders(join(root, skillsFolder))) {
    const folder = join(root, skillsFolder, skill);
    const entries = await readdir(folder, {
      recursive: true,
      withFileTypes: true,
    });
    const files = entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        join(entry.parentPath, entry.name).slice(folder.length + 1),
      )
      .sort();
    for (const file of files) {
      const path = `${skillsFolder}/${skill}/${file}`;
      const named = rulesFilesNamed(basename(file));
      const names = rulesFilesNamed(await readFile(join(folder, file), "utf8"));
      const why =
        named.length > 0
          ? `is named ${named.join(" and ")}, a rules file`
          : names.length > 0
            ? `names ${names.join(" and ")}, ${names.length > 1 ? "rules files" : "a rules file"}`
            : undefined;
      if (why !== undefined)
        findings.push({
          path,
          message: `is in the repo skill ${skill}, but ${why}: a skill states its rules in its own files, never in a rules file`,
        });
    }
  }
  return findings;
}

function runsFindings(
  ledger: EvalLedger,
  cases: readonly EvalCase[],
): Finding[] {
  return cases.flatMap(({ folder, tags }) => {
    const runs = ledger.cases[folder]?.runs;
    return runs === undefined || tags.includes(canaryTag) || givesVerdict(runs)
      ? []
      : [
          {
            path: folder,
            message: `has ${runs} runs in ${ledgerPath}, but ${verdictRunsRule}`,
          },
        ];
  });
}

function verdictFindings(ledger: EvalLedger): Finding[] {
  return Object.entries(ledger.cases).flatMap(([path, result]) => {
    if (result === null) return [];
    const { passes, runs, verdict } = result;
    if (passes > runs)
      return [
        {
          path,
          message: `has ${passes} passing runs in ${ledgerPath}, more than its ${runs} runs`,
        },
      ];
    const expected = verdictOf(passes, runs);
    return verdict === expected
      ? []
      : [
          {
            path,
            message: `has a verdict of ${verdict} in ${ledgerPath}, but ${passes} passing runs of ${runs} is ${expected}`,
          },
        ];
  });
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
  const { skills, callers } = await readSkills(root);
  const findings: Finding[] = [];
  const stale: StaleCase[] = [];
  for (const { evalCase, hash } of hashes) {
    const path = evalCase.folder;
    if (!Object.hasOwn(ledger.cases, path))
      findings.push({ path, message: `has no entry in ${ledgerPath}` });
    findings.push(...(await tagFindings(root, evalCase)));
    const graders = await readGraders(root, evalCase);
    findings.push(...graderFindings(graders));
    findings.push(...routingFindings(evalCase, graders, callers));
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
  findings.push(...runsFindings(ledger, cases));
  findings.push(...verdictFindings(ledger));
  findings.push(...coreFindings(skills, callers));
  findings.push(...(await rulesFileFindings(root)));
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

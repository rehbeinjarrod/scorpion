import { readdir, readFile, writeFile } from "node:fs/promises";
import { basename, isAbsolute, join, normalize } from "node:path";
import * as z from "zod";
import { GitError } from "../git/run.ts";
import {
  type FrontMatter,
  isMapping,
  readFrontMatter,
} from "../markdown/front-matter.ts";
import {
  type EvalLedger,
  evalLedger,
  type Verdict,
} from "../schemas/eval-ledger.ts";
import {
  agreementPassMark,
  agreementVerdict,
  isPassK,
  landedSpecsOf,
  passKRuns,
  passKTag,
} from "./agreement.ts";
import { CaseFileError, canaryTag, type EvalCase, readCases } from "./cases.ts";
import { type RepoSkill, readSkills } from "./cores.ts";
import {
  type Finding,
  isMissing,
  readIfPresent,
  readJson,
  reasonOf,
} from "./files.ts";
import { frontMatterMisreadByCli } from "./front-matter.ts";
import { caseHashes, type HashedCase, type SharedInputs } from "./hash.ts";
import {
  isRulesFile,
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
import { laidPaths } from "./workspace.ts";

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
        if (isRulesFile(file))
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
    const misread = frontMatterMisreadByCli(text);
    graders.push({
      path,
      frontMatter:
        misread === undefined
          ? readFrontMatter(text)
          : { ok: false, message: misread },
    });
  }
  return graders;
}

function graderFindings(graders: readonly Grader[]): Finding[] {
  return graders.flatMap(({ path, frontMatter }) =>
    frontMatter.ok ? [] : [{ path, message: frontMatter.message }],
  );
}

const literalPathPattern = /^\^?(?:[^.+*?^${}()|[\]\\]|\\[^A-Za-z0-9])*\$?$/;

function laidFileFindings(
  graders: readonly Grader[],
  laid: readonly string[],
): Finding[] {
  return graders.flatMap(({ path, frontMatter }) => {
    const data = frontMatter.ok ? frontMatter.data : null;
    if (
      !isMapping(data) ||
      data.type !== "regex" ||
      data.target !== "files" ||
      typeof data.pattern !== "string" ||
      !literalPathPattern.test(data.pattern)
    )
      return [];
    const pattern = new RegExp(data.pattern);
    const named = laid.find((file) => pattern.test(file));
    return named === undefined
      ? []
      : [
          {
            path,
            message: `is a regex grader on target: files whose fixed pattern matches ${named}, a path the scaffold lays, but target: files lists only the paths a run creates, so it never lists ${named}: grade the file's contents with target: {source: file, path: ${named}}`,
          },
        ];
  });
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
  const grades = (core: string) =>
    skillCalls(core).some((call) => patterns.some((p) => p.test(call)));
  return findings.concat(
    [...callers.keys()]
      .filter(grades)
      .filter((core) => !evalCase.cores.includes(core))
      .map((core) => ({
        path: evalCase.folder,
        message: `is a routing case grading a call to the core ${core}, but doesn't declare it in cores:`,
      })),
    evalCase.cores
      .filter((core) => !grades(core))
      .map((core) => ({
        path: evalCase.folder,
        message: `is a routing case declaring the core ${core}, but no tool_used grader on Skill grades a call to it`,
      })),
  );
}

function coreFindings(
  skills: readonly RepoSkill[],
  callers: ReadonlyMap<string, string[]>,
): Finding[] {
  return skills.flatMap(({ name, frontMatter }) => {
    const calledBy = callers.get(name);
    if (calledBy === undefined) return [];
    const path = `${skillsFolder}/${name}/SKILL.md`;
    const asCore = `is a core skill, called by ${calledBy.join(", ")}, but`;
    const fields = isMapping(frontMatter) ? frontMatter : {};
    const findings: Finding[] = [];
    if (fields["disable-model-invocation"] === true)
      findings.push({
        path,
        message: `${asCore} sets disable-model-invocation: true, which blocks that call`,
      });
    if (fields["user-invocable"] !== false)
      findings.push({
        path,
        message: `${asCore} doesn't set user-invocable: false, so it shows in the operator's menu`,
      });
    return findings;
  });
}

async function rulesFileFindings(
  root: string,
  files: RepoFiles,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  for (const path of files.under(skillsFolder)) {
    const skill = path.slice(skillsFolder.length + 1).split("/")[0];
    let why: string | undefined;
    if (isRulesFile(path)) why = `is named ${basename(path)}, a rules file`;
    else {
      const text = await readIfPresent(join(root, path));
      const names = text === undefined ? [] : rulesFilesNamed(text);
      if (names.length === 1) why = `names ${names[0]}, a rules file`;
      if (names.length > 1) why = `names ${names.join(" and ")}, rules files`;
    }
    if (why !== undefined)
      findings.push({
        path,
        message: `is in the repo skill ${skill}, but ${why}: a skill states its rules in its own files, never in a rules file`,
      });
  }
  return findings;
}

function passKFolders(cases: readonly EvalCase[]): Set<string> {
  return new Set(cases.filter((c) => isPassK(c.tags)).map((c) => c.folder));
}

function runsFindings(
  ledger: EvalLedger,
  cases: readonly EvalCase[],
): Finding[] {
  return cases.flatMap(({ folder, tags }) => {
    const runs = ledger.cases[folder]?.runs;
    if (runs === undefined || tags.includes(canaryTag)) return [];
    if (isPassK(tags))
      return runs === passKRuns
        ? []
        : [
            {
              path: folder,
              message: `has ${runs} runs in ${ledgerPath}, but a ${passKTag} case makes ${passKRuns}`,
            },
          ];
    return givesVerdict(runs)
      ? []
      : [
          {
            path: folder,
            message: `has ${runs} runs in ${ledgerPath}, but ${verdictRunsRule}`,
          },
        ];
  });
}

function landedSpecFindings(cases: readonly EvalCase[]): Finding[] {
  return cases.flatMap(({ folder, tags, inputs }) => {
    const specs = landedSpecsOf(inputs);
    return !isPassK(tags) || specs.length === 1
      ? []
      : [
          {
            path: folder,
            message: `is a ${passKTag} case declaring ${specs.length} landed specs in inputs:, but a ${passKTag} case classes exactly one, docs/specs/<slug>.md`,
          },
        ];
  });
}

function passKVerdictFindings(
  path: string,
  verdict: Verdict,
  agreement: number | undefined,
): Finding[] {
  if (agreement === undefined)
    return [
      {
        path,
        message: `is a ${passKTag} case, but its entry in ${ledgerPath} has no agreement`,
      },
    ];
  const expected = agreementVerdict(agreement);
  return verdict === expected
    ? []
    : [
        {
          path,
          message: `has a verdict of ${verdict} in ${ledgerPath}, but a story agreement of ${agreement} is ${expected}, since a ${passKTag} case passes at ${agreementPassMark} or more`,
        },
      ];
}

function verdictFindings(
  ledger: EvalLedger,
  passK: ReadonlySet<string>,
): Finding[] {
  return Object.entries(ledger.cases).flatMap(([path, result]) => {
    if (result === null) return [];
    const { passes, runs, verdict, agreement } = result;
    if (passes > runs)
      return [
        {
          path,
          message: `has ${passes} passing runs in ${ledgerPath}, more than its ${runs} runs`,
        },
      ];
    if (passK.has(path)) return passKVerdictFindings(path, verdict, agreement);
    if (agreement !== undefined)
      return [
        {
          path,
          message: `has an agreement in ${ledgerPath}, but only a ${passKTag} case has one`,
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
    findings.push(
      ...laidFileFindings(
        graders,
        laidPaths(files, evalCase, inputs.toolClosure),
      ),
    );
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
  findings.push(...landedSpecFindings(cases));
  findings.push(...runsFindings(ledger, cases));
  findings.push(...verdictFindings(ledger, passKFolders(cases)));
  findings.push(...coreFindings(skills, callers));
  findings.push(...(await rulesFileFindings(root, files)));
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

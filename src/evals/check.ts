import { readdir, readFile } from "node:fs/promises";
import { basename, isAbsolute, join, normalize } from "node:path";
import type * as z from "zod";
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
import { specTagPrefix, storyTagPrefix } from "./coverage-tags.ts";
import { buildCases, type HashedCase } from "./environment.ts";
import { type Finding, isMissing, readIfPresent, reasonOf } from "./files.ts";
import { frontMatterMisreadByCli } from "./front-matter.ts";
import {
  isRulesFile,
  routingTag,
  rulesFilesNamed,
  skillOfInput,
  skillsFolder,
} from "./inputs.ts";
import { pluginManifest } from "./plugin.ts";
import type { RepoFiles } from "./repo-files.ts";
import {
  ledgerPath,
  type PinnedModels,
  readSources,
  type Sources,
} from "./sources.ts";
import { givesVerdict, verdictOf, verdictRunsRule } from "./verdict.ts";

export type StaleCase = { case: string; hash: string };

export type EvalState =
  | {
      readable: true;
      findings: Finding[];
      stale: StaleCase[];
      cases: HashedCase[];
      ledger: EvalLedger;
      sources: Sources;
    }
  | { readable: false; findings: Finding[] };

export type ReadableState = Extract<EvalState, { readable: true }>;

type Loaded<Ledger> =
  | { ok: true; ledger: Ledger; cases: EvalCase[]; sources: Sources }
  | { ok: false; findings: Finding[] };

export async function loadCasesAndSources<Ledger extends PinnedModels>(
  root: string,
  env: NodeJS.ProcessEnv,
  ledgerSchema: z.ZodType<Ledger>,
): Promise<Loaded<Ledger>> {
  const read = await readSources(root, env, ledgerSchema);
  const findings = read.ok ? [] : read.findings;
  let cases: EvalCase[] = [];
  try {
    cases = await readCases(root);
  } catch (error) {
    if (!(error instanceof CaseFileError)) throw error;
    findings.push({ path: error.path, message: error.message });
  }
  if (!read.ok || findings.length > 0) return { ok: false, findings };
  return { ok: true, ledger: read.ledger, cases, sources: read.sources };
}

const storyName = /^\d+[a-z]*$/;

async function tagFindings(
  root: string,
  evalCase: EvalCase,
): Promise<Finding[]> {
  const findings: Finding[] = [];
  const path = evalCase.folder;
  const specTags = evalCase.tags.filter((tag) => tag.startsWith(specTagPrefix));
  const storyTags = evalCase.tags.filter((tag) =>
    tag.startsWith(storyTagPrefix),
  );
  for (const tag of evalCase.tags) {
    if (
      tag.startsWith(storyTagPrefix) &&
      !storyName.test(tag.slice(storyTagPrefix.length))
    )
      findings.push({
        path,
        message: `bad tag ${tag}: a story tag is story:<n><part>`,
      });
    if (tag.startsWith(specTagPrefix)) {
      const slug = tag.slice(specTagPrefix.length);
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
  if (storyTags.length > 0 && specTags.length === 0)
    findings.push({ path, message: "has story tags but no spec: tag" });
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
  const loaded = await loadCasesAndSources(root, env, evalLedger);
  if (!loaded.ok) return { readable: false, findings: loaded.findings };
  const { ledger, cases, sources } = loaded;
  const { files } = sources;
  const built = await buildCases(cases, sources);
  const { skills, callers } = await readSkills(root);
  const findings: Finding[] = [];
  const stale: StaleCase[] = [];
  for (const { evalCase, environment, hash } of built) {
    const path = evalCase.folder;
    if (!Object.hasOwn(ledger.cases, path))
      findings.push({ path, message: `has no entry in ${ledgerPath}` });
    findings.push(...(await tagFindings(root, evalCase)));
    const graders = await readGraders(root, evalCase);
    findings.push(...graderFindings(graders));
    findings.push(
      ...laidFileFindings(graders, [...environment.workspace.keys()]),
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
    cases: built,
    ledger,
    sources,
  };
}

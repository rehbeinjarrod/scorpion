import { basename, dirname, join } from "node:path";
import { parse } from "yaml";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { readIfPresent, reasonOf, subfolders } from "./files.ts";
import { frontMatterMisreadByCli } from "./front-matter.ts";

export const canaryTag = "canary";

export const casesFolder = "evals/cases";

export type EvalCase = {
  folder: string;
  skill: string;
  file: CaseFileName;
  tags: string[];
  prompt: string;
  allowedTools: string[];
  inputs: string[];
  cores: string[];
};

export const caseFileNames = ["case.yaml", "prompt.md"] as const;

export type CaseFileName = (typeof caseFileNames)[number];

export class CaseFileError extends Error {
  readonly path: string;
  constructor(path: string, reason: string) {
    super(reason);
    this.path = path;
  }
}

function strings(list: unknown): string[] {
  return Array.isArray(list)
    ? list.filter((item): item is string => typeof item === "string")
    : [];
}

function tagsOf(data: unknown): string[] {
  return isMapping(data) ? strings(data.tags) : [];
}

const declarations = {
  inputs: "a list of repo paths",
  cores: "a list of skill names",
} as const;

function declared(
  data: unknown,
  key: keyof typeof declarations,
  path: string,
): string[] {
  if (!isMapping(data) || data[key] === undefined) return [];
  const list = data[key];
  if (!Array.isArray(list) || strings(list).length !== list.length)
    throw new CaseFileError(path, `${key}: isn't ${declarations[key]}`);
  return list;
}

export async function caseFile(
  root: string,
  folder: string,
): Promise<CaseFileName | undefined> {
  for (const file of caseFileNames)
    if ((await readIfPresent(join(root, folder, file))) !== undefined)
      return file;
  return undefined;
}

type CaseData = Omit<EvalCase, "folder" | "skill">;

async function caseData(
  root: string,
  folder: string,
): Promise<CaseData | undefined> {
  const casePath = `${folder}/case.yaml`;
  const promptPath = `${folder}/prompt.md`;
  const caseFile = await readIfPresent(join(root, casePath));
  const promptFile = await readIfPresent(join(root, promptPath));
  if (caseFile === undefined && promptFile === undefined) return undefined;
  const tags: string[] = [];
  const prompts: string[] = [];
  const allowedTools: string[] = [];
  let inputs: string[] = [];
  let cores: string[] = [];
  if (caseFile !== undefined) {
    let data: unknown;
    try {
      data = parse(caseFile);
    } catch (error) {
      throw new CaseFileError(casePath, `isn't YAML: ${reasonOf(error)}`);
    }
    tags.push(...tagsOf(data));
    inputs = declared(data, "inputs", casePath);
    cores = declared(data, "cores", casePath);
    if (isMapping(data) && isMapping(data.execution)) {
      allowedTools.push(...strings(data.execution.allowed_tools));
      if (typeof data.execution.prompt === "string")
        prompts.push(data.execution.prompt);
    }
  }
  if (promptFile !== undefined) {
    const misread = frontMatterMisreadByCli(promptFile);
    if (misread !== undefined) throw new CaseFileError(promptPath, misread);
    const frontMatter = readFrontMatter(promptFile);
    if (frontMatter.ok) {
      for (const key of Object.keys(declarations))
        if (isMapping(frontMatter.data) && key in frontMatter.data)
          throw new CaseFileError(
            promptPath,
            `declares ${key}: in its front matter, but a case declares them in its case.yaml`,
          );
      tags.push(...tagsOf(frontMatter.data));
      if (isMapping(frontMatter.data))
        allowedTools.push(...strings(frontMatter.data.allowed_tools));
    } else if (promptFile.startsWith("---"))
      throw new CaseFileError(promptPath, frontMatter.message);
    prompts.push(frontMatter.ok ? frontMatter.body : promptFile);
  }
  const file = caseFile === undefined ? "prompt.md" : "case.yaml";
  const prompt = prompts.join("\n");
  return { file, tags, prompt, allowedTools, inputs, cores };
}

export async function readCase(
  root: string,
  folder: string,
): Promise<EvalCase | undefined> {
  const data = await caseData(root, folder);
  const skill = basename(dirname(folder));
  return data === undefined ? undefined : { folder, skill, ...data };
}

export async function readCases(root: string): Promise<EvalCase[]> {
  const cases: EvalCase[] = [];
  for (const skill of await subfolders(join(root, casesFolder))) {
    for (const name of await subfolders(join(root, casesFolder, skill))) {
      const evalCase = await readCase(root, `${casesFolder}/${skill}/${name}`);
      if (evalCase !== undefined) cases.push(evalCase);
    }
  }
  return cases;
}

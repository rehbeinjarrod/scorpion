import { join } from "node:path";
import { parse } from "yaml";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { readIfPresent, reasonOf, subfolders } from "./files.ts";

export const casesFolder = "evals/cases";

export type EvalCase = {
  folder: string;
  skill: string;
  file: CaseFileName;
  tags: string[];
  allowedTools: string[];
};

type CaseFileName = "case.yaml" | "prompt.md";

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

export async function caseFile(
  root: string,
  folder: string,
): Promise<CaseFileName | undefined> {
  for (const file of ["case.yaml", "prompt.md"] as const)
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
  let allowedTools: string[] = [];
  if (caseFile !== undefined) {
    let data: unknown;
    try {
      data = parse(caseFile);
    } catch (error) {
      throw new CaseFileError(casePath, `isn't YAML: ${reasonOf(error)}`);
    }
    tags.push(...tagsOf(data));
    if (isMapping(data) && isMapping(data.execution))
      allowedTools = strings(data.execution.allowed_tools);
  }
  if (promptFile !== undefined) {
    const frontMatter = readFrontMatter(promptFile);
    if (frontMatter.ok) {
      tags.push(...tagsOf(frontMatter.data));
      if (caseFile === undefined && isMapping(frontMatter.data))
        allowedTools = strings(frontMatter.data.allowed_tools);
    } else if (promptFile.startsWith("---"))
      throw new CaseFileError(promptPath, frontMatter.message);
  }
  const file = caseFile === undefined ? "prompt.md" : "case.yaml";
  return { file, tags, allowedTools };
}

export async function readCases(root: string): Promise<EvalCase[]> {
  const cases: EvalCase[] = [];
  for (const skill of await subfolders(join(root, casesFolder))) {
    for (const name of await subfolders(join(root, casesFolder, skill))) {
      const folder = `${casesFolder}/${skill}/${name}`;
      const data = await caseData(root, folder);
      if (data !== undefined) cases.push({ folder, skill, ...data });
    }
  }
  return cases;
}

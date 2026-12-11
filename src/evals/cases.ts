import { join } from "node:path";
import { parse } from "yaml";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { readIfPresent, reasonOf, subfolders } from "./files.ts";

export const casesFolder = "evals/cases";

export type EvalCase = {
  folder: string;
  skill: string;
  tags: string[];
};

export class CaseFileError extends Error {
  readonly path: string;
  constructor(path: string, reason: string) {
    super(reason);
    this.path = path;
  }
}

function tagsOf(data: unknown): string[] {
  if (!isMapping(data) || !Array.isArray(data.tags)) return [];
  return data.tags.filter((tag): tag is string => typeof tag === "string");
}

export async function caseFile(
  root: string,
  folder: string,
): Promise<string | undefined> {
  for (const file of ["case.yaml", "prompt.md"])
    if ((await readIfPresent(join(root, folder, file))) !== undefined)
      return file;
  return undefined;
}

async function caseTags(
  root: string,
  folder: string,
): Promise<string[] | undefined> {
  const casePath = `${folder}/case.yaml`;
  const promptPath = `${folder}/prompt.md`;
  const caseFile = await readIfPresent(join(root, casePath));
  const promptFile = await readIfPresent(join(root, promptPath));
  if (caseFile === undefined && promptFile === undefined) return undefined;
  const tags: string[] = [];
  if (caseFile !== undefined) {
    try {
      tags.push(...tagsOf(parse(caseFile)));
    } catch (error) {
      throw new CaseFileError(casePath, `isn't YAML: ${reasonOf(error)}`);
    }
  }
  if (promptFile !== undefined) {
    const frontMatter = readFrontMatter(promptFile);
    if (frontMatter.ok) tags.push(...tagsOf(frontMatter.data));
    else if (promptFile.startsWith("---"))
      throw new CaseFileError(promptPath, frontMatter.message);
  }
  return tags;
}

export async function readCases(root: string): Promise<EvalCase[]> {
  const cases: EvalCase[] = [];
  for (const skill of await subfolders(join(root, casesFolder))) {
    for (const name of await subfolders(join(root, casesFolder, skill))) {
      const folder = `${casesFolder}/${skill}/${name}`;
      const tags = await caseTags(root, folder);
      if (tags !== undefined) cases.push({ folder, skill, tags });
    }
  }
  return cases;
}

import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "yaml";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";

export const casesFolder = "evals/cases";

export type EvalCase = {
  /** `evals/cases/<skill>/<case>`, from the repo root. */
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

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

export async function subfolders(path: string): Promise<string[]> {
  try {
    return (await readdir(path, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

export async function readIfPresent(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

function tagsOf(data: unknown): string[] {
  if (!isMapping(data) || !Array.isArray(data.tags)) return [];
  return data.tags.filter((tag): tag is string => typeof tag === "string");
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
      throw new CaseFileError(
        casePath,
        `isn't YAML: ${error instanceof Error ? error.message : String(error)}`,
      );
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

/**
 * Every folder `evals/cases/<skill>/<case>` holding a `case.yaml` or
 * `prompt.md`, sorted, with the tags of both.
 */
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

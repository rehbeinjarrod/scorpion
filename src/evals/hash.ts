import { join } from "node:path";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import type { EvalCase } from "./cases.ts";
import { readStubCore } from "./cores.ts";
import { readIfPresent, subfolders } from "./files.ts";
import { caseInputs, skillsFolder, workspaceFiles } from "./inputs.ts";
import { type EvalPluginHooks, pluginManifest } from "./plugin.ts";
import { type RepoFiles, sha256 } from "./repo-files.ts";

export type Pins = { model: string; judgeModel: string; cliVersion: string };

async function frontMatter(root: string, skill: string): Promise<unknown> {
  const text = await readIfPresent(join(root, skillsFolder, skill, "SKILL.md"));
  const read = text === undefined ? undefined : readFrontMatter(text);
  return read?.ok ? read.data : null;
}

async function skillDescriptions(root: string): Promise<unknown[]> {
  return Promise.all(
    (await subfolders(join(root, skillsFolder))).map(async (skill) => {
      const data = await frontMatter(root, skill);
      return [skill, isMapping(data) && data.description];
    }),
  );
}

export type SharedInputs = {
  pins: Pins;
  pluginHooks: EvalPluginHooks;
  toolClosure: string[];
};

export type HashedCase = { evalCase: EvalCase; hash: string };

export type CaseHashes = (
  root: string,
  cases: readonly EvalCase[],
  shared: SharedInputs,
  files: RepoFiles,
) => Promise<HashedCase[]>;

export const caseHashes: CaseHashes = async (
  root,
  cases,
  { pins, pluginHooks, toolClosure },
  files,
) => {
  const descriptions = await skillDescriptions(root);
  return Promise.all(
    cases.map(async (evalCase) => {
      const set = caseInputs(evalCase);
      const inputs = [
        pins,
        pluginManifest,
        await files.digest(evalCase.folder),
        await Promise.all(
          workspaceFiles(set, toolClosure).map(async ({ path, to }) => [
            to,
            await files.digest(path),
          ]),
        ),
        await Promise.all(
          set.skills.map((skill) => files.digest(`${skillsFolder}/${skill}`)),
        ),
        await Promise.all(
          set.stubCores.map((core) => readStubCore(root, core)),
        ),
        set.hooks && pluginHooks,
        set.everySkill && descriptions,
      ];
      return { evalCase, hash: sha256(JSON.stringify(inputs)) };
    }),
  );
};

export const previousCaseHashes: CaseHashes = caseHashes;

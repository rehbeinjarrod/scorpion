import { join } from "node:path";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import type { EvalCase } from "./cases.ts";
import { readIfPresent, subfolders } from "./files.ts";
import { type EvalPluginHooks, skillsFolder } from "./plugin.ts";
import { RepoFiles, sha256 } from "./repo-files.ts";
import { workspaceFiles } from "./workspace.ts";

export type Pins = { model: string; judgeModel: string; cliVersion: string };

export const triggerTag = "trigger";

async function skillDescriptions(root: string): Promise<unknown[]> {
  return Promise.all(
    (await subfolders(join(root, skillsFolder))).map(async (skill) => {
      const text = await readIfPresent(
        join(root, skillsFolder, skill, "SKILL.md"),
      );
      const read = text === undefined ? undefined : readFrontMatter(text);
      return [skill, read?.ok && isMapping(read.data) && read.data.description];
    }),
  );
}

export type SharedInputs = { pins: Pins; pluginHooks: EvalPluginHooks };

export async function caseHashes(
  root: string,
  cases: readonly EvalCase[],
  { pins, pluginHooks }: SharedInputs,
  env: NodeJS.ProcessEnv,
): Promise<{ evalCase: EvalCase; hash: string }[]> {
  const files = await RepoFiles.list(root, env);
  const workspace = await Promise.all(
    workspaceFiles.map(({ path, productionPackagesFrom }) =>
      files.digest(productionPackagesFrom ?? path),
    ),
  );
  const descriptions = await skillDescriptions(root);
  return Promise.all(
    cases.map(async (evalCase) => {
      const inputs = [
        pins,
        workspace,
        pluginHooks,
        await files.digest(evalCase.folder),
        await files.digest(`${skillsFolder}/${evalCase.skill}`),
        evalCase.tags.includes(triggerTag) && descriptions,
      ];
      return { evalCase, hash: sha256(JSON.stringify(inputs)) };
    }),
  );
}

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { listGitPaths } from "../git/run.ts";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import type { EvalCase } from "./cases.ts";
import { isMissing, readIfPresent, subfolders } from "./files.ts";
import type { EvalPluginHooks } from "./plugin.ts";
import { workspaceFiles } from "./workspace.ts";

export type Pins = { model: string; judgeModel: string; cliVersion: string };

export const triggerTag = "trigger";

const skillsFolder = ".claude/skills";

function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

class RepoFiles {
  readonly #root: string;
  readonly #paths: string[];
  constructor(root: string, paths: string[]) {
    this.#root = root;
    this.#paths = [...new Set(paths)].sort();
  }

  static async list(root: string, env: NodeJS.ProcessEnv): Promise<RepoFiles> {
    const paths = await listGitPaths(
      root,
      env,
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
    );
    return new RepoFiles(root, paths);
  }

  async digest(path: string): Promise<string[]> {
    const lines: string[] = [];
    for (const file of this.#paths) {
      if (file !== path && !file.startsWith(`${path}/`)) continue;
      let content: Buffer;
      try {
        content = await readFile(join(this.#root, file));
      } catch (error) {
        // git still lists a tracked file deleted from the checkout.
        if (isMissing(error)) continue;
        throw error;
      }
      lines.push(`${file} ${sha256(content)}`);
    }
    return lines;
  }
}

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
    workspaceFiles.map(({ path, hashedAs }) => files.digest(hashedAs ?? path)),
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

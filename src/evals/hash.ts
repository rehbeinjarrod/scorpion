import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { listGitPaths } from "../git/run.ts";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import type { EvalCase } from "./cases.ts";
import { isMissing, readIfPresent, subfolders } from "./files.ts";
import { type EvalPluginHooks, evalPluginManifest } from "./plugin.ts";
import { workspaceFiles } from "./workspace.ts";

export type Pins = { model: string; judgeModel: string; cliVersion: string };

export const triggerTag = "trigger";

const skillsFolder = ".claude/skills";

function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

/** Hashes the files git sees: tracked ones, and untracked ones not ignored. */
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

  /** One line per file at or under `path`, with its content's hash. */
  async digest(path: string): Promise<string> {
    const lines = [`${path}:`];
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
    return lines.join("\n");
  }
}

async function skillDescriptions(root: string): Promise<string> {
  const lines: string[] = [];
  for (const skill of await subfolders(join(root, skillsFolder))) {
    const text = await readIfPresent(
      join(root, skillsFolder, skill, "SKILL.md"),
    );
    const read = text === undefined ? undefined : readFrontMatter(text);
    const description =
      read?.ok && isMapping(read.data) ? read.data.description : undefined;
    lines.push(`${skill} ${JSON.stringify(description ?? null)}`);
  }
  return lines.join("\n");
}

export type SharedInputs = { pins: Pins; pluginHooks: EvalPluginHooks };

async function sharedDigest(
  files: RepoFiles,
  { pins, pluginHooks }: SharedInputs,
): Promise<string> {
  const parts = [JSON.stringify(pins)];
  for (const { path, hashedAs } of workspaceFiles)
    parts.push(`${path} ${sha256(await files.digest(hashedAs ?? path))}`);
  parts.push(JSON.stringify(evalPluginManifest), JSON.stringify(pluginHooks));
  return parts.join("\n");
}

/** Each case's hash of every input that could change its result. */
export async function caseHashes(
  root: string,
  cases: readonly EvalCase[],
  inputs: SharedInputs,
  env: NodeJS.ProcessEnv,
): Promise<Map<string, string>> {
  const files = await RepoFiles.list(root, env);
  const shared = await sharedDigest(files, inputs);
  const descriptions = cases.some((c) => c.tags.includes(triggerTag))
    ? await skillDescriptions(root)
    : "";
  const hashes = new Map<string, string>();
  for (const evalCase of cases) {
    const parts = [
      shared,
      await files.digest(evalCase.folder),
      await files.digest(`${skillsFolder}/${evalCase.skill}`),
    ];
    if (evalCase.tags.includes(triggerTag)) parts.push(descriptions);
    hashes.set(evalCase.folder, sha256(parts.join("\n\n")));
  }
  return hashes;
}

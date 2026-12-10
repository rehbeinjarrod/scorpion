import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { type EvalCase, readIfPresent, subfolders } from "./cases.ts";
import { type EvalPluginHooks, evalPluginManifest } from "./plugin.ts";
import { workspaceFiles } from "./workspace.ts";

export type Pins = { model: string; judgeModel: string; cliVersion: string };

export const triggerTag = "trigger";

const skillsFolder = ".claude/skills";

function sha256(data: string | Buffer): string {
  return createHash("sha256").update(data).digest("hex");
}

async function filesUnder(root: string, path: string): Promise<string[]> {
  try {
    const entries = await readdir(join(root, path), {
      recursive: true,
      withFileTypes: true,
    });
    return entries
      .filter((entry) => entry.isFile())
      .map((entry) =>
        relative(root, join(entry.parentPath, entry.name)).split(sep).join("/"),
      )
      .sort();
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "";
    if (code === "ENOENT") return [];
    if (code === "ENOTDIR") return [path];
    throw error;
  }
}

/** One line per file under `path`, with its content's hash; none if absent. */
async function digestOf(root: string, path: string): Promise<string> {
  const lines = [`${path}:`];
  for (const file of await filesUnder(root, path))
    lines.push(`${file} ${sha256(await readFile(join(root, file)))}`);
  return lines.join("\n");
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
  root: string,
  { pins, pluginHooks }: SharedInputs,
): Promise<string> {
  const parts = [JSON.stringify(pins)];
  for (const { path, hashedAs } of workspaceFiles)
    parts.push(`${path} ${sha256(await digestOf(root, hashedAs ?? path))}`);
  parts.push(JSON.stringify(evalPluginManifest), JSON.stringify(pluginHooks));
  return parts.join("\n");
}

/** Each case's hash of every input that could change its result. */
export async function caseHashes(
  root: string,
  cases: readonly EvalCase[],
  inputs: SharedInputs,
): Promise<Map<string, string>> {
  const shared = await sharedDigest(root, inputs);
  const descriptions = cases.some((c) => c.tags.includes(triggerTag))
    ? await skillDescriptions(root)
    : "";
  const hashes = new Map<string, string>();
  for (const evalCase of cases) {
    const parts = [
      shared,
      await digestOf(root, evalCase.folder),
      await digestOf(root, `${skillsFolder}/${evalCase.skill}/SKILL.md`),
    ];
    if (evalCase.tags.includes(triggerTag)) parts.push(descriptions);
    hashes.set(evalCase.folder, sha256(parts.join("\n\n")));
  }
  return hashes;
}

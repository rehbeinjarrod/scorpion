import { chmod, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import * as z from "zod";
import { casesFolder } from "./cases.ts";
import { type Finding, readJson, reasonOf } from "./files.ts";
import type { RepoFiles } from "./repo-files.ts";

export const skillsFolder = ".claude/skills";

export const evalPluginFolder = "evals/plugin";

export const pluginCasesFolder = "evals";

const settingsPath = ".claude/settings.json";

const manifest = {
  name: "scorpion-evals",
  version: "0.0.0",
  description:
    "The repo's own skills and research-wiki hooks, generated for claude plugin eval.",
  author: { name: "scorpion" },
};

const hookEntry = z.looseObject({ command: z.string() });

const matcherGroup = z.looseObject({ hooks: z.array(hookEntry) });

const settingsHooks = z.looseObject({
  hooks: z.record(z.string(), z.array(matcherGroup)).default({}),
});

type MatcherGroup = z.infer<typeof matcherGroup>;

const wikiHook = /\bscripts\/wiki\.ts hook\b/;

export type EvalPluginHooks = { hooks: Record<string, MatcherGroup[]> };

export function evalPluginHooks(settings: unknown): EvalPluginHooks {
  const { hooks } = settingsHooks.parse(settings);
  const kept: Record<string, MatcherGroup[]> = {};
  for (const [event, groups] of Object.entries(hooks)) {
    const wikiGroups = groups
      .map((group) => ({
        ...group,
        hooks: group.hooks.filter((hook) => wikiHook.test(hook.command)),
      }))
      .filter((group) => group.hooks.length > 0);
    if (wikiGroups.length > 0) kept[event] = wikiGroups;
  }
  return { hooks: kept };
}

export async function readEvalPluginHooks(
  root: string,
): Promise<
  { ok: true; hooks: EvalPluginHooks } | { ok: false; finding: Finding }
> {
  const settings = await readJson(root, settingsPath, {});
  if (!settings.ok) return settings;
  try {
    return { ok: true, hooks: evalPluginHooks(settings.data) };
  } catch (error) {
    return {
      ok: false,
      finding: {
        path: settingsPath,
        message: `has unreadable hooks: ${reasonOf(error)}`,
      },
    };
  }
}

export async function writeEvalPlugin(
  root: string,
  hooks: EvalPluginHooks,
  files: RepoFiles,
): Promise<void> {
  const plugin = join(root, evalPluginFolder);
  await rm(plugin, { recursive: true, force: true });
  await mkdir(join(plugin, ".claude-plugin"), { recursive: true });
  await mkdir(join(plugin, "hooks"));
  await writeFile(
    join(plugin, ".claude-plugin", "plugin.json"),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  await writeFile(
    join(plugin, "hooks", "hooks.json"),
    `${JSON.stringify(hooks, null, 2)}\n`,
  );
  await files.copy(skillsFolder, join(plugin, "skills"));
  await files.copy(casesFolder, join(plugin, pluginCasesFolder));
}

export async function keepWritesToOwner(path: string): Promise<void> {
  const stats = await stat(path);
  await chmod(path, stats.mode & 0o7755);
  if (!stats.isDirectory()) return;
  for (const entry of await readdir(path))
    await keepWritesToOwner(join(path, entry));
}

import { chmod, mkdir, readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import * as z from "zod";
import { type Finding, readJson, reasonOf } from "./files.ts";
import { settingsPath } from "./inputs.ts";

export const evalPluginFolder = "evals/plugin";

export const pluginCasesFolder = "evals";

export const pluginResultsFolder = "results";

export async function clearKeepingResults(plugin: string): Promise<void> {
  const keep: [string, string][] = [
    [plugin, pluginCasesFolder],
    [join(plugin, pluginCasesFolder), pluginResultsFolder],
  ];
  await mkdir(join(plugin, pluginCasesFolder), { recursive: true });
  for (const [folder, kept] of keep)
    for (const entry of await readdir(folder))
      if (entry !== kept) await rm(join(folder, entry), { recursive: true });
}

export const pluginManifest = {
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

function evalPluginHooks(settings: unknown): EvalPluginHooks {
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

export async function keepWritesToOwner(path: string): Promise<void> {
  const stats = await stat(path);
  await chmod(path, stats.mode & 0o7755);
  if (!stats.isDirectory()) return;
  for (const entry of await readdir(path))
    await keepWritesToOwner(join(path, entry));
}

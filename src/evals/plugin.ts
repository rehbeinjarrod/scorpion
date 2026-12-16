import { chmod, mkdir, readdir, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import * as z from "zod";
import { casesFolder, type EvalCase } from "./cases.ts";
import { readStubCore } from "./cores.ts";
import { type Finding, readJson, reasonOf } from "./files.ts";
import { caseInputs, settingsPath, skillsFolder } from "./inputs.ts";
import type { RepoFiles } from "./repo-files.ts";

export const evalPluginFolder = "evals/plugin";

export const pluginCasesFolder = "evals";

export const pluginResultsFolder = "results";

async function clearKeepingResults(plugin: string): Promise<void> {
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
  evalCase: EvalCase,
): Promise<void> {
  const inputs = caseInputs(evalCase);
  const plugin = join(root, evalPluginFolder);
  await clearKeepingResults(plugin);
  await mkdir(join(plugin, ".claude-plugin"), { recursive: true });
  await mkdir(join(plugin, "hooks"));
  await writeFile(
    join(plugin, ".claude-plugin", "plugin.json"),
    `${JSON.stringify(pluginManifest, null, 2)}\n`,
  );
  await writeFile(
    join(plugin, "hooks", "hooks.json"),
    `${JSON.stringify(inputs.hooks ? hooks : { hooks: {} }, null, 2)}\n`,
  );
  if (inputs.everySkill) await files.copy(skillsFolder, join(plugin, "skills"));
  else
    for (const skill of inputs.skills)
      await files.copy(
        `${skillsFolder}/${skill}`,
        join(plugin, "skills", skill),
      );
  for (const core of inputs.stubCores) {
    const stub = await readStubCore(root, core);
    await rm(join(plugin, "skills", core), { recursive: true, force: true });
    await mkdir(join(plugin, "skills", core), { recursive: true });
    await writeFile(join(plugin, "skills", core, "SKILL.md"), stub);
  }
  await files.copy(
    evalCase.folder,
    join(plugin, pluginCasesFolder, evalCase.folder.slice(casesFolder.length)),
  );
}

export async function keepWritesToOwner(path: string): Promise<void> {
  const stats = await stat(path);
  await chmod(path, stats.mode & 0o7755);
  if (!stats.isDirectory()) return;
  for (const entry of await readdir(path))
    await keepWritesToOwner(join(path, entry));
}

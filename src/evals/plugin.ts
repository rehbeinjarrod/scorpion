import * as z from "zod";

export const evalPluginManifest = {
  name: "scorpion-evals",
  description:
    "The repo's own skills and the research wiki's hooks, generated for eval runs.",
};

const hookEntry = z.looseObject({ command: z.string() });

const matcherGroup = z.looseObject({ hooks: z.array(hookEntry) });

const settingsHooks = z.looseObject({
  hooks: z.record(z.string(), z.array(matcherGroup)).default({}),
});

type MatcherGroup = z.infer<typeof matcherGroup>;

const wikiHook = /\bscripts\/wiki\.ts hook\b/;

export type EvalPluginHooks = { hooks: Record<string, MatcherGroup[]> };

/**
 * The eval plugin's hooks: the wiki's entries in `.claude/settings.json`.
 * Throws when the settings have no readable hooks.
 */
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

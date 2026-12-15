import { access } from "node:fs/promises";
import { join } from "node:path";
import { build } from "esbuild";
import type { EvalCase } from "./cases.ts";
import { reasonOf } from "./files.ts";

export const skillsFolder = ".claude/skills";

export const settingsPath = ".claude/settings.json";

export const toolEntries = ["scripts/wiki.ts", "scripts/specs.ts"];

export const lockfilePath = "package-lock.json";

const packageFiles = ["package.json", lockfilePath];

export const triggerTag = "trigger";

export const routingTag = "routing";

const fixtureWiki = { from: "evals/fixtures/wiki", to: "docs/research" };

export class ToolClosureError extends Error {}

async function exists(path: string): Promise<boolean> {
  return access(path).then(
    () => true,
    () => false,
  );
}

export async function toolClosure(root: string): Promise<string[]> {
  const entryPoints: string[] = [];
  for (const entry of toolEntries)
    if (await exists(join(root, entry))) entryPoints.push(entry);
  if (entryPoints.length === 0) return [];
  try {
    const { metafile } = await build({
      absWorkingDir: root,
      entryPoints,
      outdir: "closure",
      write: false,
      bundle: true,
      packages: "external",
      platform: "node",
      format: "esm",
      metafile: true,
      logLevel: "silent",
    });
    return Object.keys(metafile.inputs).sort();
  } catch (error) {
    throw new ToolClosureError(reasonOf(error));
  }
}

export type Laid = { path: string; to: string };

export type CaseInputs = {
  workspace: Laid[];
  skills: string[];
  coreFrontMatter: string[];
  hooks: boolean;
  everySkill: boolean;
};

function laidAt(path: string): string {
  const { from, to } = fixtureWiki;
  return path === from || path.startsWith(`${from}/`)
    ? `${to}${path.slice(from.length)}`
    : path;
}

export function skillOfInput(input: string): string | undefined {
  return input.startsWith(`${skillsFolder}/`)
    ? input.slice(skillsFolder.length + 1)
    : undefined;
}

export function caseInputs(
  evalCase: EvalCase,
  closure: readonly string[],
): CaseInputs {
  const workspace = [...packageFiles, ...closure].map((path) => ({
    path,
    to: path,
  }));
  const skills = new Set([evalCase.skill]);
  let hooks = false;
  for (const input of evalCase.inputs) {
    const skill = skillOfInput(input);
    if (input === settingsPath) hooks = true;
    else if (skill !== undefined) skills.add(skill);
    else workspace.push({ path: input, to: laidAt(input) });
  }
  const routing = evalCase.tags.includes(routingTag);
  const coreFrontMatter = new Set<string>();
  for (const core of evalCase.cores)
    (routing ? coreFrontMatter : skills).add(core);
  return {
    workspace,
    skills: [...skills].sort(),
    coreFrontMatter: [...coreFrontMatter].sort(),
    hooks,
    everySkill: evalCase.tags.includes(triggerTag),
  };
}

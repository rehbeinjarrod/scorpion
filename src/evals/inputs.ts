import { existsSync } from "node:fs";
import { basename, join } from "node:path";
import { build } from "esbuild";
import type { EvalCase } from "./cases.ts";
import { reasonOf } from "./files.ts";
import type { Laid } from "./repo-files.ts";

export const skillsFolder = ".claude/skills";

export const settingsPath = ".claude/settings.json";

const toolEntries = ["scripts/wiki.ts", "scripts/specs.ts"];

export const lockfilePath = "package-lock.json";

const packageFiles = ["package.json", lockfilePath];

const rulesFileNames = ["AGENTS.md", "CLAUDE.md"];

const rulesFile = /\b(?:AGENTS|CLAUDE)\.md\b/g;

export function isRulesFile(path: string): boolean {
  return rulesFileNames.includes(basename(path));
}

export function rulesFilesNamed(text: string): string[] {
  return [...new Set(text.match(rulesFile))].sort();
}

export const triggerTag = "trigger";

export const routingTag = "routing";

const fixtureWiki = { from: "evals/fixtures/wiki", to: "docs/research" };

export const fakeGh = { from: "evals/fixtures/gh", to: "bin" };

export type ToolClosure =
  | { ok: true; files: string[] }
  | { ok: false; reason: string };

export async function toolClosure(root: string): Promise<ToolClosure> {
  try {
    const { metafile } = await build({
      absWorkingDir: root,
      entryPoints: toolEntries.filter((entry) => existsSync(join(root, entry))),
      outdir: "closure",
      write: false,
      bundle: true,
      packages: "external",
      format: "esm",
      metafile: true,
      logLevel: "silent",
    });
    return { ok: true, files: Object.keys(metafile.inputs).sort() };
  } catch (error) {
    return { ok: false, reason: reasonOf(error) };
  }
}

export type CaseInputs = {
  declared: Laid[];
  skills: string[];
  stubCores: string[];
  hooks: boolean;
  stubsOtherSkills: boolean;
};

function isUnder(path: string, folder: string): boolean {
  return path === folder || path.startsWith(`${folder}/`);
}

function laidAt(path: string): string {
  const fixture = [fixtureWiki, fakeGh].find(({ from }) => isUnder(path, from));
  return fixture === undefined
    ? path
    : `${fixture.to}${path.slice(fixture.from.length)}`;
}

export function laysFakeGh(inputs: CaseInputs): boolean {
  return inputs.declared.some(({ path }) => isUnder(path, fakeGh.from));
}

export function skillOfInput(input: string): string | undefined {
  return input.startsWith(`${skillsFolder}/`)
    ? input.slice(skillsFolder.length + 1)
    : undefined;
}

export function caseInputs(evalCase: EvalCase): CaseInputs {
  const declared: Laid[] = [];
  const skills = new Set([evalCase.skill]);
  let hooks = false;
  for (const input of evalCase.inputs) {
    const skill = skillOfInput(input);
    if (input === settingsPath) hooks = true;
    else if (skill !== undefined) skills.add(skill);
    else declared.push({ path: input, to: laidAt(input) });
  }
  const routing = evalCase.tags.includes(routingTag);
  const stubCores = new Set<string>();
  for (const core of evalCase.cores) (routing ? stubCores : skills).add(core);
  return {
    declared,
    skills: [...skills],
    stubCores: [...stubCores],
    hooks,
    stubsOtherSkills: evalCase.tags.includes(triggerTag),
  };
}

export const overlayFolder = "workspace";

export function workspaceFiles(
  evalCase: EvalCase,
  inputs: CaseInputs,
  closure: readonly string[],
): Laid[] {
  return [
    ...[...packageFiles, ...closure].map((path) => ({ path, to: path })),
    ...inputs.declared,
    { path: `${evalCase.folder}/${overlayFolder}`, to: "." },
  ];
}

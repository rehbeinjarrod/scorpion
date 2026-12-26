import { cp, mkdir, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import * as z from "zod";
import { markWorkspace } from "../git/workspace-mark.ts";
import {
  CaseFileError,
  caseFileNames,
  casesFolder,
  type EvalCase,
  readCase,
} from "./cases.ts";
import { stubSkill } from "./cores.ts";
import { withoutCoverageTags } from "./coverage-tags.ts";
import { type Finding, isMissing } from "./files.ts";
import {
  type CaseInputs,
  caseInputs,
  fakeGh,
  laysFakeGh,
  skillsFolder,
  workspaceFiles,
} from "./inputs.ts";
import {
  clearKeepingResults,
  evalPluginFolder,
  pluginCasesFolder,
  pluginManifest,
} from "./plugin.ts";
import {
  type FilesToLay,
  type FileToLay,
  fileToLay,
  type RepoFiles,
  sha256,
} from "./repo-files.ts";
import { type Pins, readSources, type Sources } from "./sources.ts";

export type CaseEnvironment = {
  pins: Pins;
  lockfile: FileToLay;
  workspace: FilesToLay;
  plugin: FilesToLay;
};

export type CaseHash = { evalCase: EvalCase; hash: string };

export type HashedCase = CaseHash & { environment: CaseEnvironment };

export type CaseHashes = (
  cases: readonly EvalCase[],
  sources: Sources,
) => Promise<CaseHash[]>;

function skillFolders(files: RepoFiles): string[] {
  return files
    .under(skillsFolder)
    .flatMap((file) => file.slice(skillsFolder.length + 1).split("/", 1));
}

function stubbedSkills(inputs: CaseInputs, files: RepoFiles): Set<string> {
  const others = inputs.stubsOtherSkills
    ? skillFolders(files).filter((skill) => !inputs.skills.includes(skill))
    : [];
  return new Set([...inputs.stubCores, ...others]);
}

async function pluginOf(
  evalCase: EvalCase,
  inputs: CaseInputs,
  { files, pluginHooks }: Sources,
): Promise<FilesToLay> {
  const stubbed = stubbedSkills(inputs, files);
  const caseTo = `${pluginCasesFolder}${evalCase.folder.slice(casesFolder.length)}`;
  const plugin = await files.toLay([
    ...inputs.skills
      .filter((skill) => !stubbed.has(skill))
      .map((skill) => ({
        path: `${skillsFolder}/${skill}`,
        to: `skills/${skill}`,
      })),
    { path: evalCase.folder, to: caseTo },
  ]);
  for (const name of caseFileNames) {
    const written = plugin.get(`${caseTo}/${name}`);
    if (written !== undefined)
      plugin.set(
        `${caseTo}/${name}`,
        fileToLay(
          withoutCoverageTags[name](written.content.toString()),
          written.executable,
        ),
      );
  }
  const generate = (path: string, data: unknown) =>
    plugin.set(path, fileToLay(`${JSON.stringify(data, null, 2)}\n`));
  generate(".claude-plugin/plugin.json", pluginManifest);
  generate("hooks/hooks.json", inputs.hooks ? pluginHooks : { hooks: {} });
  for (const skill of stubbed) {
    const real = await files.read(`${skillsFolder}/${skill}/SKILL.md`);
    if (real !== undefined)
      plugin.set(
        `skills/${skill}/SKILL.md`,
        fileToLay(stubSkill(real.content.toString())),
      );
  }
  return plugin;
}

async function workspaceOf(
  evalCase: EvalCase,
  inputs: CaseInputs,
  { files, toolClosure }: Sources,
): Promise<FilesToLay> {
  const workspace = await files.toLay(
    workspaceFiles(evalCase, inputs, toolClosure),
  );
  if (laysFakeGh(inputs))
    workspace.set(`${fakeGh.to}/.gitignore`, fileToLay("*\n"));
  return workspace;
}

async function buildEnvironment(
  evalCase: EvalCase,
  sources: Sources,
): Promise<CaseEnvironment> {
  const inputs = caseInputs(evalCase);
  return {
    pins: sources.pins,
    lockfile: sources.lockfile,
    workspace: await workspaceOf(evalCase, inputs, sources),
    plugin: await pluginOf(evalCase, inputs, sources),
  };
}

function digestOf(environment: CaseEnvironment): string {
  const listed = (files: FilesToLay) =>
    [...files].map(([path, { sha, executable }]) => [path, sha, executable]);
  return sha256(
    JSON.stringify([
      environment.pins,
      environment.lockfile.sha,
      listed(environment.workspace),
      listed(environment.plugin),
    ]),
  );
}

async function buildCase(
  evalCase: EvalCase,
  sources: Sources,
): Promise<HashedCase> {
  const environment = await buildEnvironment(evalCase, sources);
  return { evalCase, environment, hash: digestOf(environment) };
}

export async function buildCases(
  cases: readonly EvalCase[],
  sources: Sources,
): Promise<HashedCase[]> {
  return Promise.all(cases.map((evalCase) => buildCase(evalCase, sources)));
}

export async function readAndBuildCase(
  root: string,
  folder: string,
  env: NodeJS.ProcessEnv,
): Promise<
  { ok: true; built: HashedCase } | { ok: false; findings: Finding[] }
> {
  let evalCase: EvalCase | undefined;
  try {
    evalCase = await readCase(root, folder);
  } catch (error) {
    if (!(error instanceof CaseFileError)) throw error;
    return {
      ok: false,
      findings: [{ path: error.path, message: error.message }],
    };
  }
  if (evalCase === undefined)
    return {
      ok: false,
      findings: [
        {
          path: folder,
          message: "is no eval case: it has no case.yaml or prompt.md",
        },
      ],
    };
  const read = await readSources(root, env);
  if (!read.ok) return read;
  return { ok: true, built: await buildCase(evalCase, read.sources) };
}

export const previousCaseHashes: CaseHashes = buildCases;

async function writeFiles(files: FilesToLay, folder: string): Promise<void> {
  for (const [path, { content, executable }] of files) {
    const target = join(folder, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content, { mode: executable ? 0o777 : 0o666 });
  }
}

const lockfileSchema = z.object({
  packages: z.record(
    z.string(),
    z.object({
      dev: z.boolean().optional(),
      optional: z.boolean().optional(),
      devOptional: z.boolean().optional(),
    }),
  ),
});

function outsideNestedPackages(packagePath: string, folder: string) {
  return (source: string) =>
    !relative(packagePath, source).split(sep).includes(folder);
}

async function copyProductionPackages(
  root: string,
  lockfile: FileToLay,
  folder: string,
  workspace: string,
): Promise<void> {
  const { packages } = lockfileSchema.parse(
    JSON.parse(lockfile.content.toString()),
  );
  for (const [path, entry] of Object.entries(packages)) {
    if (!path.startsWith(`${folder}/`) || entry.dev) continue;
    const from = join(root, path);
    try {
      await cp(from, join(workspace, path), {
        recursive: true,
        filter: outsideNestedPackages(from, folder),
      });
    } catch (error) {
      const mayBeMissing = entry.optional || entry.devOptional;
      if (mayBeMissing && isMissing(error)) continue;
      throw error;
    }
  }
}

export async function layWorkspace(
  environment: CaseEnvironment,
  root: string,
  workspace: string,
): Promise<void> {
  await markWorkspace(workspace);
  await copyProductionPackages(
    root,
    environment.lockfile,
    "node_modules",
    workspace,
  );
  await writeFiles(environment.workspace, workspace);
}

export async function layPlugin(
  environment: CaseEnvironment,
  root: string,
): Promise<void> {
  const plugin = join(root, evalPluginFolder);
  await clearKeepingResults(plugin);
  await writeFiles(environment.plugin, plugin);
}

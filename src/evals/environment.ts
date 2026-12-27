import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { markWorkspace } from "../git/workspace-mark.ts";
import { evalLedger } from "../schemas/eval-ledger.ts";
import {
  CaseFileError,
  caseFileNames,
  casesFolder,
  type EvalCase,
  readCase,
} from "./cases.ts";
import { type Cli, hooksCli, namesScript, packageJsonFor } from "./clis.ts";
import { stubSkill } from "./cores.ts";
import { withoutCoverageTags } from "./coverage-tags.ts";
import type { Finding } from "./files.ts";
import {
  type CaseInputs,
  caseInputs,
  fakeGh,
  laysFakeGh,
  settingsPath,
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
  type Laid,
  type Origin,
  type RepoFiles,
  sha256,
} from "./repo-files.ts";
import { type Pins, readSources, type Sources } from "./sources.ts";

export type CaseEnvironment = {
  pins: Pins;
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

function wholeSkills({ skills }: CaseInputs): Laid[] {
  return skills.map((skill) => ({
    path: `${skillsFolder}/${skill}`,
    to: `skills/${skill}`,
  }));
}

async function clisFor(
  { prompts }: EvalCase,
  inputs: CaseInputs,
  { files, bundledClis }: Sources,
): Promise<Cli[]> {
  const skillFiles = await files.toLay(wholeSkills(inputs));
  const texts = [
    ...prompts,
    ...[...skillFiles.values()].map(({ content }) => content.toString()),
  ];
  return bundledClis.filter(
    ({ script }) =>
      (inputs.hooks && script === hooksCli) ||
      texts.some((text) => namesScript(text, script)),
  );
}

async function pluginOf(
  evalCase: EvalCase,
  inputs: CaseInputs,
  { files, pluginHooks }: Sources,
): Promise<FilesToLay> {
  const stubbed = stubbedSkills(inputs, files);
  const caseTo = `${pluginCasesFolder}${evalCase.folder.slice(casesFolder.length)}`;
  const plugin = await files.toLay([
    ...wholeSkills(inputs),
    { path: evalCase.folder, to: caseTo },
  ]);
  const lay = (origin: Origin, path: string, file: FileToLay) =>
    plugin.set(path, { ...file, origin });
  for (const name of caseFileNames) {
    const written = plugin.get(`${caseTo}/${name}`);
    if (written !== undefined)
      lay(
        { path: evalCase.folder, as: "files" },
        `${caseTo}/${name}`,
        fileToLay(
          withoutCoverageTags[name](written.content.toString()),
          written.executable,
        ),
      );
  }
  const generate = (data: unknown) =>
    fileToLay(`${JSON.stringify(data, null, 2)}\n`);
  plugin.set(".claude-plugin/plugin.json", generate(pluginManifest));
  lay(
    { path: settingsPath, as: "hooks" },
    "hooks/hooks.json",
    generate(inputs.hooks ? pluginHooks : { hooks: {} }),
  );
  for (const skill of stubbed) {
    const path = `${skillsFolder}/${skill}`;
    const real = await files.read(`${path}/SKILL.md`);
    if (real !== undefined)
      lay(
        { path, as: "stub" },
        `skills/${skill}/SKILL.md`,
        fileToLay(stubSkill(real.content.toString())),
      );
  }
  return plugin;
}

async function workspaceOf(
  evalCase: EvalCase,
  inputs: CaseInputs,
  sources: Sources,
): Promise<FilesToLay> {
  const clis = await clisFor(evalCase, inputs, sources);
  const workspace: FilesToLay = new Map([
    ["package.json", packageJsonFor(clis)],
    ...clis.flatMap((cli) => [...cli.files]),
    ...(await sources.files.toLay(workspaceFiles(evalCase, inputs))),
  ]);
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
    workspace: await workspaceOf(evalCase, inputs, sources),
    plugin: await pluginOf(evalCase, inputs, sources),
  };
}

export const listed = (files: FilesToLay) =>
  [...files].map(([path, { sha, executable }]) => [path, sha, executable]);

function digestOf(environment: CaseEnvironment): string {
  return sha256(
    JSON.stringify([
      environment.pins,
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
  const read = await readSources(root, env, evalLedger);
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

export async function layWorkspace(
  environment: CaseEnvironment,
  workspace: string,
): Promise<void> {
  await markWorkspace(workspace);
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

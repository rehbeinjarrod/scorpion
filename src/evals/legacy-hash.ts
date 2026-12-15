import { execFileSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { readIfPresent, subfolders } from "./files.ts";
import type { CaseHashes } from "./hash.ts";
import { skillsFolder, triggerTag } from "./inputs.ts";
import { type RepoFiles, sha256 } from "./repo-files.ts";

const workspaceFiles = [
  "docs/architecture/AGENTS.md",
  "docs/research/AGENTS.md",
  "docs/requirements/AGENTS.md",
  "docs/templates/docs/adr.md",
  "docs/templates/docs/requirement.md",
  "docs/templates/docs/research-clipping-clipper.json",
  "docs/templates/docs/research-report.md",
  "docs/templates/docs/wiki-page.md",
  "evals/fixtures/wiki",
  "package.json",
  "package-lock.json",
  "scripts",
  "src",
  "package-lock.json",
];

async function skillDescriptions(root: string): Promise<unknown[]> {
  return Promise.all(
    (await subfolders(join(root, skillsFolder))).map(async (skill) => {
      const text = await readIfPresent(
        join(root, skillsFolder, skill, "SKILL.md"),
      );
      const read = text === undefined ? undefined : readFrontMatter(text);
      return [skill, read?.ok && isMapping(read.data) && read.data.description];
    }),
  );
}

const declarations = /^(?:inputs|cores):\n(?: {2}.*\n)*/gm;

const evalTooling = "src/evals/";

function git(root: string, ...args: string[]): Buffer {
  return execFileSync("git", args, { cwd: root, maxBuffer: 1 << 28 });
}

function srcDigestWithBaseEvalTooling(root: string, lines: string[]): string[] {
  const base = git(root, "merge-base", "HEAD", "origin/main").toString().trim();
  const baseLines = git(
    root,
    "ls-tree",
    "-r",
    "-z",
    "--name-only",
    base,
    "--",
    evalTooling,
  )
    .toString()
    .split("\0")
    .filter(Boolean)
    .map((file) => `${file} ${sha256(git(root, "show", `${base}:${file}`))}`);
  const pathOf = (line: string) => line.slice(0, line.lastIndexOf(" "));
  return [
    ...lines.filter((line) => !line.startsWith(evalTooling)),
    ...baseLines,
  ].sort((a, b) => (pathOf(a) < pathOf(b) ? -1 : 1));
}

async function folderDigest(
  root: string,
  files: RepoFiles,
  folder: string,
): Promise<string[]> {
  const caseYaml = `${folder}/case.yaml`;
  return Promise.all(
    (await files.digest(folder)).map(async (line) => {
      if (!line.startsWith(`${caseYaml} `)) return line;
      const text = await readFile(join(root, caseYaml), "utf8");
      return `${caseYaml} ${sha256(text.replace(declarations, ""))}`;
    }),
  );
}

export const legacyCaseHashes: CaseHashes = async (
  root,
  cases,
  { pins, pluginHooks },
  files,
) => {
  const workspace = await Promise.all(
    workspaceFiles.map(async (path) =>
      path === "src"
        ? srcDigestWithBaseEvalTooling(root, await files.digest(path))
        : files.digest(path),
    ),
  );
  const descriptions = await skillDescriptions(root);
  return Promise.all(
    cases.map(async (evalCase) => {
      const inputs = [
        pins,
        workspace,
        pluginHooks,
        await folderDigest(root, files, evalCase.folder),
        await files.digest(`${skillsFolder}/${evalCase.skill}`),
        evalCase.tags.includes(triggerTag) && descriptions,
      ];
      return { evalCase, hash: sha256(JSON.stringify(inputs)) };
    }),
  );
};

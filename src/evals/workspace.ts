import { cp, readFile, writeFile } from "node:fs/promises";
import { join, posix, relative, sep } from "node:path";
import * as z from "zod";
import { markWorkspace } from "../git/workspace-mark.ts";
import type { EvalCase } from "./cases.ts";
import { isMissing } from "./files.ts";
import {
  caseInputs,
  fakeGh,
  type Laid,
  laysFakeGh,
  lockfilePath,
  workspaceFiles,
} from "./inputs.ts";
import type { RepoFiles } from "./repo-files.ts";

export const overlayFolder = "workspace";

const lockfileSchema = z.object({
  packages: z.record(z.string(), z.object({ dev: z.boolean().optional() })),
});

async function copyProductionPackages(
  root: string,
  lockfilePath: string,
  folder: string,
  workspace: string,
): Promise<void> {
  const { packages } = lockfileSchema.parse(
    JSON.parse(await readFile(join(root, lockfilePath), "utf8")),
  );
  for (const [path, entry] of Object.entries(packages)) {
    if (!path.startsWith(`${folder}/`) || entry.dev) continue;
    const from = join(root, path);
    try {
      await cp(from, join(workspace, path), {
        recursive: true,
        // A nested package is its own lockfile entry, dev or not.
        filter: (source) => !relative(from, source).split(sep).includes(folder),
      });
    } catch (error) {
      // An optional package not installed on this platform.
      if (isMissing(error)) continue;
      throw error;
    }
  }
}

function laidFrom(evalCase: EvalCase, toolClosure: readonly string[]): Laid[] {
  return [
    ...workspaceFiles(caseInputs(evalCase), toolClosure),
    { path: `${evalCase.folder}/${overlayFolder}`, to: "." },
  ];
}

export function laidPaths(
  files: RepoFiles,
  evalCase: EvalCase,
  toolClosure: readonly string[],
): string[] {
  return laidFrom(evalCase, toolClosure).flatMap(({ path, to }) =>
    files.under(path).map((file) => posix.join(to, file.slice(path.length))),
  );
}

export async function scaffold(
  root: string,
  files: RepoFiles,
  evalCase: EvalCase,
  toolClosure: readonly string[],
  workspace: string,
): Promise<void> {
  await markWorkspace(workspace);
  await copyProductionPackages(root, lockfilePath, "node_modules", workspace);
  for (const { path, to } of laidFrom(evalCase, toolClosure))
    await files.copy(path, join(workspace, to));
  if (laysFakeGh(caseInputs(evalCase)))
    await writeFile(join(workspace, fakeGh.to, ".gitignore"), "*\n");
}

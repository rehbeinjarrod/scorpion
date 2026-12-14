import { cp, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import * as z from "zod";
import { markWorkspace } from "../git/workspace-mark.ts";
import { isMissing } from "./files.ts";
import type { RepoFiles } from "./repo-files.ts";

export type WorkspaceFile = {
  path: string;
  copiedTo?: string;
  productionPackagesFrom?: string;
};

export const workspaceFiles: readonly WorkspaceFile[] = [
  { path: "docs/architecture/AGENTS.md" },
  { path: "docs/research/AGENTS.md" },
  { path: "docs/requirements/AGENTS.md" },
  { path: "docs/templates/docs/adr.md" },
  { path: "docs/templates/docs/requirement.md" },
  { path: "docs/templates/docs/research-clipping-clipper.json" },
  { path: "docs/templates/docs/research-report.md" },
  { path: "docs/templates/docs/wiki-page.md" },
  { path: "evals/fixtures/wiki", copiedTo: "docs/research" },
  { path: "package.json" },
  { path: "package-lock.json" },
  { path: "scripts" },
  { path: "src" },
  { path: "node_modules", productionPackagesFrom: "package-lock.json" },
];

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

export async function scaffold(
  root: string,
  files: RepoFiles,
  caseFolder: string,
  workspace: string,
): Promise<void> {
  await markWorkspace(workspace);
  for (const { path, copiedTo, productionPackagesFrom } of workspaceFiles) {
    if (productionPackagesFrom === undefined)
      await files.copy(path, join(workspace, copiedTo ?? path));
    else
      await copyProductionPackages(
        root,
        productionPackagesFrom,
        path,
        workspace,
      );
  }
  await files.copy(`${caseFolder}/${overlayFolder}`, workspace);
}

import { branchChanges } from "../git/changes.ts";
import type { Finding } from "./check.ts";

export const closureFolders = ["docs/specs/", "docs/architecture/decisions/"];

export async function checkClosure(
  repoRoot: string,
  base: string,
  gitEnv: NodeJS.ProcessEnv,
): Promise<Finding[]> {
  const { paths } = await branchChanges(repoRoot, base, gitEnv);
  return paths
    .filter((path) => !closureFolders.some((folder) => path.startsWith(folder)))
    .map((file) => ({
      rule: "closure-path",
      file,
      message: `A closure may change only ${closureFolders.join(" and ")}; this branch changes ${file} since its merge base with ${base}.`,
    }));
}

import { branchChanges, fileAt } from "../git/changes.ts";
import type { RepoPath } from "../git/repo-path.ts";
import { problemWithMove, type TextIfPresent } from "./judge-move.ts";
import { adrLifecycle, landedSpecLifecycle } from "./lifecycles.ts";
import {
  isShipped,
  pluginManifestPath,
  problemWithVersion,
} from "./plugin-version.ts";

export type Finding = {
  rule: "adr-history" | "landed-spec-history" | "plugin-version";
  file: RepoPath;
  message: string;
};

export async function checkHistory(
  repoRoot: string,
  base: string,
  gitEnv: NodeJS.ProcessEnv,
): Promise<Finding[]> {
  const { mergeBase, paths } = await branchChanges(repoRoot, base, gitEnv);
  const findings: Finding[] = [];
  const check = async (
    rule: Finding["rule"],
    file: RepoPath,
    problemWith: (
      before: TextIfPresent,
      after: TextIfPresent,
    ) => string | undefined,
  ) => {
    const message = problemWith(
      await fileAt(repoRoot, mergeBase, file, gitEnv),
      await fileAt(repoRoot, "HEAD", file, gitEnv),
    );
    if (message !== undefined) findings.push({ rule, file, message });
  };
  for (const path of paths) {
    if (adrLifecycle.covers(path)) {
      await check("adr-history", path, (before, after) =>
        problemWithMove(adrLifecycle, before, after),
      );
    } else if (landedSpecLifecycle.covers(path)) {
      await check("landed-spec-history", path, (before, after) =>
        problemWithMove(landedSpecLifecycle, before, after),
      );
    }
  }
  if (paths.some(isShipped))
    await check("plugin-version", pluginManifestPath, problemWithVersion);
  return findings;
}

import { branchChanges, fileAt } from "../git/changes.ts";
import { problemWithMove, type TextIfPresent } from "./judge-move.ts";
import { adrLifecycle, landedSpecLifecycle } from "./lifecycles.ts";
import {
  isShipped,
  pluginManifestPath,
  problemWithVersion,
} from "./plugin-version.ts";

export type Finding = {
  rule: "adr-history" | "landed-spec-history" | "plugin-version";
  file: string;
  message: string;
};

export async function checkHistory(
  cwd: string,
  base: string,
  gitEnv: NodeJS.ProcessEnv,
): Promise<Finding[]> {
  const { mergeBase, paths } = await branchChanges(cwd, base, gitEnv);
  const findings: Finding[] = [];
  const check = async (
    rule: Finding["rule"],
    file: string,
    problemWith: (
      before: TextIfPresent,
      after: TextIfPresent,
    ) => string | undefined,
  ) => {
    const message = problemWith(
      await fileAt(cwd, mergeBase, file, gitEnv),
      await fileAt(cwd, "HEAD", file, gitEnv),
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

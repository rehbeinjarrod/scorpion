import { branchChanges, fileAt } from "../git/changes.ts";
import type { RepoPath } from "../git/repo-path.ts";
import {
  type Lifecycle,
  problemWithMove,
  type TextIfPresent,
} from "./judge-move.ts";
import {
  adrLifecycle,
  businessRuleLifecycle,
  landedSpecLifecycle,
  requirementLifecycle,
} from "./lifecycles.ts";
import {
  isShipped,
  pluginManifestPath,
  problemWithVersion,
} from "./plugin-version.ts";

export type Finding = {
  rule:
    | "adr-history"
    | "landed-spec-history"
    | "requirement-history"
    | "business-rule-history"
    | "plugin-version";
  file: RepoPath;
  message: string;
};

const lifecycles: readonly [Finding["rule"], Lifecycle<string>][] = [
  ["adr-history", adrLifecycle],
  ["landed-spec-history", landedSpecLifecycle],
  ["requirement-history", requirementLifecycle],
  ["business-rule-history", businessRuleLifecycle],
];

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
    const covering = lifecycles.find(([, lifecycle]) => lifecycle.covers(path));
    if (covering === undefined) continue;
    const [rule, lifecycle] = covering;
    await check(rule, path, (before, after) =>
      problemWithMove(lifecycle, before, after),
    );
  }
  if (paths.some(isShipped))
    await check("plugin-version", pluginManifestPath, problemWithVersion);
  return findings;
}

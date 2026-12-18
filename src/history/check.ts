import { branchChanges, fileAt } from "../git/changes.ts";
import { type RepoPath, repoPath } from "../git/repo-path.ts";
import { listGitPaths } from "../git/run.ts";
import { sameStory } from "../markdown/supersedes.ts";
import {
  ledgerSuffix,
  type StoryLedger,
  storyLedger,
} from "../schemas/ledger.ts";
import type { SupersededOnBase } from "./edits.ts";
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
  let supersededOnBase: SupersededOnBase | undefined;
  for (const path of paths) {
    const covering = lifecycles.find(([, lifecycle]) => lifecycle.covers(path));
    if (covering === undefined) continue;
    const [rule, lifecycle] = covering;
    if (lifecycle === landedSpecLifecycle)
      supersededOnBase ??= await supersededAt(repoRoot, mergeBase, gitEnv);
    const onBase = supersededOnBase;
    await check(rule, path, (before, after) =>
      problemWithMove(lifecycle, before, after, onBase),
    );
  }
  if (paths.some(isShipped))
    await check("plugin-version", pluginManifestPath, problemWithVersion);
  return findings;
}

const specsFolder = "docs/specs/";

async function supersededAt(
  repoRoot: string,
  commit: string,
  gitEnv: NodeJS.ProcessEnv,
): Promise<SupersededOnBase> {
  const names = await listGitPaths(
    repoRoot,
    gitEnv,
    "ls-tree",
    "-z",
    "--name-only",
    "--full-tree",
    commit,
    specsFolder,
  );
  const ledgers: StoryLedger[] = [];
  for (const name of names.filter((n) => n.endsWith(ledgerSuffix))) {
    const text = await fileAt(repoRoot, commit, repoPath(name), gitEnv);
    const parsed = storyLedger.safeParse(parseJson(text));
    if (parsed.success) ledgers.push(parsed.data);
  }
  return (claim, successorIssue) =>
    ledgers.some(
      (ledger) =>
        ledger.issue === claim.issue &&
        ledger.rows.some(
          (row) =>
            sameStory(row, claim.superseded) &&
            row.supersededBy?.issue === successorIssue &&
            sameStory(row.supersededBy, claim.by),
        ),
    );
}

function parseJson(text: string | undefined): unknown {
  try {
    return text === undefined ? undefined : JSON.parse(text);
  } catch {
    return undefined;
  }
}

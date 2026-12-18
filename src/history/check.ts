import type { ZodSafeParseSuccess } from "zod";
import { branchChanges, fileAt } from "../git/changes.ts";
import { type RepoPath, repoPath } from "../git/repo-path.ts";
import { listGitPaths } from "../git/run.ts";
import { rowNamesClaim } from "../markdown/supersedes.ts";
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
  const supersededOnBase = await supersededAt(repoRoot, mergeBase, gitEnv);
  for (const path of paths) {
    const covering = lifecycles.find(([, lifecycle]) => lifecycle.covers(path));
    if (covering === undefined) continue;
    const [rule, lifecycle] = covering;
    await check(rule, path, (before, after) =>
      problemWithMove(lifecycle, before, after, supersededOnBase),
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
  const read = names
    .filter((name) => name.endsWith(ledgerSuffix))
    .map(async (name) => {
      const text = await fileAt(repoRoot, commit, repoPath(name), gitEnv);
      return storyLedger.safeParse(parseJson(text ?? ""));
    });
  const ledgers = (await Promise.all(read))
    .filter(
      (parsed): parsed is ZodSafeParseSuccess<StoryLedger> => parsed.success,
    )
    .map((parsed) => parsed.data);
  return (claim, successorIssue) =>
    ledgers.some(
      (ledger) =>
        ledger.issue === claim.issue &&
        ledger.rows.some((row) => rowNamesClaim(row, claim, successorIssue)),
    );
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

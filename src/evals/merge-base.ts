import { symlink } from "node:fs/promises";
import { join } from "node:path";
import { mergeBaseOf } from "../git/changes.ts";
import { type ThrowawayClone, withClone } from "../git/clone.ts";
import { runGit } from "../git/run.ts";
import { loadCasesAndSources, type StaleCase } from "./check.ts";
import { buildCases } from "./environment.ts";
import { reasonOf } from "./files.ts";
import { findingLines } from "./output.ts";
import { pinnedModels } from "./sources.ts";

export type SplitStale = { changed: StaleCase[]; other: StaleCase[] };

export async function splitStale(
  stale: readonly StaleCase[],
  root: string,
  base: string,
  env: NodeJS.ProcessEnv,
  tempFolder: string,
): Promise<SplitStale> {
  const mergeBase = await findMergeBase(root, base, env);
  const hashes = await withClone(root, env, tempFolder, async (clone) => {
    const folder = await checkOut(mergeBase, clone);
    try {
      return await caseHashesIn(folder, clone.env);
    } catch (error) {
      throw new Error(
        `the case environments at the merge base ${mergeBase} can't be built:\n${reasonOf(error)}`,
      );
    }
  });
  const split: SplitStale = { changed: [], other: [] };
  for (const listed of stale) {
    const unchanged = hashes.get(listed.case) === listed.hash;
    split[unchanged ? "other" : "changed"].push(listed);
  }
  return split;
}

async function findMergeBase(
  root: string,
  base: string,
  env: NodeJS.ProcessEnv,
): Promise<string> {
  try {
    return await mergeBaseOf(root, base, env);
  } catch (error) {
    throw new Error(
      `found no merge base of ${base} and HEAD: ${reasonOf(error)}`,
    );
  }
}

async function checkOut(
  commit: string,
  { realRoot, temp, env }: ThrowawayClone,
): Promise<string> {
  const folder = join(temp, "merge-base");
  await runGit(
    realRoot,
    env,
    "worktree",
    "add",
    "--quiet",
    "--detach",
    folder,
    commit,
  );
  await symlink(join(realRoot, "node_modules"), join(folder, "node_modules"));
  return folder;
}

async function caseHashesIn(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<Map<string, string>> {
  const loaded = await loadCasesAndSources(root, env, pinnedModels);
  if (!loaded.ok) throw new Error(findingLines(loaded.findings));
  const built = await buildCases(loaded.cases, loaded.sources);
  return new Map(built.map(({ evalCase, hash }) => [evalCase.folder, hash]));
}

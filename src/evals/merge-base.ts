import { symlink } from "node:fs/promises";
import { join } from "node:path";
import { mergeBaseOf } from "../git/changes.ts";
import { type ThrowawayClone, withClone } from "../git/clone.ts";
import { runGit } from "../git/run.ts";
import { type BuiltCases, causesOf, newCase } from "./causes.ts";
import {
  loadCasesAndSources,
  type ReadableState,
  type StaleCase,
} from "./check.ts";
import { buildCases } from "./environment.ts";
import { reasonOf } from "./files.ts";
import { findingLines } from "./output.ts";
import { pinnedModels } from "./sources.ts";

export type ChangedCase = StaleCase & { causes: string[] };

export type SplitStale = { changed: ChangedCase[]; other: StaleCase[] };

type Compared = { ok: true; split: SplitStale } | { ok: false; reason: string };

export async function compareWithBase(
  now: ReadableState,
  root: string,
  base: string,
  env: NodeJS.ProcessEnv,
  tempFolder: string,
): Promise<Compared> {
  try {
    const split = await splitStale(now, root, base, env, tempFolder);
    return { ok: true, split };
  } catch (error) {
    return {
      ok: false,
      reason: `Can't compare with ${base}: ${reasonOf(error)}`,
    };
  }
}

async function splitStale(
  now: ReadableState,
  root: string,
  base: string,
  env: NodeJS.ProcessEnv,
  tempFolder: string,
): Promise<SplitStale> {
  const mergeBase = await findMergeBase(root, base, env);
  return withClone(root, env, tempFolder, async (clone) => {
    const folder = await checkOut(mergeBase, clone);
    let before: BuiltCases;
    try {
      before = await buildCasesIn(folder, clone.env);
    } catch (error) {
      throw new Error(
        `the case environments at the merge base ${mergeBase} can't be built:\n${reasonOf(error)}`,
      );
    }
    const split: SplitStale = { changed: [], other: [] };
    const stale = new Map(now.stale.map((each) => [each.case, each]));
    for (const built of now.cases) {
      const { folder } = built.evalCase;
      const staleCase = stale.get(folder);
      if (staleCase === undefined) continue;
      const old = before.cases.find((each) => each.evalCase.folder === folder);
      if (old?.hash === built.hash) split.other.push(staleCase);
      else {
        const causes = old
          ? await causesOf(built, old.environment, before.sources, now.sources)
          : [newCase];
        split.changed.push({ ...staleCase, causes });
      }
    }
    return split;
  });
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

async function buildCasesIn(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<BuiltCases> {
  const loaded = await loadCasesAndSources(root, env, pinnedModels);
  if (!loaded.ok) throw new Error(findingLines(loaded.findings));
  const { sources } = loaded;
  return { cases: await buildCases(loaded.cases, sources), sources };
}

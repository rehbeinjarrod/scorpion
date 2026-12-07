import { branchChanges, fileAt } from "../git/changes.ts";
import { problemWithMove } from "./judge-move.ts";
import { adrLifecycle, landedSpecLifecycle } from "./lifecycles.ts";
import {
  isShipped,
  manifestPath,
  problemWithVersion,
} from "./plugin-version.ts";

export type Finding = {
  rule: "adr-history" | "landed-spec-history" | "plugin-version";
  /** Path from the repo root, with forward slashes. */
  file: string;
  message: string;
};

/**
 * Reports each forbidden change `cwd`'s `HEAD` makes since its merge base
 * with `base`: to an ADR, to a landed spec, or to the plugin's shipped content
 * without a higher version. `env` is the environment git runs in.
 */
export async function checkHistory(
  cwd: string,
  base: string,
  env: NodeJS.ProcessEnv,
): Promise<Finding[]> {
  const { mergeBase, paths } = await branchChanges(cwd, base, env);
  const findings: Finding[] = [];
  const check = async (
    rule: Finding["rule"],
    file: string,
    problemWith: (
      before: string | undefined,
      after: string | undefined,
    ) => string | undefined,
  ) => {
    const message = problemWith(
      await fileAt(cwd, mergeBase, file, env),
      await fileAt(cwd, "HEAD", file, env),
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
    await check("plugin-version", manifestPath, problemWithVersion);
  return findings;
}

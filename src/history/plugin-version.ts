import * as z from "zod";
import { type RepoPath, repoPath } from "../git/repo-path.ts";
import type { TextIfPresent } from "./judge-move.ts";

export const pluginManifestPath = repoPath("plugin/.claude-plugin/plugin.json");

const manifest = z.object({ version: z.string().regex(/^\d+\.\d+\.\d+$/) });

export function isShipped(path: RepoPath): boolean {
  return path.startsWith("plugin/") && !path.startsWith("plugin/evals/");
}

export function problemWithVersion(
  before: TextIfPresent,
  after: TextIfPresent,
): string | undefined {
  const to = versionIn(after);
  if (to === undefined)
    return "Shipped content under plugin/ changed, and the plugin has no MAJOR.MINOR.PATCH version";
  const from = versionIn(before);
  if (from === undefined || isHigher(to, from)) return;
  return `Shipped content under plugin/ changed, so version must be higher than ${from}, not ${to}: installed users stay on their cached copy until it is raised`;
}

function versionIn(text: TextIfPresent): string | undefined {
  if (text === undefined) return undefined;
  try {
    return manifest.safeParse(JSON.parse(text)).data?.version;
  } catch {
    return undefined;
  }
}

function isHigher(version: string, than: string): boolean {
  const others = than.split(".").map(Number);
  for (const [index, number] of version.split(".").map(Number).entries()) {
    const other = others[index] ?? 0;
    if (number !== other) return number > other;
  }
  return false;
}

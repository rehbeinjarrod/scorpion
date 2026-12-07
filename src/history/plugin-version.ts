import * as z from "zod";

/** The plugin's manifest, which holds its version, from the repo root. */
export const manifestPath = "plugin/.claude-plugin/plugin.json";

const manifest = z.object({ version: z.string().regex(/^\d+\.\d+\.\d+$/) });

/** Whether a change to this path reaches installed users. */
export function isShipped(path: string): boolean {
  return path.startsWith("plugin/") && !path.startsWith("plugin/evals/");
}

/**
 * What is wrong with the version of a plugin whose shipped content changed,
 * from its manifest's text before and after, each undefined when it isn't
 * there; or undefined when nothing is.
 */
export function problemWithVersion(
  before: string | undefined,
  after: string | undefined,
): string | undefined {
  const to = versionIn(after);
  if (to === undefined)
    return "Shipped content under plugin/ changed, and the plugin has no MAJOR.MINOR.PATCH version";
  const from = versionIn(before);
  if (from === undefined || isHigher(to, from)) return;
  return `Shipped content under plugin/ changed, so version must be higher than ${from}, not ${to}: installed users stay on their cached copy until it is raised`;
}

function versionIn(text: string | undefined): string | undefined {
  if (text === undefined) return undefined;
  try {
    return manifest.safeParse(JSON.parse(text)).data?.version;
  } catch {
    return undefined;
  }
}

/** Compares two MAJOR.MINOR.PATCH versions, number by number. */
function isHigher(version: string, than: string): boolean {
  const others = than.split(".").map(Number);
  for (const [index, number] of version.split(".").map(Number).entries()) {
    const other = others[index] ?? 0;
    if (number !== other) return number > other;
  }
  return false;
}

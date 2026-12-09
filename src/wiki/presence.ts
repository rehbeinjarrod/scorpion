import { readdir } from "node:fs/promises";

export const defaultWikiPath = "docs/research";

const committedFiles = new Set(["AGENTS.md", "dashboard.base"]);

export async function hasWiki(dir: string): Promise<boolean> {
  try {
    return (await readdir(dir)).some((name) => !committedFiles.has(name));
  } catch {
    return false;
  }
}

export function noWikiHookOutput(
  mode: string | undefined,
  wiki: string,
): Record<string, unknown> {
  if (mode !== "summary") return {};
  return {
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: `No research wiki at ${wiki}: in a clone, worktree or cloud session only its rules file and dashboard are committed, so the wiki's skills and hooks do nothing here.`,
    },
  };
}

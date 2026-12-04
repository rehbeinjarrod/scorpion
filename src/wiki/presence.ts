// Imports only Node built-ins, so the wiki script can check for a wiki before
// it loads the library and its dependencies, which a fresh clone or worktree
// may not have installed.
import { readdir } from "node:fs/promises";

/** Where the research wiki lives, relative to the repo root. */
export const defaultWikiPath = "docs/research";

/**
 * The wiki's committed files, its rules and its Obsidian dashboard: a clone
 * holds them and nothing else.
 */
const committedFiles = new Set(["AGENTS.md", "dashboard.base"]);

/**
 * Whether there is a research wiki at `dir`: a folder holding more than its
 * committed files. In a clone, worktree or cloud session they may be all the
 * folder holds, and then there is no wiki.
 */
export async function hasWiki(dir: string): Promise<boolean> {
  try {
    return (await readdir(dir)).some((name) => !committedFiles.has(name));
  } catch {
    return false;
  }
}

/**
 * What a hook mode prints when there is no wiki at `wiki`: nothing to do, so
 * `{}`, except that the session-start summary says there is no wiki here.
 */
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

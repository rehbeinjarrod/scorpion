// Imports only Node built-ins, so the wiki script can check for a wiki before
// it loads the library and its dependencies, which a fresh clone or worktree
// may not have installed.
import { readdir } from "node:fs/promises";

/** Where the research wiki lives, relative to the repo root. */
export const defaultWikiPath = "docs/research";

/** The wiki's rules file: committed, so a clone holds it and nothing else. */
const rulesFile = "AGENTS.md";

/**
 * Whether there is a research wiki at `dir`: a folder holding more than its
 * rules file. In a clone, worktree or cloud session the rules file may be all
 * the folder holds, and then there is no wiki.
 */
export async function hasWiki(dir: string): Promise<boolean> {
  try {
    return (await readdir(dir)).some((name) => name !== rulesFile);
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
      additionalContext: `No research wiki at ${wiki}: in a clone, worktree or cloud session only its rules file is committed, so the wiki's skills and hooks do nothing here.`,
    },
  };
}

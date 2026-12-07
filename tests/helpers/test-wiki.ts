import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { makeTempFolder } from "./temp-folder.ts";

/**
 * Builds a throwaway working folder holding a research wiki at
 * `docs/research/`, with the given files written relative to the wiki root.
 * Returns the working folder, to pass as the command's `cwd`.
 */
export async function makeTestWiki(
  files: Record<string, string>,
): Promise<string> {
  const cwd = await makeTempFolder("wiki");
  const wiki = join(cwd, "docs", "research");
  await mkdir(wiki, { recursive: true });
  for (const [path, content] of Object.entries(files)) {
    const target = join(wiki, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
  return cwd;
}

/** Wraps YAML lines in a Markdown file with front matter and a short body. */
export function markdown(frontMatter: string, body = "# Title\n"): string {
  return `---\n${frontMatter.trim()}\n---\n\n${body}`;
}

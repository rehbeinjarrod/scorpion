import type { Dirent } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import type * as z from "zod";
import { wikiPage } from "../schemas/wiki-page.ts";
import { wikiSource } from "../schemas/wiki-source.ts";
import { readFrontMatter } from "./front-matter.ts";

export type Finding = {
  rule: "front-matter";
  /** Path from the wiki root, with forward slashes. */
  file: string;
  /** Dotted path to the property at fault, when there is one. */
  property?: string;
  message: string;
};

/** The PARA folders that hold pages. */
export const paraFolders = [
  "projects",
  "areas",
  "resources",
  "archives",
] as const;

const sourcesFolder = "raw";
const attachmentsFolder = "assets";

/** Checks every page's and source's front matter in the wiki at `root`. */
export async function lintWiki(root: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  for (const folder of paraFolders) {
    for (const file of await markdownFiles(join(root, folder))) {
      findings.push(...(await checkFrontMatter(root, file, wikiPage)));
    }
  }
  const sources = await markdownFiles(join(root, sourcesFolder), [
    attachmentsFolder,
  ]);
  for (const file of sources) {
    findings.push(...(await checkFrontMatter(root, file, wikiSource)));
  }
  return findings;
}

async function checkFrontMatter(
  root: string,
  path: string,
  schema: z.ZodType,
): Promise<Finding[]> {
  const file = relative(root, path).split(sep).join("/");
  const frontMatter = readFrontMatter(await readFile(path, "utf8"));
  if (!frontMatter.ok) {
    return [frontMatterFinding(file, frontMatter.message)];
  }
  const result = schema.safeParse(frontMatter.data);
  if (result.success) return [];
  return result.error.issues.flatMap((issue): Finding[] => {
    if (issue.code === "unrecognized_keys") {
      return issue.keys.map((key) =>
        frontMatterFinding(
          file,
          `Unknown property "${key}"`,
          [...issue.path, key].join("."),
        ),
      );
    }
    return [frontMatterFinding(file, issue.message, issue.path.join("."))];
  });
}

/** A front matter finding; `property` is left out when it is empty. */
function frontMatterFinding(
  file: string,
  message: string,
  property = "",
): Finding {
  const finding: Finding = { rule: "front-matter", file, message };
  if (property) finding.property = property;
  return finding;
}

/** Lists Markdown files under `dir`, sorted, skipping the named subfolders. */
async function markdownFiles(
  dir: string,
  skip: readonly string[] = [],
): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
  const files: string[] = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!skip.includes(entry.name))
        files.push(...(await markdownFiles(path)));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push(path);
    }
  }
  return files;
}

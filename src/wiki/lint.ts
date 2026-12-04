import { execFile } from "node:child_process";
import type { Dirent } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { promisify } from "node:util";
import type * as z from "zod";
import { wikiPage } from "../schemas/wiki-page.ts";
import { wikiSource } from "../schemas/wiki-source.ts";
import { displayPath, type Finding } from "./findings.ts";
import { readFrontMatter } from "./front-matter.ts";
import { checkCommittedLinks, checkLinks, Outlines } from "./links.ts";

export type { Finding };

/** The PARA folders that hold pages. */
export const paraFolders = [
  "projects",
  "areas",
  "resources",
  "archives",
] as const;

const sourcesFolder = "raw";
const attachmentsFolder = "assets";

/** Wiki files outside the PARA folders whose links are checked. */
const linkedFiles = ["index.md", "log.md"];

/** Folders never searched for committed docs outside a git repo. */
const uncommittedFolders = [".git", "node_modules"];

/**
 * Checks the wiki at `root`: every page's and source's front matter, the
 * links and anchors in its pages, index and log, and the committed docs under
 * `repo` that link into it.
 */
export async function lintWiki(root: string, repo: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  const pages: string[] = [];
  for (const folder of paraFolders) {
    for (const file of await markdownFiles(join(root, folder))) {
      pages.push(file);
      findings.push(...(await checkFrontMatter(root, file, wikiPage)));
    }
  }
  const sources = await markdownFiles(join(root, sourcesFolder), [
    attachmentsFolder,
  ]);
  for (const file of sources) {
    findings.push(...(await checkFrontMatter(root, file, wikiSource)));
  }

  const outlines = new Outlines();
  const indexAndLog = await filesOnly(linkedFiles.map((n) => join(root, n)));
  for (const file of [...pages, ...indexAndLog]) {
    findings.push(...(await checkLinks(root, file, outlines)));
  }
  for (const file of await committedDocs(repo, root)) {
    findings.push(...(await checkCommittedLinks(root, file, outlines)));
  }
  return findings;
}

/**
 * The Markdown files under `repo`, outside the wiki at `root`, that git tracks
 * or would track. Outside a git repo, every Markdown file under `repo` apart
 * from those in `.git` and `node_modules`.
 */
async function committedDocs(repo: string, root: string): Promise<string[]> {
  let files: string[];
  try {
    const { stdout } = await promisify(execFile)(
      "git",
      [
        "ls-files",
        "-z",
        "--cached",
        "--others",
        "--exclude-standard",
        "--",
        "*.md",
      ],
      { cwd: repo, maxBuffer: 64 * 1024 * 1024 },
    );
    const listed = stdout.split("\0").filter(Boolean).sort();
    files = await filesOnly([...new Set(listed)].map((f) => join(repo, f)));
  } catch {
    files = await markdownFiles(repo, uncommittedFolders);
  }
  return files.filter((file) => {
    const inside = relative(root, file);
    return inside.startsWith("..") || isAbsolute(inside);
  });
}

/** The given paths that are files. */
async function filesOnly(paths: string[]): Promise<string[]> {
  const found: string[] = [];
  for (const path of paths) {
    try {
      if ((await stat(path)).isFile()) found.push(path);
    } catch {
      // Not there: nothing to check.
    }
  }
  return found;
}

async function checkFrontMatter(
  root: string,
  path: string,
  schema: z.ZodType,
): Promise<Finding[]> {
  const file = displayPath(root, path);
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
        files.push(...(await markdownFiles(path, skip)));
    } else if (entry.isFile() && entry.name.endsWith(".md")) {
      files.push(path);
    }
  }
  return files;
}

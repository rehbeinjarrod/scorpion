import { execFile } from "node:child_process";
import type { Dirent } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { promisify } from "node:util";
import type * as z from "zod";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { Outlines } from "../markdown/links.ts";
import { wikiPage } from "../schemas/wiki-page.ts";
import { wikiSource } from "../schemas/wiki-source.ts";
import { displayPath, type Finding } from "./findings.ts";
import { checkGrounding } from "./grounding.ts";
import { checkCommittedLinks, checkLinks } from "./links.ts";
import {
  checkStructure,
  indexFile,
  logFile,
  type Page,
  paraFolders,
  type Source,
} from "./structure.ts";

export type { Finding };

/** The wiki's sources folder, and the folder in it that holds attachments. */
export const sourcesFolder = "raw";
export const attachmentsFolder = "assets";

/** Folders never searched for committed docs outside a git repo. */
const uncommittedFolders = [".git", "node_modules"];

/**
 * Checks the wiki at `root`: every page's and source's front matter, the
 * links and anchors in its pages, index and log, the committed docs under
 * `repo` that link into it, the wiki's structure (see `checkStructure`), and
 * that each page's numbers, dates and quotations appear in its sources.
 */
export async function lintWiki(root: string, repo: string): Promise<Finding[]> {
  const findings: Finding[] = [];
  const pages: Page[] = [];
  for (const folder of paraFolders) {
    for (const path of await markdownFiles(join(root, folder))) {
      const checked = await checkFrontMatter(root, path, wikiPage);
      pages.push({ path, folder, frontMatter: checked.mapping });
      findings.push(...checked.findings);
    }
  }
  const sources: Source[] = [];
  for (const path of await markdownFiles(join(root, sourcesFolder), [
    attachmentsFolder,
  ])) {
    const checked = await checkFrontMatter(root, path, wikiSource);
    sources.push({ path, validFrontMatter: checked.findings.length === 0 });
    findings.push(...checked.findings);
  }

  const outlines = new Outlines();
  const index = join(root, indexFile);
  const log = join(root, logFile);
  const [indexText, logText] = await Promise.all([
    readIfFile(index),
    readIfFile(log),
  ]);
  for (const page of pages) {
    findings.push(...(await checkLinks(root, page.path, outlines)));
  }
  if (indexText !== undefined) {
    findings.push(...(await checkLinks(root, index, outlines, "index-line")));
  }
  if (logText !== undefined) {
    findings.push(...(await checkLinks(root, log, outlines)));
  }
  for (const file of await committedDocs(repo, root)) {
    findings.push(...(await checkCommittedLinks(root, file, outlines)));
  }
  findings.push(
    ...(await checkStructure({
      root,
      pages,
      sources,
      index: { path: index, text: indexText },
      log: { path: log, text: logText },
      outlines,
    })),
  );
  findings.push(...(await checkGrounding(root, pages)));
  return findings;
}

/** A file's text, or `undefined` when there is no file at `path`. */
async function readIfFile(path: string): Promise<string | undefined> {
  return (await filesOnly([path])).length > 0
    ? readFile(path, "utf8")
    : undefined;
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

/**
 * Checks a file's front matter against `schema`. Also returns the front
 * matter when it parses to a mapping, valid or not, for the structure rules.
 */
async function checkFrontMatter(
  root: string,
  path: string,
  schema: z.ZodType,
): Promise<{
  findings: Finding[];
  mapping: Record<string, unknown> | undefined;
}> {
  const file = displayPath(root, path);
  const frontMatter = readFrontMatter(await readFile(path, "utf8"));
  if (!frontMatter.ok) {
    return {
      findings: [frontMatterFinding(file, frontMatter.message)],
      mapping: undefined,
    };
  }
  const { data } = frontMatter;
  const mapping = isMapping(data) ? data : undefined;
  const result = schema.safeParse(data);
  if (result.success) return { findings: [], mapping };
  const findings = result.error.issues.flatMap((issue): Finding[] => {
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
  return { findings, mapping };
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

/** Whether a file operation failed because nothing is at its path. */
export function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

/** Lists Markdown files under `dir`, sorted, skipping the named subfolders. */
export async function markdownFiles(
  dir: string,
  skip: readonly string[] = [],
): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch (error) {
    if (isMissing(error)) return [];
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

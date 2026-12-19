import type { Dirent } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import type * as z from "zod";
import { listGitPaths } from "../git/run.ts";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { Outlines } from "../markdown/links.ts";
import { wikiPage } from "../schemas/wiki-page.ts";
import { wikiSource } from "../schemas/wiki-source.ts";
import { readClippings, sharedRuns } from "./copies.ts";
import { displayPath, type Finding } from "./findings.ts";
import { checkGrounding } from "./grounding.ts";
import { checkCommittedLinks, checkIndexLinks, checkLinks } from "./links.ts";
import {
  checkStructure,
  frontMatterPaths,
  indexFile,
  logFile,
  type Page,
  paraFolders,
  type Source,
} from "./structure.ts";

export type { Finding };

export const sourcesFolder = "raw";
export const attachmentsFolder = "assets";

const foldersSkippedOutsideGit = [".git", "node_modules"];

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
    findings.push(...(await checkIndexLinks(root, index, outlines)));
  }
  if (logText !== undefined) {
    findings.push(...(await checkLinks(root, log, outlines)));
  }
  const promotedFrom = clippingsByPromotedDoc(pages);
  for (const file of await committedDocs(repo, root)) {
    findings.push(...(await checkCommittedLinks(root, file, outlines)));
    const clippings = promotedFrom.get(file);
    if (clippings !== undefined)
      findings.push(...(await checkCommittedCopies(root, file, clippings)));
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

function clippingsByPromotedDoc(
  pages: readonly Page[],
): Map<string, Set<string>> {
  const byDoc = new Map<string, Set<string>>();
  for (const page of pages) {
    const raw = frontMatterPaths(page, "raw");
    for (const doc of frontMatterPaths(page, "promoted-to")) {
      const clippings = byDoc.get(doc) ?? new Set();
      for (const path of raw) clippings.add(path);
      byDoc.set(doc, clippings);
    }
  }
  return byDoc;
}

async function checkCommittedCopies(
  root: string,
  file: string,
  clippingPaths: ReadonlySet<string>,
): Promise<Finding[]> {
  const { clippings: readable } = await readClippings(root, [...clippingPaths]);
  const doc = displayPath(root, file);
  return sharedRuns(await readFile(file, "utf8"), readable).map(
    ({ clipping, run }) => ({
      rule: "committed-copy",
      file: doc,
      clipping,
      run,
      message: `Shares "${run}" with ${clipping} outside quotation marks; quote it beside its primary source or reword it`,
    }),
  );
}

async function readIfFile(path: string): Promise<string | undefined> {
  return (await filesOnly([path])).length > 0
    ? readFile(path, "utf8")
    : undefined;
}

async function committedDocs(repo: string, root: string): Promise<string[]> {
  const files = await listedByGit(repo);
  const docs =
    files === undefined
      ? await markdownFiles(repo, foldersSkippedOutsideGit)
      : await filesOnly(files.map((f) => join(repo, f)));
  return docs.filter((file) => {
    const inside = relative(root, file);
    return inside.startsWith("..") || isAbsolute(inside);
  });
}

async function listedByGit(repo: string): Promise<string[] | undefined> {
  try {
    const listed = await listGitPaths(
      repo,
      process.env,
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
      "--",
      "*.md",
    );
    return [...new Set(listed)].sort();
  } catch {
    return undefined;
  }
}

async function filesOnly(paths: string[]): Promise<string[]> {
  const found: string[] = [];
  for (const path of paths) {
    try {
      if ((await stat(path)).isFile()) found.push(path);
    } catch (error) {
      if (!isMissing(error) && !isUnderAFile(error)) throw error;
    }
  }
  return found;
}

function isUnderAFile(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOTDIR";
}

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

function frontMatterFinding(
  file: string,
  message: string,
  property = "",
): Finding {
  const finding: Finding = { rule: "front-matter", file, message };
  if (property) finding.property = property;
  return finding;
}

export function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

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

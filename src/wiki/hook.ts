import { lstat, readFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import * as z from "zod";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { displayPath, type Finding } from "./findings.ts";
import {
  attachmentsFolder,
  lintWiki,
  markdownFiles,
  sourcesFolder,
} from "./lint.ts";
import { readLog, waitingToBeClipped } from "./log.ts";
import { hasWiki, noWikiHookOutput } from "./presence.ts";
import { indexFile, logFile, paraFolders } from "./structure.ts";

export const hookModes = ["guard", "lint", "summary"] as const;

export type HookMode = (typeof hookModes)[number];

/**
 * A malformed field other than `tool_input` or `file_path` counts as missing:
 * an error would let the edit through, where the guard denies one it can't
 * work out.
 */
const hookInput = z.object({
  cwd: z.string().optional().catch(undefined),
  tool_input: z
    .object({
      file_path: z.string().optional(),
      content: z.string().optional().catch(undefined),
      old_string: z.string().optional().catch(undefined),
      new_string: z.string().optional().catch(undefined),
      replace_all: z.boolean().optional().catch(undefined),
    })
    .optional(),
});

type HookInput = z.infer<typeof hookInput>;

const archivesFolder = "archives";

const seeNewerLine = /^See newer: \[[^\]]+\]\([^)\s]+\)$/;

/** What a hook prints: an empty object changes nothing. */
type HookOutput = Record<string, unknown>;

const logHeadingCount = 5;

export class HookInputError extends Error {}

export async function runHook(
  mode: HookMode,
  stdin: string,
  wiki: string,
  repo: string,
): Promise<HookOutput> {
  if (!(await hasWiki(wiki))) {
    return noWikiHookOutput(mode, displayPath(repo, wiki));
  }
  const input = parseInput(stdin);
  switch (mode) {
    case "guard":
      return guard(input, wiki, repo);
    case "lint":
      return lintPage(input, wiki, repo);
    case "summary":
      return summary(wiki, repo);
  }
}

function parseInput(stdin: string): HookInput {
  let input: unknown;
  try {
    input = JSON.parse(stdin);
  } catch {
    throw new HookInputError("The hook's stdin isn't JSON");
  }
  const result = hookInput.safeParse(input);
  if (!result.success) {
    throw new HookInputError(
      `The hook's stdin isn't a hook's input:\n${z.prettifyError(result.error)}`,
    );
  }
  return result.data;
}

function toolFile(input: HookInput, repo: string): string | undefined {
  const path = input.tool_input?.file_path;
  return path ? resolve(input.cwd ?? repo, path) : undefined;
}

function inside(dir: string, file: string): string | undefined {
  const path = relative(dir, file);
  if (path === "" || path === ".." || path.startsWith(`..${sep}`)) {
    return undefined;
  }
  return isAbsolute(path) ? undefined : path;
}

async function guard(
  input: HookInput,
  wiki: string,
  repo: string,
): Promise<HookOutput> {
  const file = toolFile(input, repo);
  if (file === undefined) return {};
  if (inside(join(wiki, archivesFolder), file)) {
    return archiveGuard(input, wiki, file);
  }
  const path = inside(join(wiki, sourcesFolder), file);
  if (path === undefined) return {};
  if (!(await exists(file))) return {};
  const shown = displayPath(wiki, file);
  if (path.split(sep)[0] !== attachmentsFolder) {
    const uncaptured = (await lintWiki(wiki, repo)).some(
      (f) => f.rule === "uncaptured-source" && f.file === shown,
    );
    if (uncaptured) return {};
  }
  return deny(
    `${shown} is a captured source or attachment, and those never change. Capture a new source instead (see docs/research/AGENTS.md).`,
  );
}

async function archiveGuard(
  input: HookInput,
  wiki: string,
  file: string,
): Promise<HookOutput> {
  const before = await readIfFile(file);
  if (before === undefined) return {};
  const after = afterTool(input.tool_input ?? {}, before);
  if (
    after !== undefined &&
    withoutSeeNewer(after) === withoutSeeNewer(before)
  ) {
    return {};
  }
  return deny(
    `${displayPath(wiki, file)} is an archived page, a point-in-time record: nothing changes it except a "See newer: [Title](path.md)" line beneath its title. Move it out of the archive with \`npm run wiki -- move\` to change it (see docs/research/AGENTS.md).`,
  );
}

/**
 * The file's text once an Edit or Write has run, or `undefined` when the
 * tool input is neither, or is an Edit whose text isn't in the file. Like
 * the Edit tool, it replaces the first match unless `replace_all` is set;
 * the tool itself refuses an Edit whose text matches more than once.
 */
function afterTool(
  tool: NonNullable<HookInput["tool_input"]>,
  before: string,
): string | undefined {
  const { content, old_string: from, new_string: to } = tool;
  if (content !== undefined) return content;
  if (from === undefined || to === undefined || from === "") {
    return undefined;
  }
  if (!before.includes(from)) return undefined;
  return tool.replace_all
    ? before.split(from).join(to)
    : before.replace(from, () => to);
}

function withoutSeeNewer(text: string): string {
  const lines = text.split("\n");
  const body = bodyStart(lines);
  const title = lines.findIndex(
    (line, i) => i >= body && line.startsWith("# "),
  );
  if (title === -1) return text;
  let end = title + 1;
  while (lines[end] === "" || seeNewerLine.test(lines[end] ?? "")) end++;
  return [...lines.slice(0, title + 1), "", ...lines.slice(end)].join("\n");
}

function bodyStart(lines: readonly string[]): number {
  if (lines[0] !== "---") return 0;
  const close = lines.indexOf("---", 1);
  return close === -1 ? lines.length : close + 1;
}

function deny(reason: string): HookOutput {
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: reason,
    },
  };
}

async function lintPage(
  input: HookInput,
  wiki: string,
  repo: string,
): Promise<HookOutput> {
  const file = toolFile(input, repo);
  if (file === undefined || !isLintedFile(wiki, file)) return {};
  const path = displayPath(wiki, file);
  const findings = (await lintWiki(wiki, repo)).filter((f) => f.file === path);
  if (findings.length === 0) return {};
  return {
    // "block" only hands Claude the reason: the edit has already happened.
    decision: "block",
    reason: `Wiki lint found ${findings.length} problem${findings.length === 1 ? "" : "s"} in ${path}; fix ${findings.length === 1 ? "it" : "them"}:\n${findings.map((f) => `- ${describe(f)}`).join("\n")}`,
  };
}

function isLintedFile(wiki: string, file: string): boolean {
  const path = inside(wiki, file);
  if (path === undefined || !path.endsWith(".md")) return false;
  const [top, ...rest] = path.split(sep);
  if (rest.length === 0) return top === indexFile || top === logFile;
  return paraFolders.some((folder) => folder === top);
}

function describe(finding: Finding): string {
  const at =
    "line" in finding
      ? ` (line ${finding.line})`
      : "property" in finding
        ? ` (${finding.property})`
        : "";
  return `${finding.rule}${at}: ${finding.message}`;
}

async function summary(wiki: string, repo: string): Promise<HookOutput> {
  const findings = await lintWiki(wiki, repo);
  const files = (rule: Finding["rule"]) =>
    findings.filter((f) => f.rule === rule).map((f) => f.file);
  const awaitingIngest = files("uningested-source");
  const awaitingCapture = files("uncaptured-source");

  const statuses = await pageStatuses(wiki);
  const count = (status: string) => statuses.filter((s) => s === status).length;

  const log = readLog((await readIfFile(join(wiki, logFile))) ?? "");
  const headings = log.map((entry) => entry.heading).slice(-logHeadingCount);

  const clipped = await capturedClippingUrls(wiki, new Set(awaitingCapture));
  const awaitingClip = [
    ...new Set(log.map(waitingToBeClipped).filter((url) => url !== undefined)),
  ].filter((url) => !clipped.has(url));

  const shown = displayPath(repo, wiki);
  const lines = [
    `Research wiki at ${shown}:`,
    "Use the wiki's skills for any work in it: wiki-capture registers a source, such as a report, a clipping, pasted text or a URL, and says how a background research agent hands its report over, so open it before starting one; wiki-ingest compiles a captured source into pages, or lists the sources awaiting ingest; wiki-query answers a question from those pages; wiki-lint checks the wiki's health; wiki-review runs the weekly review; wiki-promote restates a finding in the committed docs.",
    ...listing("Sources awaiting ingest", awaitingIngest),
    ...(awaitingCapture.length > 0
      ? listing("Sources awaiting capture", awaitingCapture)
      : []),
    ...(awaitingClip.length > 0
      ? listing("URLs waiting to be clipped", awaitingClip)
      : []),
    `Drafts: ${count("draft")}`,
    `Disputed: ${count("disputed")}`,
    ...listing("Latest log entries", headings),
  ];
  return {
    hookSpecificOutput: {
      hookEventName: "SessionStart",
      additionalContext: lines.join("\n"),
    },
  };
}

function listing(title: string, items: string[]): string[] {
  return items.length === 0
    ? [`${title}: none`]
    : [`${title}: ${items.length}`, ...items.map((item) => `- ${item}`)];
}

async function capturedClippingUrls(
  wiki: string,
  uncaptured: Set<string>,
): Promise<Set<string>> {
  const urls = new Set<string>();
  for (const path of await markdownFiles(join(wiki, sourcesFolder))) {
    if (uncaptured.has(displayPath(wiki, path))) continue;
    const { type, url } = await frontMatterOf(path);
    if (type === "clipping" && typeof url === "string") urls.add(url);
  }
  return urls;
}

async function pageStatuses(wiki: string): Promise<unknown[]> {
  const statuses: unknown[] = [];
  for (const folder of paraFolders) {
    for (const path of await markdownFiles(join(wiki, folder))) {
      statuses.push((await frontMatterOf(path)).status);
    }
  }
  return statuses;
}

async function frontMatterOf(path: string): Promise<Record<string, unknown>> {
  const frontMatter = readFrontMatter(await readFile(path, "utf8"));
  return frontMatter.ok && isMapping(frontMatter.data) ? frontMatter.data : {};
}

async function readIfFile(path: string): Promise<string | undefined> {
  return readFile(path, "utf8").catch(() => undefined);
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

import { lstat, readFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { displayPath, type Finding } from "./findings.ts";
import { readFrontMatter } from "./front-matter.ts";
import {
  attachmentsFolder,
  lintWiki,
  markdownFiles,
  sourcesFolder,
} from "./lint.ts";
import { readLog, waitingToBeClipped } from "./log.ts";
import { hasWiki, noWikiHookOutput } from "./presence.ts";
import { indexFile, logFile, paraFolders } from "./structure.ts";

/** The hook modes, one per Claude Code hook the repo wires up. */
export const hookModes = ["guard", "lint", "summary"] as const;

export type HookMode = (typeof hookModes)[number];

/** The fields of a hook's stdin JSON that the modes read. */
type HookInput = {
  cwd?: unknown;
  tool_input?: { file_path?: unknown };
};

/** What a hook prints: an empty object changes nothing. */
type HookOutput = Record<string, unknown>;

/** How many log headings the session-start summary shows. */
const logHeadingCount = 5;

export class HookInputError extends Error {}

/**
 * Runs a hook mode against the wiki at `wiki`, given the hook's stdin. When
 * there is no wiki (see `hasWiki`) every mode changes nothing, without
 * reading its input, and only the summary says so.
 */
export async function runHook(
  mode: HookMode,
  stdin: string,
  wiki: string,
  repo: string,
): Promise<HookOutput> {
  // scripts/wiki.ts makes the same check before loading this library.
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
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    throw new HookInputError("The hook's stdin isn't a JSON object");
  }
  return input as HookInput;
}

/** The absolute path of the file an Edit or Write names, if it names one. */
function toolFile(input: HookInput, repo: string): string | undefined {
  const path = input.tool_input?.file_path;
  if (typeof path !== "string" || path === "") return undefined;
  const base = typeof input.cwd === "string" ? input.cwd : repo;
  return resolve(base, path);
}

/** The path of `file` from `dir`, or `undefined` when it's outside `dir`. */
function inside(dir: string, file: string): string | undefined {
  const path = relative(dir, file);
  if (path === "" || path === ".." || path.startsWith(`..${sep}`)) {
    return undefined;
  }
  return isAbsolute(path) ? undefined : path;
}

/**
 * PreToolUse: denies an Edit or Write to a file in the sources folder that
 * already exists, unless lint reports it as an uncaptured source, so capture
 * can complete it. A source is locked once it counts as captured, and
 * attachments always are.
 */
async function guard(
  input: HookInput,
  wiki: string,
  repo: string,
): Promise<HookOutput> {
  const file = toolFile(input, repo);
  const sources = join(wiki, sourcesFolder);
  const path = file === undefined ? undefined : inside(sources, file);
  if (file === undefined || path === undefined) return {};
  if (!(await exists(file))) return {};
  if (path.split(sep)[0] !== attachmentsFolder) {
    const shown = displayPath(wiki, file);
    const uncaptured = (await lintWiki(wiki, repo)).some(
      (f) => f.rule === "uncaptured-source" && f.file === shown,
    );
    if (uncaptured) return {};
  }
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
      permissionDecisionReason: `${displayPath(wiki, file)} is a captured source or attachment, and those never change. Capture a new source instead (see docs/research/AGENTS.md).`,
    },
  };
}

/**
 * PostToolUse: lints the wiki and returns the findings in the page, index or
 * log that was just edited or written.
 */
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

/** Whether `file` is a page in a PARA folder, or the index or log. */
function isLintedFile(wiki: string, file: string): boolean {
  const path = inside(wiki, file);
  if (path === undefined || !path.endsWith(".md")) return false;
  const [top, ...rest] = path.split(sep);
  if (rest.length === 0) return top === indexFile || top === logFile;
  return paraFolders.some((folder) => folder === top);
}

function describe(finding: Finding): string {
  const at = finding.line === undefined ? "" : ` (line ${finding.line})`;
  return `${finding.rule}${at}: ${finding.message}`;
}

/**
 * SessionStart: the sources awaiting ingest (and capture), the URLs waiting
 * to be clipped, the draft and disputed page counts, and the last log
 * headings.
 */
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

  const lines = [
    `Research wiki at ${displayPath(repo, wiki)}:`,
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

/**
 * The `url` of every clipping in the sources folder that counts as captured,
 * which is any not in `uncaptured`, given as lint displays it.
 */
async function capturedClippingUrls(
  wiki: string,
  uncaptured: Set<string>,
): Promise<Set<string>> {
  const urls = new Set<string>();
  for (const path of await markdownFiles(join(wiki, sourcesFolder))) {
    if (uncaptured.has(displayPath(wiki, path))) continue;
    const frontMatter = readFrontMatter(await readFile(path, "utf8"));
    if (!frontMatter.ok) continue;
    const data = frontMatter.data as { type?: unknown; url?: unknown } | null;
    if (data?.type === "clipping" && typeof data.url === "string") {
      urls.add(data.url);
    }
  }
  return urls;
}

/** The `status` of every page whose front matter has one. */
async function pageStatuses(wiki: string): Promise<string[]> {
  const statuses: string[] = [];
  for (const folder of paraFolders) {
    for (const path of await markdownFiles(join(wiki, folder))) {
      const frontMatter = readFrontMatter(await readFile(path, "utf8"));
      if (!frontMatter.ok) continue;
      const status = (frontMatter.data as { status?: unknown } | null)?.status;
      if (typeof status === "string") statuses.push(status);
    }
  }
  return statuses;
}

async function readIfFile(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch {
    return undefined;
  }
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

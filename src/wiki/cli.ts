import { readFile, stat } from "node:fs/promises";
import { relative, resolve, sep } from "node:path";
import { parseArgs } from "node:util";
import { isMapping, readFrontMatter } from "../markdown/front-matter.ts";
import { isoDate } from "../schemas/common.ts";
import { readClippings, sharedRuns } from "./copies.ts";
import { displayPath, type Finding } from "./findings.ts";
import { fixWiki } from "./fix.ts";
import { HookInputError, type HookMode, hookModes, runHook } from "./hook.ts";
import { lintWiki } from "./lint.ts";
import { applyMove, MoveError, planMove } from "./move.ts";
import { defaultWikiPath } from "./presence.ts";
import { reviewWiki } from "./review.ts";
import { frontMatterPaths, type ParaFolder, paraFolders } from "./structure.ts";

export type WikiInput = {
  args: readonly string[];
  cwd: string;
  stdin?: string;
};

export type WikiOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: wiki <command> [options]

Commands:
  lint [<file>] [--wiki <dir>] [--fix]
                        Check the research wiki. Prints JSON findings and
                        exits 1 when there are any. Given a file, a path
                        from the wiki root or the working folder, such as a
                        page or a committed doc, reports only that file's
                        findings. With --fix, first adds
                        missing index lines and repoints broken links that
                        have exactly one match, then prints what it fixed
                        and what remains.
  move <page> <folder> [--wiki <dir>] [--apply] [--date <YYYY-MM-DD>]
                        Move a page into another PARA folder (projects,
                        areas, resources or archives). Prints, as JSON, every
                        file and link the move changes, and changes nothing
                        until given --apply. The page is a path from the wiki
                        root or the working folder. --date is the archive
                        date and log date; it defaults to today.
  copies <page> [--wiki <dir>]
                        Compare a draft, read on stdin, with every clipping in
                        the page's raw. Prints, as JSON, each run of five or
                        more words the two share in the same order, outside
                        quotation marks and blockquotes, and exits 1 when
                        there is any. Case, punctuation and sentence breaks
                        don't end a run, but in the draft either edge of an
                        inline link's label or an image's description does.
                        Their targets are never counted as words. The page is a path from the wiki
                        root or the working folder.
  review [--wiki <dir>] [--date <YYYY-MM-DD>]
                        List what the weekly review settles, as JSON: draft
                        pages with the unwatched ingests since their last
                        review, which a rejection undoes,
                        disputed pages outside the archive, every project's
                        objective, and each area's last ingest or filed query
                        that no review rejected, stale from 90 days.
                        Changes nothing. --date defaults to today.
  hook <guard|lint|summary> [--wiki <dir>]
                        Run as a Claude Code hook: read the hook's JSON on
                        stdin and print hook-shaped JSON. guard (PreToolUse)
                        denies an Edit or Write to a captured source, an
                        existing attachment, or an archived page beyond its
                        "See newer" lines; lint (PostToolUse) returns the
                        findings in an edited page, index or log; summary
                        (SessionStart) names the wiki's skills, and lists
                        sources awaiting ingest, draft and disputed counts
                        and the latest five log entries.
                        Each prints {} when there is no research wiki, and
                        exits 1, never 2, on bad input.
`;

export async function runWiki(input: WikiInput): Promise<WikiOutput> {
  if (input.args.includes("--help"))
    return { exitCode: 0, stdout: usage, stderr: "" };
  const [command, ...rest] = input.args;
  switch (command) {
    case "lint":
      return lint(rest, input.cwd);
    case "move":
      return move(rest, input.cwd);
    case "copies":
      return copies(rest, input.cwd, input.stdin ?? "");
    case "review":
      return review(rest, input.cwd);
    case "hook":
      return hook(rest, input.cwd, input.stdin ?? "");
    default:
      return { exitCode: 2, stdout: "", stderr: usage };
  }
}

async function lint(args: string[], cwd: string): Promise<WikiOutput> {
  let wiki: string;
  let fix: boolean;
  let fileArg: string | undefined;
  try {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        wiki: { type: "string", default: defaultWikiPath },
        fix: { type: "boolean", default: false },
      },
    });
    if (positionals.length > 1) throw new Error("lint takes at most one file");
    wiki = resolve(cwd, values.wiki);
    fix = values.fix;
    fileArg = positionals[0];
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, stdout: "", stderr: `${reason}\n\n${usage}` };
  }
  if (!(await isDirectory(wiki))) {
    return {
      exitCode: 0,
      stdout: "",
      stderr: `No research wiki at ${wiki}; nothing to lint.\n`,
    };
  }
  let onlyFile: string | undefined;
  if (fileArg !== undefined) {
    const fromWiki = resolve(wiki, fileArg);
    const file = (await isFile(fromWiki)) ? fromWiki : resolve(cwd, fileArg);
    if (!(await isFile(file))) {
      return {
        exitCode: 2,
        stdout: "",
        stderr: `No file at ${fileArg}\n\n${usage}`,
      };
    }
    onlyFile = displayPath(wiki, file);
  }
  const lintFindings = async () => {
    const all = await lintWiki(wiki, cwd);
    return onlyFile === undefined
      ? all
      : all.filter((f) => f.file === onlyFile);
  };
  let findings = await lintFindings();
  let report: { fixed?: Finding[]; findings: Finding[] } = { findings };
  if (fix) {
    const fixed = await fixWiki(wiki, findings);
    if (fixed.length > 0) findings = await lintFindings();
    report = { fixed, findings };
  }
  return {
    exitCode: findings.length > 0 ? 1 : 0,
    stdout: `${JSON.stringify(report, null, 2)}\n`,
    stderr: "",
  };
}

async function move(args: string[], cwd: string): Promise<WikiOutput> {
  let wiki: string;
  let page: string;
  let folder: ParaFolder;
  let apply: boolean;
  let date: string;
  try {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        wiki: { type: "string", default: defaultWikiPath },
        apply: { type: "boolean", default: false },
        date: { type: "string", default: today() },
      },
    });
    const [pageArg, folderArg, ...extra] = positionals;
    if (pageArg === undefined || folderArg === undefined || extra.length > 0) {
      throw new Error("move takes a page and a folder");
    }
    const para = paraFolders.find((f) => f === folderArg.replace(/\/$/, ""));
    if (para === undefined) {
      throw new Error(
        `"${folderArg}" isn't a PARA folder: give projects, areas, resources or archives`,
      );
    }
    if (!isoDate.safeParse(values.date).success) {
      throw new Error(`--date must be a date written YYYY-MM-DD`);
    }
    wiki = resolve(cwd, values.wiki);
    folder = para;
    apply = values.apply;
    date = values.date;
    page = await pagePath(wiki, cwd, pageArg);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, stdout: "", stderr: `${reason}\n\n${usage}` };
  }
  if (!(await isDirectory(wiki))) {
    return {
      exitCode: 1,
      stdout: "",
      stderr: `No research wiki at ${wiki}; nothing to move.\n`,
    };
  }
  try {
    const plan = await planMove(wiki, page, folder, date);
    if (apply) await applyMove(plan);
    const report = {
      applied: apply,
      from: plan.from,
      to: plan.to,
      files: plan.files,
    };
    return {
      exitCode: 0,
      stdout: `${JSON.stringify(report, null, 2)}\n`,
      stderr: "",
    };
  } catch (error) {
    if (!(error instanceof MoveError)) throw error;
    return { exitCode: 1, stdout: "", stderr: `${error.message}\n` };
  }
}

async function copies(
  args: string[],
  cwd: string,
  stdin: string,
): Promise<WikiOutput> {
  let wiki: string;
  let pageArg: string;
  try {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: { wiki: { type: "string", default: defaultWikiPath } },
    });
    const [first, ...extra] = positionals;
    if (first === undefined || extra.length > 0) {
      throw new Error("copies takes one page");
    }
    if (stdin.trim() === "") throw new Error("Give the draft on stdin");
    wiki = resolve(cwd, values.wiki);
    pageArg = first;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, stdout: "", stderr: `${reason}\n\n${usage}` };
  }
  const page = await pagePath(wiki, cwd, pageArg);
  if (!(await isFile(page))) {
    return { exitCode: 2, stdout: "", stderr: `No page at ${pageArg}\n` };
  }
  const text = await readFile(page, "utf8");
  const read = readFrontMatter(text);
  const frontMatter = read.ok && isMapping(read.data) ? read.data : undefined;
  const { clippings, missing } = await readClippings(
    wiki,
    frontMatterPaths({ path: page, frontMatter }, "raw"),
  );
  if (missing.length > 0) {
    return {
      exitCode: 2,
      stdout: "",
      stderr: `The page cites ${missing[0]}, which isn't there, so the draft can't be checked against it\n`,
    };
  }
  if (clippings.length === 0) {
    return {
      exitCode: 2,
      stdout: "",
      stderr: `${pageArg} lists no clipping in raw, so there is nothing to compare the draft with\n`,
    };
  }
  const found = sharedRuns(stdin, clippings);
  return {
    exitCode: found.length > 0 ? 1 : 0,
    stdout: `${JSON.stringify({ copies: found }, null, 2)}\n`,
    stderr: "",
  };
}

async function review(args: string[], cwd: string): Promise<WikiOutput> {
  let wiki: string;
  let date: string;
  try {
    const { values } = parseArgs({
      args,
      options: {
        wiki: { type: "string", default: defaultWikiPath },
        date: { type: "string", default: today() },
      },
    });
    if (!isoDate.safeParse(values.date).success) {
      throw new Error(`--date must be a date written YYYY-MM-DD`);
    }
    wiki = resolve(cwd, values.wiki);
    date = values.date;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { exitCode: 2, stdout: "", stderr: `${reason}\n\n${usage}` };
  }
  if (!(await isDirectory(wiki))) {
    return {
      exitCode: 0,
      stdout: "",
      stderr: `No research wiki at ${wiki}; nothing to review.\n`,
    };
  }
  const report = await reviewWiki(wiki, date);
  return {
    exitCode: 0,
    stdout: `${JSON.stringify(report, null, 2)}\n`,
    stderr: "",
  };
}

/**
 * Runs a hook mode. Errors exit 1, never 2: Claude Code reads exit 2 from a
 * PreToolUse hook as a block, and a broken hook shouldn't block every edit.
 */
async function hook(
  args: string[],
  cwd: string,
  stdin: string,
): Promise<WikiOutput> {
  let wiki: string;
  let mode: HookMode;
  try {
    const { values, positionals } = parseArgs({
      args,
      allowPositionals: true,
      options: { wiki: { type: "string", default: defaultWikiPath } },
    });
    const [modeArg, ...extra] = positionals;
    const found = hookModes.find((m) => m === modeArg);
    if (found === undefined || extra.length > 0) {
      throw new Error(`hook takes one mode: ${hookModes.join(", ")}`);
    }
    wiki = resolve(cwd, values.wiki);
    mode = found;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { exitCode: 1, stdout: "", stderr: `${reason}\n\n${usage}` };
  }
  try {
    const output = await runHook(mode, stdin, wiki, cwd);
    return { exitCode: 0, stdout: `${JSON.stringify(output)}\n`, stderr: "" };
  } catch (error) {
    if (!(error instanceof HookInputError)) throw error;
    return { exitCode: 1, stdout: "", stderr: `${error.message}\n` };
  }
}

async function pagePath(wiki: string, cwd: string, page: string) {
  const fromWiki = resolve(wiki, page);
  if (await isFile(fromWiki)) return fromWiki;
  const fromCwd = resolve(cwd, page);
  const inside = relative(wiki, fromCwd);
  return (await isFile(fromCwd)) && !inside.startsWith(`..${sep}`)
    ? fromCwd
    : fromWiki;
}

function today(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function isDirectory(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

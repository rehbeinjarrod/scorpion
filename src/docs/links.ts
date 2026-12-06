import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
import {
  checkLink,
  describeLinkProblem,
  displayPath,
  type LinkFinding,
  Outlines,
  resolveLink,
} from "../markdown/links.ts";

const execFileAsync = promisify(execFile);

/** Room for a listing of every path in a large repo. */
const maxBuffer = 64 * 1024 * 1024;

/** The research wiki, local only but for its rules file. */
const researchFolder = "docs/research/";
/** The research wiki's rules file, which git tracks. */
const researchRulesFile = "docs/research/AGENTS.md";

export type Finding = LinkFinding & {
  /** Path from the repo root, with forward slashes. */
  file: string;
  /** The line the link is on, counted from 1. */
  line: number;
  /** The link's URL as written. */
  link: string;
};

/** Git failed, e.g. the folder isn't in a git repo. */
export class GitError extends Error {}

/**
 * Checks every relative link in every Markdown file git tracks under `root`,
 * leaving out research-wiki content but keeping its rules file. A link must
 * reach a file, or a folder holding one, that git doesn't ignore, so it
 * resolves in every clone. An anchor into a Markdown file must match a
 * heading's GitHub slug, and Obsidian must resolve it to the same heading.
 * External URLs aren't fetched. `env` is the environment git runs in.
 */
export async function checkDocLinks(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<Finding[]> {
  const tracked = await gitFiles(root, env, "--cached");
  const present = new Set([
    ...tracked,
    ...(await gitFiles(root, env, "--others", "--exclude-standard")),
  ]);
  // Every folder holding such a file, the repo root ("") among them.
  for (const path of [...present]) {
    for (
      let at = path.lastIndexOf("/");
      at !== -1;
      at = path.lastIndexOf("/", at - 1)
    ) {
      present.add(path.slice(0, at));
    }
  }
  present.add("");

  const docs = tracked
    .filter((path) => path.endsWith(".md"))
    .filter(
      (path) => !path.startsWith(researchFolder) || path === researchRulesFile,
    )
    .sort();
  const outlines = new Outlines();
  const findings: Finding[] = [];
  for (const doc of docs) {
    const file = resolve(root, doc);
    for (const { url, line } of (await outlines.get(file)).links) {
      const at = { file: doc, line, link: url };
      const link = resolveLink(file, url);
      if (link === undefined) continue;
      if (link !== "malformed") {
        const target = displayPath(root, link.target);
        if (!present.has(target)) {
          findings.push({
            rule: "relative-link",
            ...at,
            message: `No file at ${target} that git tracks or would track`,
          });
          continue;
        }
      }
      const problem = await checkLink(file, url, outlines);
      if (problem !== undefined)
        findings.push({ ...at, ...describeLinkProblem(root, problem) });
    }
  }
  return findings;
}

/** The paths `git ls-files` lists with `options`, from `root`. */
async function gitFiles(
  root: string,
  env: NodeJS.ProcessEnv,
  ...options: string[]
): Promise<string[]> {
  const args = ["ls-files", "-z", ...options];
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd: root,
      env,
      maxBuffer,
    });
    return stdout.split("\0").filter(Boolean);
  } catch (error) {
    const stderr =
      (error as { stderr?: string }).stderr?.trim() || String(error);
    throw new GitError(`git ${args.join(" ")} failed: ${stderr}`);
  }
}

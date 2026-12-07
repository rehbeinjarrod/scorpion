import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/** Room for a listing of every path in a large repo. */
const maxBuffer = 64 * 1024 * 1024;

/** The research wiki, local only but for its rules file. */
export const researchFolder = "docs/research/";

/** The research wiki's rules file, which git tracks. */
const researchRulesFile = "docs/research/AGENTS.md";

/** A repo's files as git sees them, as paths from the root. */
export type RepoFiles = {
  /** The files git tracks, sorted, less any deleted but not yet staged. */
  tracked: string[];
  /**
   * Those, and every folder holding one, the root (`""`) among them: what a
   * doc may point at.
   */
  targets: ReadonlySet<string>;
  /**
   * The committed docs: every tracked Markdown file, leaving out research-wiki
   * content but keeping its rules file.
   */
  docs: string[];
};

/** Git failed, e.g. the folder isn't in a git repo. */
export class GitError extends Error {}

/** Lists the files under `root`. `env` is the environment git runs in. */
export async function listFiles(
  root: string,
  env: NodeJS.ProcessEnv,
): Promise<RepoFiles> {
  const deleted = new Set(await gitFiles(root, env, "--deleted"));
  const tracked = (await gitFiles(root, env, "--cached"))
    .filter((path) => !deleted.has(path))
    .sort();
  const targets = new Set(tracked);
  // Every folder holding such a file, the repo root ("") among them.
  for (const path of tracked) {
    for (
      let at = path.lastIndexOf("/");
      at !== -1;
      at = path.lastIndexOf("/", at - 1)
    ) {
      targets.add(path.slice(0, at));
    }
  }
  targets.add("");
  const docs = tracked.filter(
    (path) =>
      /\.md$/i.test(path) &&
      (!path.startsWith(researchFolder) || path === researchRulesFile),
  );
  return { tracked, targets, docs };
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
    throw new GitError(`git ${args.join(" ")} failed: ${reason(error)}`);
  }
}

/** Why git failed: what it wrote to stderr, or the error when that's empty. */
function reason(error: unknown): string {
  const stderr =
    error instanceof Error && "stderr" in error ? error.stderr : undefined;
  return (typeof stderr === "string" && stderr.trim()) || String(error);
}

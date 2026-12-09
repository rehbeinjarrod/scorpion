import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

const maxGitOutputBytes = 64 * 1024 * 1024;

export class GitError extends Error {}

export async function runGit(
  cwd: string,
  env: NodeJS.ProcessEnv,
  ...args: string[]
): Promise<string> {
  try {
    const { stdout } = await execFileAsync("git", args, {
      cwd,
      env,
      maxBuffer: maxGitOutputBytes,
    });
    return stdout;
  } catch (error) {
    throw new GitError(`git ${args.join(" ")} failed: ${reason(error)}`);
  }
}

export async function listGitPaths(
  cwd: string,
  env: NodeJS.ProcessEnv,
  ...args: [subcommand: string, unquotedPaths: "-z", ...options: string[]]
): Promise<string[]> {
  return (await runGit(cwd, env, ...args)).split("\0").filter(Boolean);
}

function reason(error: unknown): string {
  const stderr =
    error instanceof Error && "stderr" in error ? error.stderr : undefined;
  return (typeof stderr === "string" && stderr.trim()) || String(error);
}

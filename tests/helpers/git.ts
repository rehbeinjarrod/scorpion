import { execFileSync } from "node:child_process";

/**
 * The environment without any `GIT_*` variable a calling git hook exported,
 * such as `pre-push` running `npm run check`, so git reaches the folder it
 * runs in rather than the repo the hook belongs to. `extra` is added on top.
 */
export function cleanEnv(
  extra: Record<string, string> = {},
): NodeJS.ProcessEnv {
  return {
    ...Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")),
    ),
    ...extra,
  };
}

/** Runs git in `cwd` with `cleanEnv()`, returning its stdout. */
export function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", args, {
    cwd,
    env: cleanEnv(),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

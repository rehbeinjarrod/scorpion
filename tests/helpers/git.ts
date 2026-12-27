import { execFileSync } from "node:child_process";

/**
 * The environment without any `GIT_*` variable a calling git hook exported,
 * such as `pre-push` running `npm run check`, so git reaches the folder it
 * runs in rather than the repo the hook belongs to.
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

export function nestedTestRunEnv(
  extra: Record<string, string> = {},
): NodeJS.ProcessEnv {
  const { NODE_TEST_CONTEXT, ...env } = cleanEnv(extra);
  return env;
}

const noBackgroundMaintenance = ["-c", "maintenance.auto=false"];

export function git(cwd: string, ...args: string[]): string {
  return execFileSync("git", [...noBackgroundMaintenance, ...args], {
    cwd,
    env: cleanEnv(),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  });
}

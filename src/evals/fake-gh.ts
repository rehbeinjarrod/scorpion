import { appendFile, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { GitError, runGit } from "../git/run.ts";
import { isMissing } from "./files.ts";
import { fakeGh } from "./inputs.ts";
import { type EvalsOutput, refuse } from "./output.ts";

export const originFolder = `${fakeGh.to}/origin.git`;

export async function ignoreFakeGh(workspace: string): Promise<void> {
  await writeFile(join(workspace, fakeGh.to, ".gitignore"), "*\n");
}

function shellQuoted(text: string): string {
  return `'${text.replaceAll("'", `'\\''`)}'`;
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch (error) {
    if (isMissing(error)) return false;
    throw error;
  }
}

export async function addFakeGh(
  workspace: string,
  env: NodeJS.ProcessEnv,
): Promise<EvalsOutput> {
  if (!(await isFile(join(workspace, fakeGh.to, "gh"))))
    return refuse(
      `${workspace}: has no ${fakeGh.to}/gh: its case doesn't declare ${fakeGh.from} in its inputs:, or evals scaffold didn't lay it`,
    );
  const origin = join(workspace, originFolder);
  try {
    await runGit(workspace, env, "rev-parse", "--verify", "--quiet", "main");
    const remotes = await runGit(workspace, env, "remote");
    if (remotes.split("\n").includes("origin"))
      return refuse(`${workspace}: already has an origin remote`);
    await runGit(
      workspace,
      env,
      "init",
      "--quiet",
      "--bare",
      "--initial-branch=main",
      origin,
    );
    await runGit(workspace, env, "remote", "add", "origin", origin);
    await runGit(workspace, env, "push", "--quiet", "origin", "main");
    await runGit(
      workspace,
      env,
      "branch",
      "--quiet",
      "--set-upstream-to=origin/main",
      "main",
    );
  } catch (error) {
    if (!(error instanceof GitError)) throw error;
    return refuse(error.message);
  }
  const bin = shellQuoted(join(workspace, fakeGh.to));
  await appendFile(
    join(env.HOME ?? homedir(), ".bashrc"),
    `export PATH=${bin}:"$PATH"\n`,
  );
  return { exitCode: 0, stdout: "", stderr: "" };
}

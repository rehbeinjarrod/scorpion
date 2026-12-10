import { evalState, ledgerPath } from "./check.ts";
import { workspaceFiles } from "./workspace.ts";

export type EvalsInput = {
  args: readonly string[];
  repoRoot: string;
  childEnv?: NodeJS.ProcessEnv;
};

export type EvalsOutput = {
  exitCode: number;
  stdout: string;
  stderr: string;
};

const usage = `Usage: evals <command>

An eval case is a folder evals/cases/<skill>/<case> holding a case.yaml or a
prompt.md. Its hash covers its own folder, its skill's folder
.claude/skills/<skill>, every file the scaffold copies (${workspaceFiles.map((f) => f.path).join(", ")}),
the generated eval plugin's manifest and hooks, the model and judge model
pinned in ${ledgerPath}, and the claude CLI version pinned in package.json.
A case tagged trigger also hashes every skill's description. Only files git
sees count: tracked ones, and untracked ones not ignored. A case is stale
when its entry in ${ledgerPath} records another hash, or no result.

Commands:
  check   Fail on a case with no entry in ${ledgerPath}, an entry with no
          case, or a bad tag: a story: tag not story:<n><part>, a spec: tag
          naming no ledger in docs/specs, or story tags without exactly one
          spec: tag. Also fails when the ledger, package.json's CLI pin, a
          case file or .claude/settings.json can't be read. Lists stale
          cases without failing. Prints JSON findings and stale cases, and
          exits 1 when there are any findings. A step of check.
  stale   List the stale cases, each with its current hash, as JSON. Exits
          0; exits 2 when the inputs can't be read, saying why.
`;

export async function runEvals(input: EvalsInput): Promise<EvalsOutput> {
  if (input.args.includes("--help"))
    return { exitCode: 0, stdout: usage, stderr: "" };
  const [command, ...rest] = input.args;
  if (rest.length > 0) return { exitCode: 2, stdout: "", stderr: usage };
  switch (command) {
    case "check":
      return check(input.repoRoot, input.childEnv ?? process.env);
    case "stale":
      return stale(input.repoRoot, input.childEnv ?? process.env);
    default:
      return { exitCode: 2, stdout: "", stderr: usage };
  }
}

async function check(
  repoRoot: string,
  env: NodeJS.ProcessEnv,
): Promise<EvalsOutput> {
  const state = await evalState(repoRoot, env);
  const { findings } = state;
  const stale = state.readable ? state.stale : [];
  return {
    exitCode: findings.length > 0 ? 1 : 0,
    stdout: `${JSON.stringify({ findings, stale }, null, 2)}\n`,
    stderr: "",
  };
}

async function stale(
  repoRoot: string,
  env: NodeJS.ProcessEnv,
): Promise<EvalsOutput> {
  const state = await evalState(repoRoot, env);
  if (!state.readable) {
    const reasons = state.findings.map((f) => `${f.path}: ${f.message}\n`);
    return { exitCode: 2, stdout: "", stderr: reasons.join("") };
  }
  return {
    exitCode: 0,
    stdout: `${JSON.stringify({ stale: state.stale }, null, 2)}\n`,
    stderr: "",
  };
}

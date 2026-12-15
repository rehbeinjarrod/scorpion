import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmod, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { evalPluginFolder, pluginCasesFolder } from "../src/evals/plugin.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const workflowPath = join(repoRoot, ".github", "workflows", "evals.yml");

type Step = {
  name?: string;
  uses?: string;
  if?: string;
  run?: string;
  env?: Record<string, string>;
  with?: Record<string, unknown>;
};

type Job = {
  if?: string;
  environment?: unknown;
  env?: unknown;
  permissions?: Record<string, string>;
  steps: Step[];
};

type Workflow = {
  on: Record<string, { inputs?: Record<string, Record<string, unknown>> }>;
  env?: unknown;
  defaults?: { run?: { shell?: string } };
  permissions?: unknown;
  concurrency?: unknown;
  jobs: Record<string, Job>;
};

async function readWorkflow(): Promise<Workflow> {
  return parse(await readFile(workflowPath, "utf8"));
}

async function onlyJob(): Promise<Job> {
  const { jobs } = await readWorkflow();
  const [job, ...others] = Object.values(jobs);
  assert.equal(others.length, 0);
  assert.ok(job);
  return job;
}

async function stepRunning(command: RegExp): Promise<Step> {
  const steps = (await onlyJob()).steps.filter((s) =>
    command.test(s.run ?? ""),
  );
  assert.equal(steps.length, 1, String(command));
  const [step] = steps;
  assert.ok(step);
  return step;
}

function expression(body: string): string {
  return `\${{ ${body} }}`;
}

const evalsStep = () => stepRunning(/npm run evals -- run/);
const ledgerStep = () => stepRunning(/gh pr create/);

async function uploadOf(artifact: string): Promise<Step> {
  const step = (await onlyJob()).steps.find(
    (s) =>
      s.uses?.startsWith("actions/upload-artifact@") &&
      s.with?.name === artifact,
  );
  assert.ok(step, artifact);
  return step;
}

/** Runs a step's script as GitHub does under `shell: bash`. */
function runScript(
  script: string,
  cwd: string,
  env: Record<string, string>,
): { status: number | null; stderr: string } {
  const result = spawnSync(
    "bash",
    ["--noprofile", "--norc", "-eo", "pipefail", "-c", script],
    { cwd, env: cleanEnv(env), encoding: "utf8" },
  );
  return { status: result.status, stderr: result.stderr };
}

async function fakeBin(
  name: string,
  exitCodes: Record<string, number> = {},
): Promise<string> {
  const bin = await makeTempFolder(`evals-workflow-${name}`);
  const exits = Object.entries(exitCodes)
    .map(
      ([command, code]) => `if [ "$1" = ${command} ]; then exit ${code}; fi\n`,
    )
    .join("");
  await writeFile(
    join(bin, name),
    `#!/bin/sh
for arg in "$@"; do printf '[%s]' "$arg" >> "$0.log"; done
echo >> "$0.log"
${exits}`,
  );
  await chmod(join(bin, name), 0o755);
  return bin;
}

async function logOf(bin: string, name: string): Promise<string[]> {
  const log = await readFile(join(bin, `${name}.log`), "utf8").catch(() => "");
  return log.split("\n").filter(Boolean);
}

describe("the evals workflow", () => {
  test("starts only by hand, running the stale cases unless told a case glob or all, and the no-skill arm only when asked", async () => {
    const { on } = await readWorkflow();
    assert.deepEqual(Object.keys(on), ["workflow_dispatch"]);
    const inputs = on.workflow_dispatch?.inputs ?? {};
    assert.deepEqual(Object.keys(inputs).sort(), [
      "case",
      "no_skill_arm",
      "runs",
      "scope",
    ]);
    assert.equal(inputs.scope?.type, "choice");
    assert.deepEqual(inputs.scope?.options, ["stale", "case", "all"]);
    assert.equal(inputs.scope?.default, "stale");
    assert.equal(inputs.case?.type, "string");
    assert.equal(inputs.case?.default, "");
    assert.equal(inputs.no_skill_arm?.type, "boolean");
    assert.equal(inputs.no_skill_arm?.default, false);
  });

  test("takes runs as a number input, 1 by default", async () => {
    const inputs = (await readWorkflow()).on.workflow_dispatch?.inputs ?? {};
    assert.equal(inputs.runs?.type, "number");
    assert.equal(inputs.runs?.default, 1);
  });

  test("has one job, in the evals environment, that runs only from main in this repo", async () => {
    const workflow = await readWorkflow();
    const job = await onlyJob();
    assert.equal(job.environment, "evals");
    assert.equal(
      job.if,
      "github.ref == 'refs/heads/main' && github.repository == 'rehbeinjarrod/scorpion'",
    );
    assert.deepEqual(workflow.permissions, { contents: "read" });
    assert.deepEqual(job.permissions, {
      contents: "write",
      "pull-requests": "write",
    });
    // A group would keep one pending run, so a second start would drop a queued paid run.
    assert.equal(workflow.concurrency, undefined);
    assert.equal(workflow.defaults?.run?.shell, "bash");
  });

  test("sets no ANTHROPIC_API_KEY, gives the subscription token from the environment secret to the evals run step alone, and leaves no write token in .git/config", async () => {
    const text = await readFile(workflowPath, "utf8");
    const workflow = await readWorkflow();
    const job = await onlyJob();
    assert.equal(workflow.env, undefined);
    assert.equal(job.env, undefined);
    for (const step of job.steps)
      assert.ok(!("ANTHROPIC_API_KEY" in (step.env ?? {})), step.run);
    const withSecrets = job.steps.filter((s) =>
      JSON.stringify(s).includes("secrets."),
    );
    assert.deepEqual(withSecrets, [await evalsStep()]);
    assert.equal(
      (await evalsStep()).env?.CLAUDE_CODE_OAUTH_TOKEN,
      expression("secrets.CLAUDE_CODE_OAUTH_TOKEN"),
    );
    assert.equal(text.match(/secrets\./g)?.length, 1);
    const checkout = job.steps.find((s) =>
      s.uses?.startsWith("actions/checkout@"),
    );
    assert.equal(checkout?.with?.["persist-credentials"], false);
  });

  test("installs bubblewrap and socat and the packages, on Node 24, before running the cases", async () => {
    const steps = (await onlyJob()).steps;
    const setup = steps.find((s) => s.uses?.startsWith("actions/setup-node@"));
    assert.equal(setup?.with?.["node-version"], "24");
    const runs = steps.flatMap((s) => (s.run ? [s.run] : []));
    const install = runs.findIndex((r) =>
      /apt-get install --yes bubblewrap socat/.test(r),
    );
    const ci = runs.indexOf("npm ci");
    const evals = runs.findIndex((r) => /npm run evals -- run/.test(r));
    assert.ok(install >= 0 && install < ci && ci < evals, runs.join("\n---\n"));
  });

  test("checks that a user namespace starts inside bwrap before running the cases, and lifts the AppArmor restrictions on it only when one can't", async () => {
    const step = await stepRunning(/\bbwrap\b/);
    const runs = (await onlyJob()).steps.flatMap((s) => (s.run ? [s.run] : []));
    const install = runs.findIndex((r) => /apt-get install/.test(r));
    const at = runs.indexOf(step.run ?? "");
    const evals = runs.findIndex((r) => /npm run evals -- run/.test(r));
    assert.ok(install < at && at < evals, runs.join("\n---\n"));
    const lift = [
      "[sysctl][-w][kernel.apparmor_restrict_unprivileged_userns=0]",
      "[apparmor_parser][-R][/etc/apparmor.d/bwrap-userns-restrict]",
    ];
    const scenarios: {
      bwrap: string;
      sudoExits?: Record<string, number>;
      exitCode: number;
      sudoCalls: string[];
      probes: number;
    }[] = [
      { bwrap: "exit 0", exitCode: 0, sudoCalls: [], probes: 1 },
      {
        bwrap: '[ -e "$(dirname "$0")/sudo.log" ] || exit 1',
        exitCode: 0,
        sudoCalls: lift,
        probes: 2,
      },
      { bwrap: "exit 1", exitCode: 1, sudoCalls: lift, probes: 2 },
      {
        bwrap: "exit 1",
        sudoExits: { apparmor_parser: 1 },
        exitCode: 1,
        sudoCalls: lift,
        probes: 2,
      },
    ];
    for (const { bwrap, sudoExits, exitCode, sudoCalls, probes } of scenarios) {
      const bin = await fakeBin("sudo", sudoExits);
      await writeFile(
        join(bin, "bwrap"),
        `#!/bin/sh
for arg in "$@"; do printf '[%s]' "$arg" >> "$0.log"; done
echo >> "$0.log"
${bwrap}
`,
      );
      await chmod(join(bin, "bwrap"), 0o755);
      const result = runScript(step.run ?? "", bin, {
        PATH: `${bin}:${process.env.PATH}`,
      });
      assert.equal(result.status === 0 ? 0 : 1, exitCode, bwrap);
      assert.deepEqual(await logOf(bin, "sudo"), sudoCalls, bwrap);
      const probed = await logOf(bin, "bwrap");
      assert.equal(probed.length, probes, bwrap);
      for (const args of probed) {
        assert.match(args, /\[--proc\]\[\/proc\]/, bwrap);
        assert.match(
          args,
          /\[--\]\[unshare\]\[--user\]\[--map-root-user\]\[true\]$/,
          bwrap,
        );
      }
    }
  });

  test("passes the chosen scope and case glob to evals run, and --no-skill-arm only when asked", async () => {
    const step = await evalsStep();
    assert.deepEqual(
      Object.fromEntries(
        Object.entries(step.env ?? {}).filter(
          ([key]) => key !== "CLAUDE_CODE_OAUTH_TOKEN",
        ),
      ),
      {
        SCOPE: expression("inputs.scope"),
        CASE: expression("inputs.case"),
        NO_SKILL_ARM: expression("inputs.no_skill_arm"),
        RUNS: expression("inputs.runs"),
      },
    );
    const cases: [Record<string, string>, string][] = [
      [{ SCOPE: "stale", CASE: "", NO_SKILL_ARM: "false" }, "[--stale]"],
      [
        { SCOPE: "stale", CASE: "wiki-*/*", NO_SKILL_ARM: "false" },
        "[--stale][--case][wiki-*/*]",
      ],
      [
        { SCOPE: "case", CASE: "canary/*", NO_SKILL_ARM: "false" },
        "[--case][canary/*]",
      ],
      [
        { SCOPE: "all", CASE: "", NO_SKILL_ARM: "true" },
        "[--all][--no-skill-arm]",
      ],
      [
        { SCOPE: "case", CASE: "a b; rm -rf /", NO_SKILL_ARM: "false" },
        "[--case][a b; rm -rf /]",
      ],
    ];
    for (const [inputs, args] of cases) {
      const bin = await fakeBin("npm");
      const result = runScript(step.run ?? "", bin, {
        RUNS: "1",
        ...inputs,
        PATH: `${bin}:${process.env.PATH}`,
      });
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(await logOf(bin, "npm"), [
        `[run][evals][--][run]${args}`,
      ]);
    }
  });

  test("passes --runs and --no-record to evals run when runs isn't 1, and neither when it is", async () => {
    const step = await evalsStep();
    assert.equal(step.env?.RUNS, expression("inputs.runs"));
    for (const [runs, args] of [
      ["5", "[--case][wiki-*/*][--runs][5][--no-record]"],
      ["1", "[--case][wiki-*/*]"],
    ] as const) {
      const bin = await fakeBin("npm");
      const result = runScript(step.run ?? "", bin, {
        SCOPE: "case",
        CASE: "wiki-*/*",
        NO_SKILL_ARM: "false",
        RUNS: runs,
        PATH: `${bin}:${process.env.PATH}`,
      });
      assert.equal(result.status, 0, result.stderr);
      assert.deepEqual(await logOf(bin, "npm"), [
        `[run][evals][--][run]${args}`,
      ]);
    }
  });

  test("fails when evals run exits non-zero, and then still lands whatever the run recorded", async () => {
    const step = await evalsStep();
    for (const code of ["1", "2"]) {
      const bin = await fakeBin("npm", { run: Number(code) });
      const result = runScript(step.run ?? "", bin, {
        SCOPE: "stale",
        CASE: "",
        NO_SKILL_ARM: "false",
        RUNS: "1",
        PATH: `${bin}:${process.env.PATH}`,
      });
      assert.equal(result.status, Number(code));
    }
    const steps = (await onlyJob()).steps;
    const ledger = await ledgerStep();
    const at = (s: Step) => steps.findIndex((t) => t.run === s.run);
    assert.ok(at(ledger) > at(step));
    assert.equal(ledger.if, expression("!cancelled()"));
    const upload = await uploadOf("evals-ledger");
    assert.equal(upload.if, expression("!cancelled()"));
    assert.equal(upload.with?.path, "evals/ledger.json");
  });

  test("keeps the eval result files as an artifact, whether or not the run passed", async () => {
    const upload = await uploadOf("evals-results");
    assert.equal(upload.if, expression("!cancelled()"));
    assert.equal(
      upload.with?.path,
      `${evalPluginFolder}/${pluginCasesFolder}/results/`,
    );
    const { steps } = await onlyJob();
    const evals = await evalsStep();
    assert.ok(
      steps.findIndex((s) => s.name === upload.name) >
        steps.findIndex((s) => s.run === evals.run),
    );
  });

  test("commits the ledger update to a branch of its own and opens a PR for it to main", async () => {
    const step = await ledgerStep();
    assert.deepEqual(step.env, { GH_TOKEN: expression("github.token") });
    const { clone, remote, bin } = await ledgerRepo();
    await writeFile(join(clone, "evals/ledger.json"), '{"cases":{"a":1}}\n');
    await writeFile(join(clone, "stray.txt"), "left by a case\n");
    const result = runScript(step.run ?? "", clone, runnerEnv(bin));
    assert.equal(result.status, 0, result.stderr);
    const branch = "evals-ledger-42";
    assert.equal(
      git(remote, "show", `${branch}:evals/ledger.json`),
      '{"cases":{"a":1}}\n',
    );
    assert.equal(
      git(remote, "diff", "--name-only", `main..${branch}`),
      "evals/ledger.json\n",
    );
    assert.match(
      git(remote, "log", "-1", "--format=%an <%ae>%n%s", branch),
      /^github-actions\[bot\] <41898282\+github-actions\[bot\]@users\.noreply\.github\.com>\n.*42/,
    );
    const [setup, call, ...more] = await logOf(bin, "gh");
    assert.equal(setup, "[auth][setup-git]");
    assert.deepEqual(more, []);
    assert.match(call ?? "", /^\[pr\]\[create\]/);
    assert.match(call ?? "", /\[--base\]\[main\]/);
    assert.match(call ?? "", new RegExp(`\\[--head\\]\\[${branch}\\]`));
    assert.match(
      call ?? "",
      /https:\/\/github\.com\/owner\/repo\/actions\/runs\/42/,
    );
  });

  test("pushes nothing and opens no PR when the run left the ledger unchanged", async () => {
    const step = await ledgerStep();
    const { clone, remote, bin } = await ledgerRepo();
    const result = runScript(step.run ?? "", clone, runnerEnv(bin));
    assert.equal(result.status, 0, result.stderr);
    assert.equal(git(remote, "branch", "--list", "evals-ledger-*"), "");
    assert.deepEqual(await logOf(bin, "gh"), []);
  });

  test("fails when the push or the PR fails", async () => {
    const step = await ledgerStep();
    const unpushed = await ledgerRepo();
    git(
      unpushed.clone,
      "remote",
      "set-url",
      "origin",
      join(unpushed.remote, "gone"),
    );
    await writeFile(
      join(unpushed.clone, "evals/ledger.json"),
      '{"cases":{"a":1}}\n',
    );
    const push = runScript(
      step.run ?? "",
      unpushed.clone,
      runnerEnv(unpushed.bin),
    );
    assert.notEqual(push.status, 0);
    assert.deepEqual(await logOf(unpushed.bin, "gh"), ["[auth][setup-git]"]);

    const { clone, bin } = await ledgerRepo({ pr: 1 });
    await writeFile(join(clone, "evals/ledger.json"), '{"cases":{"a":1}}\n');
    const pr = runScript(step.run ?? "", clone, runnerEnv(bin));
    assert.equal(pr.status, 1);
  });
});

function runnerEnv(bin: string): Record<string, string> {
  return {
    GITHUB_RUN_ID: "42",
    GITHUB_SERVER_URL: "https://github.com",
    GITHUB_REPOSITORY: "owner/repo",
    PATH: `${bin}:${process.env.PATH}`,
  };
}

async function ledgerRepo(ghExitCodes: Record<string, number> = {}): Promise<{
  clone: string;
  remote: string;
  bin: string;
}> {
  const remote = await makeTempFolder("evals-workflow-remote");
  git(remote, "init", "--quiet", "--bare", "--initial-branch=main");
  const clone = await makeTempFolder("evals-workflow-clone");
  git(clone, "init", "--quiet", "--initial-branch=main");
  await mkdir(join(clone, "evals"));
  await writeFile(join(clone, "evals/ledger.json"), '{"cases":{}}\n');
  git(clone, "add", ".");
  git(
    clone,
    "-c",
    "user.name=Someone",
    "-c",
    "user.email=someone@example.com",
    "commit",
    "--quiet",
    "-m",
    "Start",
  );
  git(clone, "remote", "add", "origin", remote);
  git(clone, "push", "--quiet", "origin", "main");
  return { clone, remote, bin: await fakeBin("gh", ghExitCodes) };
}

describe("evals rehash in CI", () => {
  test("no workflow runs evals rehash", async () => {
    const folder = join(repoRoot, ".github", "workflows");
    for (const name of await readdir(folder))
      assert.doesNotMatch(
        await readFile(join(folder, name), "utf8"),
        /\brehash\b/,
        name,
      );
  });
});

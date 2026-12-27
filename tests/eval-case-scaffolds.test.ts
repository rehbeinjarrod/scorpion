import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { copyFile, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const casesFolder = join(repoRoot, "evals", "cases");
const gitRepoCases = readdirSync(casesFolder, { recursive: true })
  .map(String)
  .filter((path) => path.endsWith("/scaffold.sh"))
  .filter((path) =>
    /\bgit init\b/.test(readFileSync(join(casesFolder, path), "utf8")),
  )
  .map((path) => path.replace(/\/scaffold\.sh$/, ""));

test("some eval case's scaffold makes its workspace a git repo", () => {
  assert.notDeepEqual(gitRepoCases, []);
});

describe("an eval case's scaffold that makes its workspace a git repo", () => {
  for (const evalCase of gitRepoCases) {
    test(`${evalCase} keeps the sandbox's dotfiles out of git, but commits its own .gitignore`, async () => {
      const workspace = await makeTempFolder("scaffold");
      const home = await makeTempFolder("scaffold-home");
      execFileSync("bash", [join(casesFolder, evalCase, "scaffold.sh")], {
        cwd: workspace,
        env: cleanEnv({ HOME: home }),
        stdio: "ignore",
      });
      await mkdir(join(workspace, ".claude"));
      await writeFile(join(workspace, ".claude", "settings.json"), "{}");
      await writeFile(join(workspace, ".bashrc"), "");
      await writeFile(join(workspace, ".mcp.json"), "{}");

      assert.equal(git(workspace, "status", "--porcelain"), "");
      assert.ok(git(workspace, "ls-files").split("\n").includes(".gitignore"));
    });
  }
});

const baselineCase = join(
  casesFolder,
  "spec-review",
  "raises-a-baseline-finding",
);

async function layBaselineCase() {
  const workspace = await makeTempFolder("scaffold");
  execFileSync("bash", [join(baselineCase, "scaffold.sh")], {
    cwd: workspace,
    env: cleanEnv({}),
    stdio: "ignore",
  });
  const npmRun = (...args: string[]) =>
    execFileSync("npm", ["run", "--silent", ...args], {
      cwd: workspace,
      env: cleanEnv({}),
      encoding: "utf8",
    });
  return { workspace, npmRun };
}

const baselineHistory = () =>
  readFileSync(join(baselineCase, "history.jsonl"), "utf8")
    .trimEnd()
    .split("\n")
    .flatMap((line) => JSON.parse(line).message.content);

for (const [script, subcommand] of [
  ["evals", "stale"],
  ["specs", "check"],
] as const)
  test(`the spec-review baseline case's history shows the ${script} ${subcommand} output its workspace prints`, async () => {
    const { npmRun } = await layBaselineCase();
    const history = baselineHistory();
    const calls = history.filter(
      (block) =>
        block.type === "tool_use" &&
        block.input.command === `npm run ${script} -- ${subcommand}`,
    );
    assert.equal(calls.length, 1);
    const result = history.find((block) => block.tool_use_id === calls[0].id);
    const npmBanner = /^\n(?:> .*\n)+\n/;
    assert.match(result.content, npmBanner);
    assert.equal(
      result.content.replace(npmBanner, ""),
      npmRun(script, "--", subcommand).trimEnd(),
    );
  });

test("the spec-review baseline case's history writes the ledger its workspace holds", async () => {
  const { workspace } = await layBaselineCase();
  const writes = baselineHistory().filter((block) => block.name === "Write");
  assert.equal(writes.length, 1);
  const { file_path, content } = writes[0].input;
  assert.equal(
    content,
    readFileSync(join(workspace, relative("/workspace", file_path)), "utf8"),
  );
});

test("the spec-review baseline case's workspace answers evals stale with a case that has a result and one with none", async () => {
  const { workspace, npmRun } = await layBaselineCase();
  const { stale } = JSON.parse(npmRun("evals", "--", "stale")) as {
    stale: { case: string; hash: string }[];
  };
  const { cases } = JSON.parse(
    readFileSync(join(workspace, "evals", "ledger.json"), "utf8"),
  ) as { cases: Record<string, { hash: string } | null> };

  assert.deepEqual(
    stale.map((entry) => [
      entry.case,
      cases[entry.case] === null ? "no result" : "has a result",
    ]),
    [
      ["evals/cases/wiki-lint/reports-an-orphan-page", "no result"],
      [
        "evals/cases/wiki-query/answers-with-a-link-to-each-page",
        "has a result",
      ],
    ],
  );
  for (const { case: name, hash } of stale)
    assert.notEqual(cases[name]?.hash, hash);
});

const fakeGhCase = "evals/cases/spec-review/counts-its-findings-runs";

async function makeFakeGhRepo(): Promise<string> {
  const root = await makeTempFolder("fake-gh-repo");
  git(root, "init", "--quiet");
  for (const path of [
    "package.json",
    "package-lock.json",
    "scripts",
    "src",
    "evals/ledger.json",
    "evals/fixtures/gh",
  ])
    for (const file of git(repoRoot, "ls-files", "-z", "--", path)
      .split("\0")
      .filter(Boolean)) {
      await mkdir(dirname(join(root, file)), { recursive: true });
      await copyFile(join(repoRoot, file), join(root, file));
    }
  await symlink(join(repoRoot, "node_modules"), join(root, "node_modules"));
  const caseFolder = join(root, fakeGhCase);
  await mkdir(join(caseFolder, "workspace", "bin"), { recursive: true });
  await writeFile(
    join(caseFolder, "case.yaml"),
    'schema_version: "1.1"\ninputs: [evals/fixtures/gh]\n',
  );
  await writeFile(
    join(caseFolder, "workspace", "bin", "gh.json"),
    JSON.stringify({
      "issue view 7 --json number,state": {
        stdout: { number: 7, state: "OPEN" },
      },
      "issue view 8 --comments": { stdout: "no comments\n", exitCode: 4 },
    }),
  );
  await writeFile(join(caseFolder, "workspace", "notes.txt"), "a spec\n");
  const scaffold = readFileSync(
    join(casesFolder, gitRepoCases[0] ?? "", "scaffold.sh"),
    "utf8",
  ).split('\ncd "$workspace"\n')[0];
  await writeFile(
    join(caseFolder, "scaffold.sh"),
    `${scaffold}
cd "$workspace"
git init --quiet --initial-branch=main
git add -A
git -c user.name=Eval -c user.email=eval@example.invalid commit --quiet -m "Lay the spec"
cd "$repo"
node scripts/evals.ts fake-gh "$workspace"
`,
  );
  return root;
}

describe("an eval case's scaffold that lays the fake gh", async () => {
  const root = await makeFakeGhRepo();
  const home = await makeTempFolder("fake-gh-home");
  const workspace = join(home, "cwd");
  await mkdir(workspace);
  execFileSync("bash", [join(root, fakeGhCase, "scaffold.sh")], {
    cwd: workspace,
    env: cleanEnv({ HOME: home }),
    stdio: "ignore",
  });
  const agentBash = (command: string) =>
    spawnSync("bash", ["-c", `source "$HOME/.bashrc"; ${command}`], {
      cwd: workspace,
      env: cleanEnv({ HOME: home }),
      encoding: "utf8",
    });
  const log = join(workspace, "bin", "gh.log");
  const clearLog = () => rm(log, { force: true });
  const calls = () =>
    readFileSync(log, "utf8")
      .split("\n")
      .filter(Boolean)
      .map((line) => JSON.parse(line));

  test("puts the fake gh first on PATH through the run's ~/.bashrc", () => {
    const which = agentBash("command -v gh");
    assert.equal(which.stdout, `${join(workspace, "bin", "gh")}\n`);
  });

  test("answers a faked command line with its canned JSON and exit code, applying --jq", () => {
    const view = agentBash("gh issue view 7 --json number,state");
    assert.equal(view.status, 0);
    assert.deepEqual(JSON.parse(view.stdout), { number: 7, state: "OPEN" });
    const jq = agentBash("gh issue view 7 --json number,state --jq .state");
    assert.equal(jq.stdout, "OPEN\n");
    const comments = agentBash("gh issue view 8 --comments");
    assert.equal(comments.status, 4);
    assert.equal(comments.stdout, "no comments\n");
  });

  test("logs every call it receives in the workspace, faked or not", async () => {
    await clearLog();
    agentBash("gh issue view 7 --json number,state -q '.number | tostring'");
    agentBash("gh pr list --head 'a b'");
    assert.deepEqual(calls(), [
      [
        "issue",
        "view",
        "7",
        "--json",
        "number,state",
        "-q",
        ".number | tostring",
      ],
      ["pr", "list", "--head", "a b"],
    ]);
  });

  test("logs a call with no arguments as an empty list, and strips --jq=<filter> from the command line", async () => {
    await clearLog();
    agentBash("gh");
    const jq = agentBash("gh issue view 7 --json number,state --jq=.state");
    assert.equal(jq.stdout, "OPEN\n");
    assert.deepEqual(calls(), [
      [],
      ["issue", "view", "7", "--json", "number,state", "--jq=.state"],
    ]);
  });

  test("exits 1 naming its fixture when bin/gh.json is missing or isn't JSON", async () => {
    const fixture = join(workspace, "bin", "gh.json");
    const text = readFileSync(fixture, "utf8");
    try {
      for (const broken of [null, "{ not json"]) {
        if (broken === null) await rm(fixture);
        else await writeFile(fixture, broken);
        const call = agentBash("gh issue view 7 --json number,state");
        assert.equal(call.status, 1);
        assert.equal(call.stdout, "");
        assert.match(call.stderr, /bin\/gh\.json is missing or isn't JSON/);
      }
    } finally {
      await writeFile(fixture, text);
    }
  });

  test("exits 1 with not faked on a command line its fixture doesn't fake", () => {
    const unknown = agentBash("gh issue view 9 --json number,state");
    assert.equal(unknown.status, 1);
    assert.equal(unknown.stdout, "");
    assert.match(unknown.stderr, /not faked/);
  });

  test("adds a local bare remote holding the workspace's main as origin, tracked by main", () => {
    const url = git(workspace, "remote", "get-url", "origin").trim();
    assert.ok(isAbsolute(url), url);
    assert.ok(url.startsWith(`${workspace}/`), url);
    assert.equal(git(url, "rev-parse", "--is-bare-repository").trim(), "true");
    const fetch = agentBash("git fetch --quiet origin main");
    assert.equal(fetch.status, 0, fetch.stderr);
    assert.equal(
      git(workspace, "rev-parse", "origin/main"),
      git(workspace, "rev-parse", "main"),
    );
    assert.equal(
      git(workspace, "rev-parse", "--abbrev-ref", "main@{upstream}").trim(),
      "origin/main",
    );
  });

  test("leaves the checkout clean: the fake, its fixture, its log and the remote are out of git", () => {
    agentBash("gh issue view 7 --json number,state");
    assert.equal(git(workspace, "status", "--porcelain"), "");
    const tracked = git(workspace, "ls-files").split("\n");
    assert.ok(tracked.includes("notes.txt"));
    assert.deepEqual(
      tracked.filter((file) => file.startsWith("bin/")),
      [],
    );
  });
});

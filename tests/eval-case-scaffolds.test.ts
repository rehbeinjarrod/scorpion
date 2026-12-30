import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { copyFile, mkdir, rm, symlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { type LedgerRow, storyLedger } from "../src/schemas/ledger.ts";
import { runSpecs } from "../src/specs/cli.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { copyOfLaidCase } from "./helpers/laid-case.ts";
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

describe("an eval case's scaffold that makes its workspace a git repo", {
  concurrency: 3,
}, () => {
  for (const evalCase of gitRepoCases) {
    test(`${evalCase} keeps the sandbox's dotfiles out of git, but commits its own .gitignore`, async () => {
      const workspace = await copyOfLaidCase(`evals/cases/${evalCase}`);
      const laid = git(workspace, "status", "--porcelain");
      assert.equal(
        laid !== "",
        existsSync(join(casesFolder, evalCase, "uncommitted")),
        laid,
      );
      await mkdir(join(workspace, ".claude"));
      await writeFile(join(workspace, ".claude", "settings.json"), "{}");
      await writeFile(join(workspace, ".bashrc"), "");
      await writeFile(join(workspace, ".mcp.json"), "{}");

      assert.equal(git(workspace, "status", "--porcelain"), laid);
      assert.ok(git(workspace, "ls-files").split("\n").includes(".gitignore"));
    });
  }
});

const baselineCase = "evals/cases/spec-review/raises-a-baseline-finding";

async function layBaselineCase() {
  const workspace = await copyOfLaidCase(baselineCase);
  const npmRun = (...args: string[]) =>
    execFileSync("npm", ["run", "--silent", ...args], {
      cwd: workspace,
      env: cleanEnv({}),
      encoding: "utf8",
    });
  return { workspace, npmRun };
}

for (const [script, subcommand] of [
  ["evals", "stale"],
  ["specs", "check"],
] as const)
  test(`the spec-review baseline case's history shows the ${script} ${subcommand} output its workspace prints`, async () => {
    const { npmRun } = await layBaselineCase();
    const history = historyOf(baselineCase);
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

const finishedReportsCase =
  "evals/cases/spec-review/takes-the-finished-reports-as-they-stand";

const historyOf = (evalCase: string) =>
  readFileSync(join(repoRoot, evalCase, "history.jsonl"), "utf8")
    .trimEnd()
    .split("\n")
    .flatMap((line) => JSON.parse(line).message.content);

const jsonBlocksIn = (report: string) =>
  [...report.matchAll(/^```json\n([\s\S]*?)\n```$/gm)].map(([, json = ""]) =>
    JSON.parse(json),
  );

const pinnedIn = async (workspace: string, ledger: string) =>
  runSpecs({
    args: ["pinned", ledger],
    repoRoot: workspace,
    childEnv: cleanEnv(),
    tempFolder: await makeTempFolder("scaffolds-pinned"),
  });

for (const evalCase of [baselineCase, finishedReportsCase])
  test(`${evalCase}'s history has a coverage report holding the rows of the ledger its workspace holds, and the JSON specs pinned prints for it`, async () => {
    const workspace = await copyOfLaidCase(evalCase);
    if (!existsSync(join(workspace, ".git"))) {
      git(workspace, "init", "--quiet");
      git(workspace, "config", "user.name", "Eval");
      git(workspace, "config", "user.email", "eval@example.invalid");
      await writeFile(join(workspace, ".gitignore"), "node_modules\n");
      git(workspace, "add", "-A");
      git(workspace, "commit", "--quiet", "-m", "Lay the case");
    }
    const history = historyOf(evalCase);
    const call = history.find(
      (block) =>
        block.name === "Agent" && /Coverage/.test(block.input.description),
    );
    const report: string = history.find(
      (block) => block.tool_use_id === call.id,
    ).content[0].text;
    const [rows, proof] = jsonBlocksIn(report);

    const ledger =
      "docs/specs/link-checker-reports-broken-and-suspect-links.ledger.json";
    assert.deepEqual(
      rows,
      JSON.parse(readFileSync(join(workspace, ledger), "utf8")).rows,
    );
    const pinned = await pinnedIn(workspace, ledger);
    assert.equal(pinned.exitCode, 0);
    assert.deepEqual(JSON.parse(pinned.stdout), proof);
  });

const outcomeCases = [
  "opens-a-sub-issue-for-each-subsection-and-axis",
  "hands-on-why-a-row-changed-class",
  "lands-the-spec-in-one-closure-pr",
  "leaves-a-rejected-adr-out-of-the-open-closure-pr",
  "skips-what-the-operator-already-decided",
  "splits-a-group-too-large-for-one-sub-issue",
].map((name) => `evals/cases/spec-review/${name}`);

describe("a spec-review case that starts from finished reports", {
  concurrency: 4,
}, () => {
  for (const evalCase of outcomeCases)
    test(`${evalCase}'s history matches its workspace: the spec, the sub-issues, the ledger's changed rows and its proof`, async () => {
      const workspace = await copyOfLaidCase(evalCase);
      const history = historyOf(evalCase);
      const resultOf = (matches: (block: { input?: object }) => boolean) => {
        const call = history.find(
          (block) => block.type === "tool_use" && matches(block),
        );
        return history.find((block) => block.tool_use_id === call.id).content;
      };
      const ran = (command: string) =>
        resultOf((block) => JSON.stringify(block.input).includes(command));
      const faked = JSON.parse(
        readFileSync(join(workspace, "bin", "gh.json"), "utf8"),
      );
      assert.deepEqual(
        JSON.parse(ran("gh issue view 7 ")),
        faked["issue view 7 --json number,title,body,state,url"].stdout,
      );
      assert.deepEqual(
        ran("issues/7/sub_issues")
          .split("\n")
          .map((line: string) => JSON.parse(line)),
        faked["api --paginate repos/{owner}/{repo}/issues/7/sub_issues"].stdout,
      );

      const report: string = ran("Coverage review of #7")[0].text;
      const blocks = jsonBlocksIn(report);
      const proof = blocks.at(-1);
      const changed: LedgerRow[] = blocks.length > 1 ? blocks[0] : [];
      const ledger =
        "docs/specs/link-checker-reports-the-links-that-need-a-look.ledger.json";
      const { rows } = storyLedger.parse(
        JSON.parse(readFileSync(join(workspace, ledger), "utf8")),
      );
      const onMain: LedgerRow[] = git(workspace, "ls-files", ledger)
        ? JSON.parse(git(workspace, "show", `HEAD:${ledger}`)).rows
        : changed;
      const nameOf = (row: LedgerRow) => `${row.story}${row.part ?? ""}`;
      const changedByName = new Map(changed.map((row) => [nameOf(row), row]));
      assert.deepEqual(
        rows,
        onMain.map((row) => changedByName.get(nameOf(row)) ?? row),
      );

      const pinned = await pinnedIn(workspace, ledger);
      assert.deepEqual(JSON.parse(pinned.stdout), proof);
    });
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
      "pr *": { stdout: "a pr command\n" },
      "pr create *": { stdout: "https://example.invalid/pull/9\n" },
      "pr create --draft": { stdout: "a draft\n" },
      "pr view *": { stdout: { number: 9, state: "OPEN" }, exitCode: 3 },
      "issue comment *": { stdout: "" },
      "api *": { stdout: {} },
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
    agentBash("gh run list");
    assert.deepEqual(calls(), [
      {
        args: [
          "issue",
          "view",
          "7",
          "--json",
          "number,state",
          "-q",
          ".number | tostring",
        ],
      },
      { args: ["pr", "list", "--head", "a b"] },
      { args: ["run", "list"] },
    ]);
  });

  test("logs a call with no arguments as an empty list, and strips --jq=<filter> from the command line", async () => {
    await clearLog();
    agentBash("gh");
    const jq = agentBash("gh issue view 7 --json number,state --jq=.state");
    assert.equal(jq.stdout, "OPEN\n");
    assert.deepEqual(calls(), [
      { args: [] },
      { args: ["issue", "view", "7", "--json", "number,state", "--jq=.state"] },
    ]);
  });

  test("answers a command line by its opening words, whatever words follow, applying --jq and the exit code", () => {
    const create = agentBash(
      `gh pr create --title "Count the agent's findings" --body $'Closes #7.\n\n* a "quoted" line'`,
    );
    assert.equal(create.status, 0, create.stderr);
    assert.equal(create.stdout, "https://example.invalid/pull/9\n");
    assert.equal(agentBash("gh pr create").stdout, create.stdout);
    const view = agentBash("gh pr view my-branch --json state --jq .state");
    assert.equal(view.status, 3);
    assert.equal(view.stdout, "OPEN\n");
  });

  test("prefers a command line faked word for word, then the longest opening", () => {
    assert.equal(agentBash("gh pr create --draft").stdout, "a draft\n");
    assert.equal(
      agentBash("gh pr create --draft --title x").stdout,
      "https://example.invalid/pull/9\n",
    );
    assert.equal(agentBash("gh pr close 9").stdout, "a pr command\n");
  });

  test("an opening matches whole words only", () => {
    assert.equal(agentBash("gh pr created").stdout, "a pr command\n");
    const other = agentBash("gh issue comments 7");
    assert.equal(other.status, 1);
    assert.match(other.stderr, /^gh issue comments 7: not faked$/m);
  });

  test("logs the body a command is given beside its arguments, piped in or read from a file", async () => {
    const body = 'Closes #7.\n\n- `a` "b" \\ é\n\n';
    await writeFile(join(home, "body.md"), body);
    for (const [args, stdin] of [
      [["pr", "create", "--title", "a b", "--body-file", "-"], true],
      [["pr", "create", "--body-file=-"], true],
      [["issue", "comment", "7", "-F", "-"], true],
      [["api", "repos/{owner}/{repo}/issues", "--input", "-"], true],
      [["pr", "create", "--title", "a b", "--body-file", "../body.md"], false],
      [["pr", "create", "--body-file=../body.md"], false],
      [["issue", "comment", "7", "-F", "../body.md"], false],
      [["api", "repos/{owner}/{repo}/issues", "--input=../body.md"], false],
      [["api", "repos/{owner}/{repo}/issues", "-F", "body=@-"], true],
      [["api", "repos/{owner}/{repo}/issues", "-F", "body=@../body.md"], false],
      [["api", "x", "--field", "body=@../body.md"], false],
    ] as const) {
      await clearLog();
      const words = args.map((arg) => `'${arg}'`).join(" ");
      const call = agentBash(`${stdin ? "cat ../body.md | " : ""}gh ${words}`);
      assert.equal(call.status, 0, `${words}: ${call.stderr}`);
      assert.deepEqual(calls(), [{ args, body }], words);
    }
  });

  test("logs the body of a call it doesn't fake", async () => {
    await clearLog();
    assert.equal(agentBash("echo hi | gh gist create --input -").status, 1);
    assert.deepEqual(calls(), [
      { args: ["gist", "create", "--input", "-"], body: "hi\n" },
    ]);
  });

  test("a command given no body, a gh api field among them, logs none and never waits for one", async () => {
    await clearLog();
    for (const words of [
      "pr create --title x --body y",
      "api repos/{owner}/{repo}/issues/7/sub_issues -F sub_issue_id=1",
      "api '' ../body.md",
    ]) {
      const call = agentBash(
        `mkfifo open; exec 3<>open; rm open; timeout 5 gh ${words} <&3`,
      );
      assert.equal(call.status, 0, `${words}: ${call.stderr}`);
    }
    assert.deepEqual(calls(), [
      { args: ["pr", "create", "--title", "x", "--body", "y"] },
      {
        args: [
          "api",
          "repos/{owner}/{repo}/issues/7/sub_issues",
          "-F",
          "sub_issue_id=1",
        ],
      },
      { args: ["api", "", "../body.md"] },
    ]);
  });

  test("exits 1 naming the body file it can't read, and still logs the call", async () => {
    await clearLog();
    const call = agentBash("gh pr create --body-file gone.md");
    assert.equal(call.status, 1);
    assert.equal(call.stdout, "");
    assert.match(call.stderr, /gone\.md/);
    assert.deepEqual(calls(), [
      { args: ["pr", "create", "--body-file", "gone.md"] },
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

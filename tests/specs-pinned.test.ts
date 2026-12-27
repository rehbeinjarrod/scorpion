import assert from "node:assert/strict";
import {
  chmod,
  lstat,
  mkdir,
  readdir,
  readFile,
  rm,
  symlink,
  utimes,
  writeFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import type { Finding } from "../src/specs/check.ts";
import { runSpecs } from "../src/specs/cli.ts";
import { runTemp } from "../src/temp/cli.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

async function writeFiles(cwd: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(cwd, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

const source = `export function greet(name) {
  return "Hello, " + name;
}
export function add(a, b) {
  return a + b;
}
`;

const testFile = `import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { add, greet } from "../src/thing.js";

describe("greeting", () => {
  test("greets by name", () => assert.equal(greet("Ada"), "Hello, Ada"));
  test("returns text", () => assert.equal(typeof greet("Ada"), "string"));
});
test("adds", () => assert.equal(add(1, 2), 3));
test("outer", async (t) => {
  await t.test("adds in a subtest", () => assert.equal(add(2, 2), 4));
});
test("fails anyway", () => assert.fail("on purpose"));
test("skipped", { skip: true }, () => assert.equal(add(1, 2), 3));
test("todo", { todo: true }, () => assert.equal(add(1, 2), 3));
`;

type Row = Record<string, unknown>;

const dropGreeting = {
  file: "src/thing.js",
  text: '"Hello, " + name',
  replacement: "name",
};
const breakAdd = { file: "src/thing.js", text: "a + b", replacement: "a - b" };

function row(tests: string[], mutation: unknown, overrides: Row = {}): Row {
  return {
    story: 1,
    class: "test",
    clause: 2,
    tests: tests.map((name) => ({ file: "tests/thing.test.js", name })),
    deletion: "Removing the thing",
    mutation,
    evalCase: null,
    ...overrides,
  };
}

function ledger(rows: Row[]): string {
  const issue = "https://github.com/rehbeinjarrod/scorpion/issues/99";
  return JSON.stringify({ issue, rows });
}

const ledgerPath = "docs/specs/thing.ledger.json";

const asRoot = process.getuid?.() === 0 && "root can read anything";

async function makeRepo(
  rows: Row[],
  files: Record<string, string> = {},
): Promise<string> {
  const cwd = await makeTempFolder("pinned");
  git(cwd, "init", "--quiet", "--initial-branch=main");
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "user.email", "test@example.com");
  git(cwd, "config", "commit.gpgsign", "false");
  await writeFiles(cwd, {
    "package.json": '{ "type": "module" }\n',
    ".gitignore": "node_modules/\nignored.txt\n",
    "src/thing.js": source,
    "tests/thing.test.js": testFile,
    [ledgerPath]: ledger(rows),
    ...files,
  });
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "-m", "base");
  return cwd;
}

async function pinned(
  cwd: string,
  args: string[] = ["--all"],
  options: { childEnv?: NodeJS.ProcessEnv; testTimeout?: number } = {},
) {
  const tempFolder = await makeTempFolder("pinned-temp");
  const result = await runSpecs({
    args: ["pinned", ...args],
    repoRoot: cwd,
    childEnv: cleanEnv(),
    tempFolder,
    ...options,
  });
  const findings: Finding[] =
    result.stdout === "" ? [] : JSON.parse(result.stdout).findings;
  return {
    ...result,
    findings,
    brief: findings.map((f) => [f.rule, f.file, f.property]),
    left: await readdir(tempFolder),
  };
}

describe("specs pinned: what it finds", () => {
  test("a row whose tests catch its mutations has no findings and exits 0", async () => {
    const cwd = await makeRepo([
      row(["greets by name"], [dropGreeting]),
      row(["greets by name", "adds"], [dropGreeting, breakAdd], { story: 2 }),
    ]);
    const result = await pinned(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0, result.stderr);
  });

  test("a mutation none of the row's named tests catches is a finding", async () => {
    const cwd = await makeRepo([
      row(["greets by name"], [dropGreeting, breakAdd], {
        story: 4,
        part: "b",
      }),
    ]);
    const result = await pinned(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(result.brief, [
      ["mutation-uncaught", ledgerPath, "rows.0.mutation.1"],
    ]);
    assert.equal(
      result.findings[0]?.message,
      "Story 4b has a mutation of src/thing.js that none of its named tests catches",
    );
  });

  test("a named test that catches none of the row's mutations is a finding", async () => {
    const cwd = await makeRepo([
      row(["greets by name", "returns text"], [dropGreeting]),
    ]);
    const result = await pinned(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(result.brief, [
      ["test-catches-nothing", ledgerPath, "rows.0.tests.1"],
    ]);
    assert.match(result.findings[0]?.message ?? "", /"returns text"/);
  });

  test("a named test that fails with nothing mutated is a finding, not a catch", async () => {
    const cwd = await makeRepo([row(["fails anyway"], [breakAdd])]);
    const result = await pinned(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(result.brief, [
      ["test-fails", ledgerPath, "rows.0.tests.0"],
    ]);
    assert.equal(
      result.findings[0]?.message,
      'Story 1 names the test "fails anyway" in tests/thing.test.js, which fails with nothing mutated',
    );
  });

  test("a named test that doesn't run is a finding: missing, skipped, todo, or in a file that doesn't load", async () => {
    const cwd = await makeRepo(
      [
        row(["add", "skipped", "todo", "greeting"], [breakAdd]),
        row([], [breakAdd], {
          tests: [
            { file: "tests/broken.test.js", name: "never loads" },
            { file: "tests/gone.test.js", name: "gone" },
          ],
        }),
      ],
      {
        "tests/broken.test.js":
          'import { test } from "node:test";\nimport "./nowhere.js";\ntest("never loads", () => {});\n',
      },
    );
    const result = await pinned(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(result.brief, [
      ["test-not-run", ledgerPath, "rows.0.tests.0"],
      ["test-not-run", ledgerPath, "rows.0.tests.1"],
      ["test-not-run", ledgerPath, "rows.0.tests.2"],
      ["test-not-run", ledgerPath, "rows.0.tests.3"],
      ["test-not-run", ledgerPath, "rows.1.tests.0"],
      ["test-not-run", ledgerPath, "rows.1.tests.1"],
    ]);
    assert.match(
      result.findings.at(-1)?.message ?? "",
      /^Story 1 names the test "gone" in tests\/gone\.test\.js, which doesn't run: /,
    );
  });

  test("tests sharing a title catch a mutation when any one of them fails", async () => {
    const shared = `import assert from "node:assert/strict";
import { test } from "node:test";
import { add } from "../src/thing.js";
test("shared", () => assert.equal(add(1, 2), 3));
test("shared", () => {});
`;
    const cwd = await makeRepo(
      [
        row([], [breakAdd], {
          tests: [{ file: "tests/shared.test.js", name: "shared" }],
        }),
      ],
      { "tests/shared.test.js": shared },
    );
    const result = await pinned(cwd);
    assert.deepEqual(result.brief, []);
    assert.equal(result.exitCode, 0);
  });

  test("a subtest its parent cancels doesn't run", async () => {
    const orphan = `import { test } from "node:test";
test("parent", (t) => {
  t.test("orphan", async () => {
    await new Promise((resolve) => setTimeout(resolve, 200));
  });
  throw new Error("the parent fails first");
});
`;
    const cwd = await makeRepo(
      [
        row([], [breakAdd], {
          tests: [{ file: "tests/orphan.test.js", name: "orphan" }],
        }),
      ],
      { "tests/orphan.test.js": orphan },
    );
    const result = await pinned(cwd);
    assert.deepEqual(result.brief, [
      ["test-not-run", ledgerPath, "rows.0.tests.0"],
    ]);
  });

  test("a mutation that only stops the test file loading is not caught", async () => {
    const cwd = await makeRepo([
      row(["adds"], [{ ...breakAdd, replacement: "a +" }]),
    ]);
    const result = await pinned(cwd);
    assert.deepEqual(result.brief, [
      ["mutation-uncaught", ledgerPath, "rows.0.mutation.0"],
      ["test-catches-nothing", ledgerPath, "rows.0.tests.0"],
    ]);
    assert.match(result.findings[0]?.message ?? "", /didn't run/);
  });

  test("a mutation that makes the test file hang is not caught, and the run still ends", async () => {
    const cwd = await makeRepo([
      row(
        ["adds", "greets by name"],
        [{ ...breakAdd, text: "return a + b", replacement: "for (;;);" }],
      ),
    ]);
    const result = await pinned(cwd, ["--all"], { testTimeout: 2000 });
    assert.ok(
      result.brief.some(([rule]) => rule === "mutation-uncaught"),
      result.stdout,
    );
  });

  test("a test whose hook fails before it runs catches nothing", async () => {
    const hooked = (
      hook: string,
    ) => `import { ${hook}, describe, test } from "node:test";
describe("suite", () => {
  ${hook}(async () => {
    const { add } = await import("../src/thing.js");
    if (add(1, 2) !== 3) throw new Error("mutated");
  });
  test("unrelated", () => {});
});
`;
    const inFile = (file: string) => ({
      tests: [{ file, name: "unrelated" }],
    });
    const cwd = await makeRepo(
      [
        row([], [breakAdd], inFile("tests/before.test.js")),
        row([], [breakAdd], inFile("tests/before-each.test.js")),
      ],
      {
        "tests/before.test.js": hooked("before"),
        "tests/before-each.test.js": hooked("beforeEach"),
      },
    );
    assert.deepEqual((await pinned(cwd)).brief, [
      ["mutation-uncaught", ledgerPath, "rows.0.mutation.0"],
      ["test-catches-nothing", ledgerPath, "rows.0.tests.0"],
      ["mutation-uncaught", ledgerPath, "rows.1.mutation.0"],
      ["test-catches-nothing", ledgerPath, "rows.1.tests.0"],
    ]);
  });

  test("another test in the file that hangs doesn't hold up the named one", async () => {
    // Node takes a pattern, in which these characters must be escaped.
    const name = "adds (1 + 2)";
    const file = "tests/hangs.test.js";
    const cwd = await makeRepo(
      [row([], [breakAdd], { tests: [{ file, name }] })],
      {
        [file]: `import assert from "node:assert/strict";
import { test } from "node:test";
import { add } from "../src/thing.js";
test("hangs", () => { for (;;); });
test("${name}", () => assert.equal(add(1, 2), 3));
`,
      },
    );
    const result = await pinned(cwd, ["--all"], { testTimeout: 10_000 });
    assert.deepEqual(result.findings, []);
  });

  test("a subtest can be a named test", async () => {
    const cwd = await makeRepo([row(["adds in a subtest"], [breakAdd])]);
    const result = await pinned(cwd);
    assert.deepEqual(result.findings, []);
  });

  test("each mutation is applied on its own, with the file put back after it", async () => {
    const cwd = await makeRepo([
      row(["greets by name"], [dropGreeting]),
      row(["greets by name"], [{ ...breakAdd }], { story: 2 }),
    ]);
    const result = await pinned(cwd);
    assert.deepEqual(result.brief, [
      ["mutation-uncaught", ledgerPath, "rows.1.mutation.0"],
      ["test-catches-nothing", ledgerPath, "rows.1.tests.0"],
    ]);
  });

  test("a replacement is used as written, and may be empty", async () => {
    const cwd = await makeRepo(
      [
        row([], [{ file: "note.txt", text: "price", replacement: "$&" }], {
          tests: [{ file: "tests/note.test.js", name: "isn't a dollar" }],
        }),
        row([], [{ file: "note.txt", text: "price", replacement: "" }], {
          tests: [{ file: "tests/note.test.js", name: "isn't empty" }],
        }),
      ],
      {
        "note.txt": "price",
        "tests/note.test.js": `import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const note = readFileSync("note.txt", "utf8");
test("isn't a dollar", () => assert.notEqual(note, "$&"));
test("isn't empty", () => assert.notEqual(note, ""));
`,
      },
    );
    assert.deepEqual((await pinned(cwd)).findings, []);
  });

  test("a stale mutation is a finding", async () => {
    const cwd = await makeRepo([
      row(
        ["adds"],
        [
          { ...breakAdd, text: "a * b" },
          { ...breakAdd, file: "src/gone.js" },
        ],
      ),
    ]);
    const result = await pinned(cwd);
    assert.equal(result.exitCode, 1);
    assert.deepEqual(result.brief, [
      ["mutation-text", ledgerPath, "rows.0.mutation.0.text"],
      ["mutation-file", ledgerPath, "rows.0.mutation.1.file"],
    ]);
  });

  test("a row that names no tests is skipped", async () => {
    const cwd = await makeRepo([row([], null)]);
    const result = await pinned(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("a superseded row is skipped, and one still naming tests is a schema finding, never run", async () => {
    const supersededBy = {
      issue: "https://github.com/rehbeinjarrod/scorpion/issues/418",
      story: 35,
    };
    const cwd = await makeRepo([
      row([], null, { supersededBy }),
      row(["fails anyway"], [breakAdd], { story: 2, supersededBy }),
    ]);
    const result = await pinned(cwd);
    assert.deepEqual(result.brief, [
      ["ledger-schema", ledgerPath, "rows.1.tests"],
      ["ledger-schema", ledgerPath, "rows.1.mutation"],
    ]);
    assert.equal(result.exitCode, 1);
  });
});

describe("specs pinned: the ledgers it runs on", () => {
  const otherPath = "docs/specs/other.ledger.json";
  const uncaught = [row(["adds"], [breakAdd, dropGreeting])];

  test("runs on every ledger with --all, or only on the one named", async () => {
    const cwd = await makeRepo(uncaught, { [otherPath]: ledger(uncaught) });
    const all = await pinned(cwd);
    assert.deepEqual(
      all.findings.map((f) => f.file),
      [otherPath, ledgerPath],
    );
    const one = await pinned(cwd, [otherPath]);
    assert.deepEqual(
      one.findings.map((f) => f.file),
      [otherPath],
    );
  });

  test("runs with only its arguments and folder, as the command line does", async () => {
    const cwd = await makeRepo([row(["adds"], [breakAdd])]);
    const result = await runSpecs({ args: ["pinned", "--all"], repoRoot: cwd });
    assert.deepEqual(JSON.parse(result.stdout), { findings: [] });
    assert.equal(result.stderr, "");
    assert.equal(result.exitCode, 0);
  });

  test("a ledger that breaks the schema is a finding", async () => {
    const cwd = await makeRepo([], { [otherPath]: "{}" });
    const result = await pinned(cwd);
    assert.equal(result.exitCode, 1);
    assert.ok(result.findings.length > 0);
    for (const f of result.findings)
      assert.deepEqual([f.rule, f.file], ["ledger-schema", otherPath]);
  });

  test("with none of a ledger, --all and --base, or more than one, prints its usage, exits 2 and makes no clone", async () => {
    const cwd = await makeRepo(uncaught);
    const needsOne =
      "pinned needs a ledger, --base <ref>, or --all for every ledger";
    const takesOne = "pinned takes only one of a ledger, --base and --all";
    for (const [args, reason] of [
      [[], needsOne],
      [[ledgerPath, "--all"], takesOne],
      [["--all", ledgerPath], takesOne],
      [[ledgerPath, "--base", "main"], takesOne],
      [["--base", "main", "--all"], takesOne],
      [[ledgerPath, "--base", "main", "--all"], takesOne],
      [[ledgerPath, ledgerPath], "pinned takes only one ledger"],
    ] as const) {
      const result = await pinned(cwd, [...args]);
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "");
      assert.ok(
        result.stderr.startsWith(`${reason}\n\nUsage: specs`),
        result.stderr,
      );
      assert.deepEqual(result.left, []);
    }
  });

  test("exits 2 on a ledger that doesn't exist, a second ledger, no specs folder or no git repo", async () => {
    const cwd = await makeRepo([]);
    const gone = await pinned(cwd, ["docs/specs/gone.ledger.json"]);
    assert.equal(gone.exitCode, 2);
    assert.match(gone.stderr, /gone\.ledger\.json/);
    assert.equal((await pinned(cwd, [ledgerPath, ledgerPath])).exitCode, 2);
    await rm(join(cwd, "docs"), { recursive: true });
    assert.equal((await pinned(cwd)).exitCode, 2);

    const bare = await makeTempFolder("no-git");
    await writeFiles(bare, { [ledgerPath]: ledger(uncaught) });
    const result = await pinned(bare);
    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /git/);
    assert.deepEqual(result.left, []);
  });
});

describe("specs pinned: the throwaway clone", () => {
  const probe = (body: string) => `import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
const git = (...args) => execFileSync("git", args, { encoding: "utf8" });
test("probe", () => {
  assert.equal(readFileSync("flag.txt", "utf8"), "on");
  ${body}
});
`;
  const probeRow = row(
    [],
    [{ file: "flag.txt", text: "on", replacement: "off" }],
    { tests: [{ file: "tests/probe.test.js", name: "probe" }] },
  );
  const probeRepo = (body: string, files: Record<string, string> = {}) =>
    makeRepo([probeRow], {
      "flag.txt": "on",
      "tests/probe.test.js": probe(body),
      ...files,
    });

  test("holds the checkout's files as they stand, but not ignored ones", async () => {
    const cwd = await probeRepo(
      `assert.equal(readFileSync("changed.txt", "utf8"), "uncommitted");
  assert.ok(existsSync("untracked.txt"));
  assert.ok(!existsSync("deleted.txt"));
  assert.ok(!existsSync("ignored.txt"));
  assert.equal(git("ls-files", "staged.txt", "untracked.txt"), "staged.txt\\n");
  assert.equal(git("show", ":staged.txt"), "staged");`,
      { "changed.txt": "committed", "deleted.txt": "" },
    );
    await writeFiles(cwd, {
      "changed.txt": "uncommitted",
      "untracked.txt": "",
      "ignored.txt": "",
      "staged.txt": "staged",
    });
    git(cwd, "add", "staged.txt");
    await rm(join(cwd, "deleted.txt"));
    assert.deepEqual((await pinned(cwd)).findings, []);
  });

  test("leaves out a repo nested in the checkout", async () => {
    const cwd = await probeRepo(`assert.ok(!existsSync("nested"));`);
    await writeFiles(cwd, { "nested/file.txt": "" });
    git(join(cwd, "nested"), "init", "--quiet");
    const result = await pinned(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.findings, []);
  });

  test("works when the temp folder is reached through a link", async () => {
    const cwd = await probeRepo("");
    const tempFolder = join(await makeTempFolder("linked"), "temp");
    await symlink(await makeTempFolder("linked-to"), tempFolder);
    const env = cleanEnv();
    const result = await runSpecs({
      args: ["pinned", "--all"],
      repoRoot: cwd,
      childEnv: env,
      tempFolder,
    });
    assert.equal(result.exitCode, 0, result.stdout + result.stderr);
  });

  test("has no node_modules when the checkout has none", async () => {
    const cwd = await probeRepo(
      `assert.ok(!readdirSync(".").includes("node_modules"));`,
    );
    assert.deepEqual((await pinned(cwd)).findings, []);
  });

  test("links node_modules, which git there doesn't list as untracked", async () => {
    const cwd = await probeRepo(
      `assert.ok(existsSync("node_modules/dep/index.js"));
  assert.equal(git("ls-files", "--others", "--exclude-standard"), "");`,
    );
    await writeFiles(cwd, { "node_modules/dep/index.js": "" });
    assert.deepEqual((await pinned(cwd)).findings, []);
  });

  test("links node_modules when the checkout's is itself a link", async () => {
    const cwd = await probeRepo(
      `assert.ok(existsSync("node_modules/dep/index.js"));`,
    );
    const modules = await makeTempFolder("modules");
    await writeFiles(modules, { "dep/index.js": "" });
    await symlink(modules, join(cwd, "node_modules"));
    const result = await pinned(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.findings, []);
  });

  test("keeps the tests' temporary files beside the clone, and leaves nothing behind", async () => {
    const cwd = await probeRepo(
      `assert.equal(dirname(process.env.TMPDIR), dirname(process.cwd()));
  writeFileSync(join(process.env.TMPDIR, "left"), "");`,
    );
    const result = await pinned(cwd);
    assert.deepEqual(result.findings, []);
    assert.deepEqual(result.left, []);
  });

  test("runs tests without the variables Node sets inside a test run", async (t) => {
    const cwd = await probeRepo(
      `const inherited = Object.keys(process.env).filter((key) =>
    /^NODE_(TEST_|V8_COVERAGE)/.test(key));
  assert.deepEqual(inherited, []);`,
    );
    const before = process.env.NODE_V8_COVERAGE;
    process.env.NODE_V8_COVERAGE ??= await makeTempFolder("coverage");
    t.after(() => {
      if (before === undefined) delete process.env.NODE_V8_COVERAGE;
    });
    const env = cleanEnv({ NODE_TEST_CONTEXT: "child-v8" });
    const result = await pinned(cwd, ["--all"], { childEnv: env });
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0, result.stderr);
  });

  test("never changes the checkout, even when a git hook's variables name it", async () => {
    const cwd = await probeRepo(
      `git("add", "--all");
  git("-c", "user.name=T", "-c", "user.email=t@example.com", "commit", "--allow-empty", "-qm", "x");
  assert.equal(git("remote"), "");`,
    );
    await writeFiles(cwd, { "untracked.txt": "", "src/thing.js": "changed" });
    const state = async () => [
      git(cwd, "status", "--porcelain"),
      git(cwd, "rev-parse", "HEAD"),
      git(cwd, "for-each-ref"),
      git(cwd, "remote"),
      await readFile(join(cwd, "flag.txt"), "utf8"),
    ];
    git(cwd, "remote", "add", "origin", "https://example.com/thing.git");
    const before = await state();
    const result = await pinned(cwd, ["--all"], {
      childEnv: cleanEnv({
        GIT_DIR: join(cwd, ".git"),
        GIT_INDEX_FILE: join(cwd, ".git", "index"),
      }),
    });
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(await state(), before);
  });

  test("never writes through a link out of the clone", async () => {
    const outside = await makeTempFolder("outside");
    await writeFiles(outside, { "file.txt": "on" });
    const cwd = await makeRepo([
      row(
        ["adds"],
        [
          { file: "link/file.txt", text: "on", replacement: "off" },
          { file: "node_modules/dep.js", text: "on", replacement: "off" },
        ],
      ),
    ]);
    await symlink(outside, join(cwd, "link"));
    await writeFiles(cwd, { "node_modules/dep.js": "on" });
    assert.deepEqual((await pinned(cwd)).brief, [
      ["mutation-file", ledgerPath, "rows.0.mutation.0.file"],
      ["mutation-file", ledgerPath, "rows.0.mutation.1.file"],
    ]);
  });

  test("leaves out an untracked file it can't read, as if it were absent", {
    skip: asRoot,
  }, async () => {
    const cwd = await probeRepo(
      `assert.ok(!existsSync(".bashrc"));
  assert.ok(!existsSync(".claude/settings.json"));
  assert.ok(!existsSync(".idea/workspace.xml"));
  assert.ok(existsSync("untracked.txt"));
  assert.ok(readdirSync(".").includes("bashrc-link"));`,
    );
    await symlink(".bashrc", join(cwd, "bashrc-link"));
    await writeFiles(cwd, {
      ".bashrc": "",
      ".claude/settings.json": "{}",
      ".idea/workspace.xml": "",
      "untracked.txt": "",
    });
    await chmod(join(cwd, ".bashrc"), 0o000);
    await chmod(join(cwd, ".claude/settings.json"), 0o000);
    await chmod(join(cwd, ".idea"), 0o000);
    const result = await pinned(cwd).finally(() =>
      chmod(join(cwd, ".idea"), 0o755),
    );
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.findings, []);
    assert.deepEqual(result.left, []);
  });

  const lockedFolder = `mkdirSync(".idea/inner", { recursive: true });
  writeFileSync(".idea/inner/workspace.xml", "");
  chmodSync(".idea/inner", 0o000);
  chmodSync(".idea", 0o000);`;

  test("removes the clone when a test there leaves a folder no one can read", {
    skip: asRoot,
  }, async () => {
    const cwd = await probeRepo(lockedFolder);
    const result = await pinned(cwd);
    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.findings, []);
    assert.deepEqual(result.left, []);
  });

  test("leaves a folder a link in a locked folder of the clone points to as it was", {
    skip: asRoot,
  }, async () => {
    const outside = await makeTempFolder("outside");
    await writeFiles(outside, { "file.txt": "kept" });
    await chmod(outside, 0o500);
    const cwd = await probeRepo(
      `${lockedFolder}
  chmodSync(".idea", 0o700);
  symlinkSync(${JSON.stringify(outside)}, ".idea/link");
  chmodSync(".idea", 0o000);`,
    );
    let mode = 0;
    const result = await pinned(cwd).finally(async () => {
      mode = (await lstat(outside)).mode & 0o777;
      await chmod(outside, 0o755);
    });
    assert.equal(mode, 0o500);
    assert.deepEqual(result.findings, []);
    assert.deepEqual(result.left, []);
    assert.deepEqual(await readdir(outside), ["file.txt"]);
    assert.equal(await readFile(join(outside, "file.txt"), "utf8"), "kept");
  });

  test("changes no folder another user owns, and reports the removal that still fails", {
    skip: asRoot,
  }, async (t) => {
    const tempFolder = await makeTempFolder("pinned-temp");
    const cwd = await probeRepo(lockedFolder);
    const someoneElse = (process.getuid?.() ?? 0) + 1;
    const user = process as { getuid: () => number };
    t.mock.method(user, "getuid", () => someoneElse);
    const run = runSpecs({
      args: ["pinned", "--all"],
      repoRoot: cwd,
      childEnv: cleanEnv(),
      tempFolder,
    });
    await assert.rejects(run, { code: "EACCES", message: /\.idea/ });
    t.mock.restoreAll();
    const [clone = ""] = await readdir(tempFolder);
    const locked = join(tempFolder, clone, "repo", ".idea");
    const mode = (await lstat(locked)).mode & 0o777;
    await chmod(locked, 0o755);
    await chmod(join(locked, "inner"), 0o755);
    assert.equal(mode, 0o000);
  });

  test("exits 2 naming the file, and leaves nothing behind, when a tracked file can't be read", {
    skip: asRoot,
  }, async () => {
    const cwd = await probeRepo("", { "locked.txt": "tracked" });
    await chmod(join(cwd, "locked.txt"), 0o000);
    const result = await pinned(cwd);
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /locked\.txt/);
    assert.deepEqual(result.left, []);
  });

  test("a clone a killed run leaves is one temp sweep removes", async () => {
    const tempFolder = await makeTempFolder("killed");
    const seen = join(await makeTempFolder("seen"), "clone");
    const cwd = await probeRepo(
      `writeFileSync(${JSON.stringify(seen)}, dirname(process.cwd()));`,
    );
    const env = cleanEnv();
    await runSpecs({
      args: ["pinned", "--all"],
      repoRoot: cwd,
      childEnv: env,
      tempFolder,
    });
    const folder = await readFile(seen, "utf8");
    assert.equal(dirname(folder), tempFolder);
    await writeFiles(folder, { "repo/file": "" });
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    await utimes(folder, old, old);
    const swept = await runTemp({
      args: ["sweep"],
      tempFolder,
      homeFolder: await makeTempFolder("home"),
    });
    assert.deepEqual(JSON.parse(swept.stdout).removed, [folder]);
  });
});

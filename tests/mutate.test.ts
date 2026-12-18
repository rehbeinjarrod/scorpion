import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chmod, lstat, mkdir, readdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runMutate } from "../src/mutate/cli.ts";
import type { Survivor } from "../src/mutate/survivors.ts";
import { testTitles } from "../src/specs/test-titles.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

const config = JSON.parse(
  readFileSync(join(repoRoot, "stryker.config.json"), "utf8"),
);

async function writeFiles(cwd: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(cwd, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

const thing = `export function isAdult(age: number): boolean {
  return age >= 18;
}
`;

const thingTest = `import assert from "node:assert/strict";
import { test } from "node:test";
import { isAdult } from "../src/thing.ts";

test("knows a child from an adult", () => {
  assert.equal(isAdult(30), true);
  assert.equal(isAdult(3), false);
});
`;

async function makeRepo({
  floor = 100,
  excludedMutations = [] as string[],
} = {}): Promise<string> {
  const cwd = await makeTempFolder("mutate");
  git(cwd, "init", "--quiet", "--initial-branch=main");
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "user.email", "test@example.com");
  git(cwd, "config", "commit.gpgsign", "false");
  await writeFiles(cwd, {
    "package.json": '{ "type": "module" }\n',
    ".gitignore": "node_modules/\n",
    "stryker.config.json": JSON.stringify({
      ...config,
      thresholds: { break: floor },
      concurrency: 2,
      mutator: { excludedMutations },
    }),
    "src/thing.ts": thing,
    "src/schemas/thing.ts": "export const limit = 1 + 1;\n",
    "scripts/thing.ts": "export const limit = 1 + 1;\n",
    "tests/thing.test.ts": thingTest,
  });
  git(cwd, "add", ".");
  git(cwd, "commit", "--quiet", "-m", "base");
  git(cwd, "switch", "--quiet", "-c", "work");
  return cwd;
}

async function changeTimes(cwd: string): Promise<Map<string, bigint>> {
  const inside = await readdir(cwd, { recursive: true });
  const paths = inside.filter((path) => !/^\.git(\/|$)/.test(path));
  const times = new Map<string, bigint>();
  for (const path of [".", ...paths]) {
    const { ctimeNs } = await lstat(join(cwd, path), { bigint: true });
    times.set(path, ctimeNs);
  }
  return times;
}

async function mutate(cwd: string, ...args: string[]) {
  return mutateIn(cleanEnv(), cwd, ...args);
}

async function mutateIn(
  env: NodeJS.ProcessEnv,
  cwd: string,
  ...args: string[]
) {
  const tempFolder = await makeTempFolder("mutate-temp");
  const before = await changeTimes(cwd);
  const result = await runMutate({
    args,
    repoRoot: cwd,
    childEnv: env,
    tempFolder,
  });
  const after = await changeTimes(cwd);
  const report = result.stdout === "" ? {} : JSON.parse(result.stdout);
  const survivors: Survivor[] = report.survivors ?? [];
  return {
    ...result,
    report,
    survivors,
    places: [
      ...new Set(survivors.map((s) => `${s.file}:${s.line} ${s.status}`)),
    ],
    left: await readdir(tempFolder),
    touched: [...new Set([...before.keys(), ...after.keys()])].filter(
      (path) => before.get(path) !== after.get(path),
    ),
  };
}

describe("mutate on a branch", () => {
  test("mutates only the changed lines in scope, lists each survivor and unreached mutant, exits 0 and leaves the checkout as it was", async () => {
    const cwd = await makeRepo();
    await writeFiles(cwd, {
      "src/thing.ts": `${thing}${"\n".repeat(9)}
export function isTall(height: number): boolean {
  return height > 180;
}
`,
      "src/schemas/thing.ts": "export const limit = 2 + 1;\n",
      "scripts/thing.ts": "export const limit = 2 + 1;\n",
    });
    git(cwd, "add", ".");
    git(cwd, "commit", "--quiet", "-m", "work");
    await writeFiles(cwd, {
      "src/new.ts": "export const isOld = (age: number) => age > 65;\n",
      "tests/new.test.ts": `import assert from "node:assert/strict";
import { test } from "node:test";
import { isOld } from "../src/new.ts";

test("knows the old", () => assert.equal(isOld(90), true));
`,
    });
    const before = git(cwd, "status", "--porcelain=v2", "--branch");

    const result = await mutate(cwd, "--base", "main");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.places, [
      "src/new.ts:1 survived",
      "src/thing.ts:14 no-coverage",
      "src/thing.ts:15 no-coverage",
    ]);
    const replacing = (original: string, replacement: string) =>
      result.survivors.filter(
        (s) => s.original === original && s.replacement === replacement,
      );
    assert.deepEqual(replacing("age > 65", "age >= 65"), [
      {
        file: "src/new.ts",
        line: 1,
        status: "survived",
        original: "age > 65",
        replacement: "age >= 65",
      },
    ]);
    const body = "{\n  return height > 180;\n}";
    assert.deepEqual(replacing(body, "{}"), [
      {
        file: "src/thing.ts",
        line: 14,
        status: "no-coverage",
        original: body,
        replacement: "{}",
      },
    ]);
    assert.equal(git(cwd, "status", "--porcelain=v2", "--branch"), before);
    assert.deepEqual(result.touched, []);
    assert.deepEqual(result.left, []);
  });

  test("mutates an expression of several lines when the branch changed its first or last, but not one around the change", async () => {
    const cwd = await makeRepo();
    const source = (first: string, sort: string, inner: string) =>
      `export const either = (a: boolean, b: boolean) => {
  return (
    ${first}
    b
  );
};
export const sorted = (names: string[]) => {
  return names
    .concat("x")
    ${sort}
};
export const total = (numbers: number[]) =>
  numbers.filter((n) => {
    ${inner}
    return n > 0;
  });
`;
    await writeFiles(cwd, {
      // Git ends a name with a space in a tab, and quotes one that isn't ASCII.
      "src/more línes.ts": source("a &&", ".reverse();", "n += 1;"),
      "tests/lines.test.ts": `import { test } from "node:test";
import { either, sorted, total } from "../src/more línes.ts";

test("asserts nothing", () => {
  either(true, false);
  sorted([]);
  total([1]);
});
`,
    });
    git(cwd, "add", ".");
    git(cwd, "commit", "--quiet", "-m", "lines");
    git(cwd, "branch", "--force", "main");
    await writeFiles(cwd, {
      "src/more línes.ts": source(
        "a ||",
        ".sort(); // diff --git a/x b/x @@ -1 +9 @@",
        // Git doesn't end a line at a bare carriage return.
        "n += 2; /* \r@@ -1 +13 @@ */",
      ),
    });

    const result = await mutate(cwd, "--base", "main");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(
      result.survivors.map((s) => s.line),
      [3, 3, 3, 8, 14],
    );
    assert.deepEqual(
      result.survivors.map((s) => [s.line, s.original, s.replacement]).sort(),
      [
        [14, "n += 2", "n -= 2"],
        [3, "a ||\n    b", "a && b"],
        [3, "a ||\n    b", "false"],
        [3, "a ||\n    b", "true"],
        [8, 'names\n    .concat("x")\n    .sort()', 'names.concat("x")'],
      ],
    );
  });

  test("compares with the merge base, so lines main changed since aren't mutated", async () => {
    const cwd = await makeRepo();
    git(cwd, "switch", "--quiet", "main");
    await writeFiles(cwd, { "src/thing.ts": thing.replace("18", "21") });
    git(cwd, "commit", "--quiet", "--all", "-m", "main moves on");
    git(cwd, "switch", "--quiet", "work");

    const result = await mutate(cwd, "--base", "main");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.match(result.report.message, /^Nothing to mutate/);
  });

  test("says there is nothing to mutate, and exits 0, when no line in scope changed", async () => {
    const cwd = await makeRepo();
    await writeFiles(cwd, {
      "src/cut.ts": "export const one = 1 + 1;\nexport const two = 2 + 2;\n",
      "src/gone.ts": "export const limit = 1 + 1;\n",
    });
    git(cwd, "add", ".");
    git(cwd, "commit", "--quiet", "-m", "more");
    git(cwd, "branch", "--force", "main");
    git(cwd, "rm", "--quiet", "src/gone.ts");
    await writeFiles(cwd, {
      "src/cut.ts": "export const one = 1 + 1;\n",
      "src/schemas/thing.ts": "export const limit = 2 + 1;\n",
      "scripts/thing.ts": "export const limit = 2 + 1;\n",
      "tests/more.test.ts": "const limit = 2 + 1;\n",
      "src/notes.md": "1 + 1\n",
    });
    git(cwd, "mv", "src/thing.ts", "src/moved.ts");

    const result = await mutate(cwd, "--base", "main");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.equal(result.stderr, "");
    assert.deepEqual(result.report, {
      message:
        "Nothing to mutate: no line in src/ outside src/schemas/ changed since the merge base with main",
      survivors: [],
    });
    assert.deepEqual(result.left, []);
  });

  test("lists nothing, and exits 0, when the changed lines hold nothing to mutate, whatever the user's diff settings", async () => {
    const cwd = await makeRepo();
    const home = await makeTempFolder("home");
    await writeFiles(home, {
      ".gitconfig": `[core]
  attributesFile = ${join(home, "attributes")}
[color]
  ui = always
[diff]
  external = echo
  interHunkContext = 9
  noprefix = true
  renames = false
[diff "numbered"]
  textconv = cat -n
`,
      attributes: "*.ts diff=numbered\n",
    });
    git(cwd, "mv", "scripts/thing.ts", "src/moved.ts");
    const [first, second, third] = thing.split("\n");
    await writeFiles(cwd, {
      "src/thing.ts": `// Above.\n${first}\n${second}\n${third}\n// Below.\n`,
    });

    const env = cleanEnv({ HOME: home, XDG_CONFIG_HOME: home });
    const result = await mutateIn(env, cwd, "--base", "main");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.report, { survivors: [] });
  });
});

describe("mutate with --all", () => {
  // StrykerJS counts a mutant that never ends as detected.
  const score = (100 * 10) / 12;
  const scoredRepo = async (
    floor: number,
    excludedMutations: string[] = [],
  ) => {
    const cwd = await makeRepo({ floor, excludedMutations });
    await writeFiles(cwd, {
      "src/sum.ts": `export function sum(count: number): number {
  let total = 0;
  for (let i = 1; i <= count; i++) total += i;
  return total;
}
export const label = "sum";
`,
      "tests/sum.test.ts": `import assert from "node:assert/strict";
import { test } from "node:test";
import { sum } from "../src/sum.ts";

test("adds up", () => assert.equal(sum(3), 6));
`,
    });
    return cwd;
  };

  test("covers the whole scope, and exits 1 when the score is below the floor", async () => {
    const result = await mutate(await scoredRepo(100), "--all");

    assert.equal(result.exitCode, 1, result.stderr);
    assert.deepEqual(result.places, [
      "src/sum.ts:6 survived",
      "src/thing.ts:2 survived",
    ]);
    assert.deepEqual([result.report.score, result.report.floor], [score, 100]);
    assert.deepEqual(result.touched, []);
    assert.deepEqual(result.left, []);
  });

  test("leaves a mutant that never ran out of the score", async () => {
    const result = await mutate(
      await scoredRepo(100, ["StringLiteral"]),
      "--all",
    );

    assert.equal(result.exitCode, 1, result.stderr);
    assert.deepEqual(result.places, ["src/thing.ts:2 survived"]);
    assert.equal(result.report.score, (100 * 10) / 11);
  });

  test("exits 0 with no score when nothing in scope can be mutated", async () => {
    const cwd = await makeRepo();
    await writeFiles(cwd, {
      "src/thing.ts": "export type Age = number;\n",
      "tests/thing.test.ts": `import { test } from "node:test";

test("runs", () => {});
`,
    });

    const result = await mutate(cwd, "--all");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.report, { score: null, floor: 100, survivors: [] });
  });

  test("exits 0 when the score is at the floor, though there are survivors", async () => {
    const result = await mutate(await scoredRepo(score), "--all");

    assert.equal(result.exitCode, 0, result.stderr);
    assert.deepEqual(result.places, [
      "src/sum.ts:6 survived",
      "src/thing.ts:2 survived",
    ]);
  });
});

describe("mutate when it can't run", () => {
  test("exits 2 with StrykerJS's output when a test fails with nothing mutated, and leaves nothing behind", async () => {
    const cwd = await makeRepo();
    await writeFiles(cwd, {
      "tests/thing.test.ts": thingTest.replace("30), true", "30), false"),
    });

    const result = await mutate(cwd, "--all");

    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /knows a child from an adult/);
    assert.deepEqual(result.left, []);
  });

  test("exits 2 when the configuration has no floor", async () => {
    const cwd = await makeRepo();
    await writeFiles(cwd, {
      "stryker.config.json": JSON.stringify({ ...config, thresholds: {} }),
    });

    const result = await mutate(cwd, "--all");

    assert.equal(result.exitCode, 2);
    assert.match(result.stderr, /stryker\.config\.json.*thresholds\.break/s);
    assert.deepEqual(result.left, []);
  });

  test("exits 2 naming the file, and leaves nothing behind, when a tracked file can't be read", {
    skip: process.getuid?.() === 0 && "root can read anything",
  }, async () => {
    const cwd = await makeRepo();
    await chmod(join(cwd, "src/thing.ts"), 0o000);

    const result = await mutate(cwd, "--all");

    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /src\/thing\.ts/);
    assert.deepEqual(result.left, []);
  });

  test("exits 2 with usage on an unknown option, and naming the ref when git can't find a merge base", async () => {
    const cwd = await makeRepo();
    const unknown = await mutate(cwd, "--nope");
    assert.equal(unknown.exitCode, 2);
    assert.match(unknown.stderr, /Usage: mutate \(--base <ref> \| --all\)/);

    const noBase = await mutate(cwd, "--base", "origin/nope");
    assert.equal(noBase.exitCode, 2);
    assert.match(noBase.stderr, /origin\/nope/);
  });
});

describe("mutate's scope", () => {
  test("with neither --base nor --all, or with both, prints its usage, exits 2 and makes no clone", async () => {
    const cwd = await makeTempFolder("mutate-no-repo");
    for (const [args, reason] of [
      [[], "mutate needs --base <ref>, or --all for the whole scope"],
      [["--base", "main", "--all"], "mutate takes --base or --all, not both"],
    ] as const) {
      const result = await mutate(cwd, ...args);
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "");
      assert.ok(
        result.stderr.startsWith(`${reason}\n\nUsage: mutate`),
        result.stderr,
      );
      assert.deepEqual(result.left, []);
    }
  });
});

describe("the repo's StrykerJS configuration", () => {
  test("skips only the tests that can't pass on mutated source, by their exact titles", () => {
    const flag = "--test-skip-pattern=";
    const nodeArgs: string[] = config.tap.nodeArgs;
    const skipped = nodeArgs
      .filter((arg) => arg.startsWith(flag))
      .map((arg) => arg.slice(flag.length));
    const tests = [
      [
        "tests/check-stop-hook.test.ts",
        "the check command reads no environment variable, so none can skip the hook",
      ],
      [
        "tests/toolchain.test.ts",
        "passes when the committed schemas and bundles match a fresh build",
      ],
      // The ledgers' mutations name text that StrykerJS rewrites.
      [
        "tests/specs-check.test.ts",
        "the repo's own specs folder has no findings",
      ],
      // StrykerJS rewrites the source this test reads subcommands from.
      [
        "tests/feature-map.test.ts",
        "every entry point belongs to exactly one feature, and every name in the map exists",
      ],
      // StrykerJS adds a `@ts-nocheck` comment to each file it copies.
      [
        "tests/suppression-comments.test.ts",
        "no file in src, scripts or tests has a suppression comment",
      ],
    ] as const;
    assert.deepEqual(
      skipped,
      tests.map(([, title]) => `/^${title}$/`),
    );
    for (const [file, title] of tests) {
      const titles = testTitles(readFileSync(join(repoRoot, file), "utf8"));
      assert.ok(titles.has(title), `${file} has no test "${title}"`);
    }
    const { scripts } = JSON.parse(
      readFileSync(join(repoRoot, "package.json"), "utf8"),
    );
    assert.doesNotMatch(scripts.test, /skip/);
  });
});

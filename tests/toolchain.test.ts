import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { cp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runCheckGenerated } from "../scripts/generated.ts";
import { generateJsonSchemas } from "../src/schemas/index.ts";
import { runRepoScript } from "./helpers/repo-script.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

async function copyOfGenerated(): Promise<string> {
  const root = await makeTempFolder("generated");
  await cp(join(repoRoot, "schemas"), join(root, "schemas"), {
    recursive: true,
  });
  await cp(join(repoRoot, "plugin", "dist"), join(root, "plugin", "dist"), {
    recursive: true,
  });
  await cp(
    join(repoRoot, "plugin", "LICENSE"),
    join(root, "plugin", "LICENSE"),
  );
  return root;
}

async function packageScripts(): Promise<Record<string, string>> {
  const pkg = JSON.parse(
    await readFile(join(repoRoot, "package.json"), "utf8"),
  );
  return pkg.scripts;
}

describe("check:generated", () => {
  test("passes when the committed schemas and bundles match a fresh build", async () => {
    const result = await runCheckGenerated({
      repoRoot: await copyOfGenerated(),
    });
    assert.equal(result.stderr, "");
    assert.equal(result.exitCode, 0);
  });

  test("fails when a committed schema differs from the one generated from Zod", async () => {
    const root = await copyOfGenerated();
    const [name, content] = [...generateJsonSchemas()][0] ?? [];
    assert.ok(name !== undefined && content !== undefined);
    const stale = JSON.parse(content);
    stale.description = "edited by hand";
    await writeFile(
      join(root, "schemas", name),
      `${JSON.stringify(stale, null, 2)}\n`,
    );
    const result = await runCheckGenerated({ repoRoot: root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, new RegExp(`schemas/${name} is out of date`));
  });

  test("fails when a schema generated from Zod is not committed", async () => {
    const root = await copyOfGenerated();
    const [name] = generateJsonSchemas().keys();
    assert.ok(name !== undefined);
    await rm(join(root, "schemas", name));
    const result = await runCheckGenerated({ repoRoot: root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, new RegExp(`schemas/${name} is missing`));
  });

  test("fails when a committed schema has no Zod source", async () => {
    const root = await copyOfGenerated();
    await writeFile(join(root, "schemas", "orphan.schema.json"), "{}\n");
    const result = await runCheckGenerated({ repoRoot: root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /schemas\/orphan\.schema\.json has no source/);
  });

  test("fails when a committed bundle differs from a fresh build", async () => {
    const root = await copyOfGenerated();
    const bundle = join(root, "plugin", "dist", "wiki.mjs");
    await writeFile(bundle, `${await readFile(bundle, "utf8")}\n// edit\n`);
    const result = await runCheckGenerated({ repoRoot: root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /plugin\/dist\/wiki\.mjs is out of date/);
  });

  test("fails when a bundle is not committed", async () => {
    const root = await copyOfGenerated();
    await rm(join(root, "plugin", "dist", "wiki.mjs"));
    const result = await runCheckGenerated({ repoRoot: root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /plugin\/dist\/wiki\.mjs is missing/);
  });

  test("fails when the plugin's licence copy differs from a fresh build", async () => {
    const root = await copyOfGenerated();
    await writeFile(join(root, "plugin", "LICENSE"), "edited by hand\n");
    const result = await runCheckGenerated({ repoRoot: root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /plugin\/LICENSE is out of date/);
  });

  test("fails when the notices file differs from a fresh build", async () => {
    const root = await copyOfGenerated();
    const notices = join(root, "plugin", "dist", "third-party-notices.txt");
    await writeFile(notices, `${await readFile(notices, "utf8")}\nedit\n`);
    const result = await runCheckGenerated({ repoRoot: root });
    assert.equal(result.exitCode, 1);
    assert.match(
      result.stderr,
      /plugin\/dist\/third-party-notices\.txt is out of date/,
    );
  });

  test("fails when the plugin's licence copy is missing", async () => {
    const root = await copyOfGenerated();
    await rm(join(root, "plugin", "LICENSE"));
    const result = await runCheckGenerated({ repoRoot: root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /plugin\/LICENSE is missing/);
  });

  test("fails when a committed bundle has no entry point", async () => {
    const root = await copyOfGenerated();
    await writeFile(join(root, "plugin", "dist", "stray.mjs"), "");
    const result = await runCheckGenerated({ repoRoot: root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /plugin\/dist\/stray\.mjs has no source/);
  });
});

describe("package scripts", () => {
  test("run the TypeScript entry points with node directly", async () => {
    const scripts = await packageScripts();
    for (const name of [
      "build",
      "check:generated",
      "wiki",
      "specs",
      "docs",
      "history",
      "mutate",
      "temp",
      "check",
    ]) {
      const script = scripts[name];
      assert.ok(script !== undefined, `${name} is missing`);
      const match = /^node (scripts\/[\w-]+\.ts)$/.exec(script);
      assert.ok(match?.[1], `${name} runs "${script}", not node on a .ts file`);
      assert.ok(existsSync(join(repoRoot, match[1])), `${match[1]} is missing`);
    }
    for (const [name, script] of Object.entries(scripts)) {
      if (!script.includes(".ts")) continue;
      assert.match(script, /^node /, `${name} runs "${script}", not node`);
      assert.doesNotMatch(
        script,
        /--(import|loader|require|experimental(?!-test-coverage))|\b(tsx|ts-node)\b/,
        `${name} runs "${script}" through a loader`,
      );
    }
  });

  test("typecheck, lint and test are single commands", async () => {
    const scripts = await packageScripts();
    assert.equal(scripts.typecheck, "tsc --noEmit");
    assert.equal(scripts.lint, "biome check . --error-on-warnings");
    assert.match(scripts.test ?? "", /^node scripts\/test\.ts [^&|;]+$/);
  });
});

describe("test coverage", () => {
  async function runTestScript(calls: readonly string[]) {
    const root = await makeTempFolder("coverage");
    const { test: script } = await packageScripts();
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ type: "module", scripts: { test: script } }),
    );
    await mkdir(join(root, "scripts"));
    await symlink(
      join(repoRoot, "scripts", "test.ts"),
      join(root, "scripts", "test.ts"),
    );
    await mkdir(join(root, "src"));
    await mkdir(join(root, "tests"));
    // Named like a test file, which Node 24 leaves out of coverage by default.
    await writeFile(
      join(root, "src", "test-names.ts"),
      "export function one(flag: boolean): number {\n  return flag ? 1 : 0;\n}\nexport function two(): number {\n  return 2;\n}\n",
    );
    await writeFile(
      join(root, "tests", "names.test.ts"),
      `import { test } from "node:test";\nimport * as names from "../src/test-names.ts";\ntest("calls", () => {\n${calls.map((call) => `  names.${call};\n`).join("")}});\n`,
    );
    // Without the variables of the test run this test is itself part of.
    const { NODE_TEST_CONTEXT, NODE_V8_COVERAGE, ...env } = process.env;
    return spawnSync("npm", ["test"], { cwd: root, env, encoding: "utf8" });
  }

  // The exclude replaces Node's default one, which differs between Node 22.18
  // and 24, so both count the same files.
  test("is measured over src and scripts, with floors for lines, branches and functions", async () => {
    const scripts = await packageScripts();
    assert.equal(
      scripts.test,
      [
        "node scripts/test.ts --experimental-test-coverage",
        '--test-coverage-include="src/**"',
        '--test-coverage-include="scripts/**"',
        '--test-coverage-exclude="tests/**"',
        "--test-coverage-lines=97",
        "--test-coverage-branches=89",
        "--test-coverage-functions=98",
        '"tests/**/*.test.ts"',
      ].join(" "),
    );
  });

  test("below a floor makes npm test exit 1, though every test passes", async () => {
    const result = await runTestScript(["one(true)"]);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    assert.match(result.stdout, /^\S+ fail 0$/m);
    assert.match(result.stdout, /line coverage does not meet threshold/);
    assert.match(result.stdout, /branch coverage does not meet threshold/);
    assert.match(result.stdout, /function coverage does not meet threshold/);
  });

  test("above every floor lets npm test exit 0", async () => {
    const result = await runTestScript(["one(true)", "one(false)", "two()"]);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
});

describe("stryker.config.json", () => {
  test("holds the mutation floor that a full mutate run must reach", async () => {
    const config = JSON.parse(
      await readFile(join(repoRoot, "stryker.config.json"), "utf8"),
    );
    assert.equal(config.thresholds?.break, 92);
  });

  test("gives the initial run of the tests 15 minutes", async () => {
    const config = JSON.parse(
      await readFile(join(repoRoot, "stryker.config.json"), "utf8"),
    );
    assert.equal(config.dryRunTimeoutMinutes, 15);
  });

  test("strips type checks only in src, which it mutates in place, so an eval fixture a test compares stays as committed", async () => {
    const config = JSON.parse(
      await readFile(join(repoRoot, "stryker.config.json"), "utf8"),
    );
    assert.equal(config.disableTypeChecks, "src/**/*.ts");
  });
});

describe("the wiki properties", () => {
  // fast-check picks a new seed and makes 100 runs unless told otherwise, and
  // the properties pass either way, so only their source shows it.
  test("each use a fixed seed and 20 runs", async () => {
    const source = await readFile(
      join(repoRoot, "tests", "wiki-properties.test.ts"),
      "utf8",
    );
    assert.match(source, /^const repeatable = \{ seed: \d+, numRuns: 20 \};$/m);
    const [, ...properties] = source.split("fc.assert(");
    assert.ok(properties.length > 0);
    for (const property of properties)
      assert.match(property, /^ +\),\n +repeatable,\n +\);$/m);
  });
});

describe("check:plugin", () => {
  test("runs claude plugin validate --strict on the plugin, without --profile directory", async () => {
    const scripts = await packageScripts();
    assert.equal(
      scripts["check:plugin"],
      "claude plugin validate --strict plugin",
    );
  });

  const manifest = {
    name: "fixture",
    version: "0.1.0",
    description: "A plugin that breaks no rule.",
    author: { name: "Fixture" },
  };

  const checkPlugin = (plugin: object, files: Record<string, string> = {}) =>
    runRepoScript("check:plugin", {
      "plugin/.claude-plugin/plugin.json": JSON.stringify(plugin),
      ...files,
    });

  test("passes a plugin with no errors or warnings", async () => {
    const { exitCode, output } = await checkPlugin(manifest);
    assert.equal(exitCode, 0, output);
  });

  test("fails on a plugin with only a warning", async () => {
    const { version, ...unversioned } = manifest;
    const { exitCode, output } = await checkPlugin(unversioned);
    assert.equal(exitCode, 1, output);
    assert.match(output, /Found 1 warning:\s+❯ version:/);
  });

  // claude.ai and Cowork refuse a plugin that has one.
  test("fails on a plugin with a top-level bin folder", async () => {
    const { exitCode, output } = await checkPlugin(manifest, {
      "plugin/bin/tool": "#!/bin/sh\n",
    });
    assert.equal(exitCode, 1, output);
    assert.match(output, /Found 1 warning:\s+❯ bin:/);
  });

  test("runs a Claude Code CLI pinned to an exact version as a devDependency", async () => {
    const pkg = JSON.parse(
      await readFile(join(repoRoot, "package.json"), "utf8"),
    );
    assert.match(
      pkg.devDependencies["@anthropic-ai/claude-code"] ?? "",
      /^\d+\.\d+\.\d+$/,
    );
  });
});

describe("biome.json", () => {
  test("covers every JSON file but Obsidian's settings and generated files", async () => {
    const config = JSON.parse(
      await readFile(join(repoRoot, "biome.json"), "utf8"),
    );
    assert.deepEqual(config.files.includes, [
      "src/**",
      "scripts/**",
      "tests/**",
      "**/*.json",
      "!docs/.obsidian",
      "!schemas",
      "!plugin/dist",
    ]);
  });
});

import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { cp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runCheckGenerated } from "../scripts/generated.ts";
import { generateJsonSchemas } from "../src/schemas/index.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));

/**
 * A throwaway folder holding a copy of the repo's committed generated files:
 * `schemas/` and `plugin/dist/`.
 */
async function copyOfGenerated(): Promise<string> {
  const root = await makeTempFolder("generated");
  await cp(join(repoRoot, "schemas"), join(root, "schemas"), {
    recursive: true,
  });
  await cp(join(repoRoot, "plugin", "dist"), join(root, "plugin", "dist"), {
    recursive: true,
  });
  return root;
}

/** The package's npm scripts. */
async function packageScripts(): Promise<Record<string, string>> {
  const pkg = JSON.parse(
    await readFile(join(repoRoot, "package.json"), "utf8"),
  );
  return pkg.scripts;
}

describe("check:generated", () => {
  test("passes when the committed schemas and bundles match a fresh build", async () => {
    const result = await runCheckGenerated({ root: await copyOfGenerated() });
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
    const result = await runCheckGenerated({ root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, new RegExp(`schemas/${name} is out of date`));
  });

  test("fails when a schema generated from Zod is not committed", async () => {
    const root = await copyOfGenerated();
    const [name] = generateJsonSchemas().keys();
    assert.ok(name !== undefined);
    await rm(join(root, "schemas", name));
    const result = await runCheckGenerated({ root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, new RegExp(`schemas/${name} is missing`));
  });

  test("fails when a committed schema has no Zod source", async () => {
    const root = await copyOfGenerated();
    await writeFile(join(root, "schemas", "orphan.schema.json"), "{}\n");
    const result = await runCheckGenerated({ root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /schemas\/orphan\.schema\.json has no source/);
  });

  test("fails when a committed bundle differs from a fresh build", async () => {
    const root = await copyOfGenerated();
    const bundle = join(root, "plugin", "dist", "wiki.mjs");
    await writeFile(bundle, `${await readFile(bundle, "utf8")}\n// edit\n`);
    const result = await runCheckGenerated({ root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /plugin\/dist\/wiki\.mjs is out of date/);
  });

  test("fails when a bundle is not committed", async () => {
    const root = await copyOfGenerated();
    await rm(join(root, "plugin", "dist", "wiki.mjs"));
    const result = await runCheckGenerated({ root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /plugin\/dist\/wiki\.mjs is missing/);
  });

  test("fails when a committed bundle has no entry point", async () => {
    const root = await copyOfGenerated();
    await writeFile(join(root, "plugin", "dist", "stray.mjs"), "");
    const result = await runCheckGenerated({ root });
    assert.equal(result.exitCode, 1);
    assert.match(result.stderr, /plugin\/dist\/stray\.mjs has no source/);
  });
});

describe("package scripts", () => {
  test("run the TypeScript entry points with node directly", async () => {
    const scripts = await packageScripts();
    for (const name of ["build", "check:generated", "wiki", "specs", "check"]) {
      const script = scripts[name];
      assert.ok(script !== undefined, `${name} is missing`);
      const match = /^node (scripts\/[\w-]+\.ts)$/.exec(script);
      assert.ok(match?.[1], `${name} runs "${script}", not node on a .ts file`);
      assert.ok(existsSync(join(repoRoot, match[1])), `${match[1]} is missing`);
    }
    // No script reaches TypeScript through a loader or a build step.
    for (const [name, script] of Object.entries(scripts)) {
      if (!script.includes(".ts")) continue;
      assert.match(script, /^node /, `${name} runs "${script}", not node`);
      assert.doesNotMatch(
        script,
        /--(import|loader|require|experimental)|\b(tsx|ts-node)\b/,
        `${name} runs "${script}" through a loader`,
      );
    }
  });

  test("typecheck, lint and test are single commands", async () => {
    const scripts = await packageScripts();
    assert.equal(scripts.typecheck, "tsc --noEmit");
    assert.equal(scripts.lint, "biome check .");
    assert.equal(scripts.test, 'node --test "tests/**/*.test.ts"');
  });
});

describe("check:plugin", () => {
  // The whole script, so neither a skip path nor `--profile directory`, whose
  // findings matter only once the repo is public, can be added to it.
  test("runs claude plugin validate --strict on the plugin, without --profile directory", async () => {
    const scripts = await packageScripts();
    assert.equal(
      scripts["check:plugin"],
      "claude plugin validate --strict plugin",
    );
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

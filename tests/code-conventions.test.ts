import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { runRepoScript } from "./helpers/repo-script.ts";

/** A folder in each part of the repo that holds code. */
const codeFolders = ["src/wiki", "scripts", "tests"];

/**
 * Runs the repo's `lint` script on `files` and asserts that it fails on
 * `rule` alone, so nothing else in the fixture can be what failed it. Returns
 * the output.
 */
async function assertLintFails(
  rule: string,
  files: Record<string, string>,
): Promise<string> {
  const { exitCode, output } = await runRepoScript("lint", files);
  assert.equal(exitCode, 1, output);
  // Each finding opens with its place, then its rule.
  const found = output.matchAll(/^\S+ (lint\/\S+|assist\/\S+|format)\s/gm);
  assert.deepEqual(
    new Set([...found].map((match) => match[1])),
    new Set([rule]),
    output,
  );
  return output;
}

async function assertLintPasses(files: Record<string, string>): Promise<void> {
  const { exitCode, output } = await runRepoScript("lint", files);
  assert.equal(exitCode, 0, output);
}

describe("lint", () => {
  test("fails on a Biome warning", async () => {
    for (const folder of codeFolders) {
      await assertLintFails("lint/suspicious/noExplicitAny", {
        [`${folder}/page.ts`]: "export const page: any = 1;\n",
      });
    }
    await assertLintFails("lint/style/noNonNullAssertion", {
      "src/wiki/page.ts":
        "export const first = (pages: string[]) => pages[0]!;\n",
    });
    await assertLintFails("lint/correctness/noUnusedVariables", {
      "src/wiki/page.ts": "const page = 1;\n",
    });
  });

  // None of Biome's info-level rules is a written convention.
  test("passes a finding Biome gives info level by default", async () => {
    const { exitCode, output } = await runRepoScript("lint", {
      "src/wiki/page.ts":
        'export const file = (name: string) => name + ".md";\n',
    });
    assert.equal(exitCode, 0, output);
    assert.match(output, /lint\/style\/useTemplate/);
  });

  const page = "export class Page {\n  title = 1;\n}\n";

  test("fails on a class used only as a type, imported without import type", async () => {
    for (const folder of codeFolders) {
      await assertLintFails("lint/style/useImportType", {
        [`${folder}/page.ts`]: page,
        [`${folder}/lint.ts`]:
          'import { Page } from "./page.ts";\n\nexport const title = (page: Page) => page.title;\n',
      });
    }
  });

  test("fails on an inline type import, without import type", async () => {
    await assertLintFails("lint/style/useImportType", {
      "src/wiki/page.ts": page,
      "src/wiki/lint.ts":
        'import { type Page } from "./page.ts";\n\nexport const title = (page: Page) => page.title;\n',
    });
  });

  test("fails on a namespace import used only for types, without import type", async () => {
    await assertLintFails("lint/style/useImportType", {
      "src/wiki/page.ts": page,
      "src/wiki/lint.ts":
        'import * as pages from "./page.ts";\n\nexport const title = (page: pages.Page) => page.title;\n',
    });
  });

  test("fails on a relative import with no extension", async () => {
    for (const folder of codeFolders) {
      await assertLintFails("lint/correctness/useImportExtensions", {
        [`${folder}/page.ts`]: page,
        [`${folder}/lint.ts`]: 'export { Page } from "./page";\n',
      });
    }
  });

  test("fails on a .js extension for a .ts file", async () => {
    await assertLintFails("lint/correctness/useImportExtensions", {
      "src/wiki/page.ts": page,
      "src/wiki/lint.ts": 'export { Page } from "./page.js";\n',
    });
  });

  test("fails on a code file not named in kebab-case", async () => {
    for (const name of ["wiki_page", "WikiPage", "Page"]) {
      await assertLintFails("lint/style/useFilenamingConvention", {
        [`scripts/${name}.ts`]: page,
      });
    }
    for (const folder of codeFolders) {
      await assertLintFails("lint/style/useFilenamingConvention", {
        [`${folder}/wikiPage.ts`]: page,
      });
    }
  });

  /** Asserts that `lint` refuses `from` importing `to`, and names the fix. */
  async function assertImportRefused(from: string, to: string): Promise<void> {
    const output = await assertLintFails("lint/style/noRestrictedImports", {
      [from]: `export { b } from "${to}";\n`,
      [join(dirname(from), to)]: "export const b = 1;\n",
    });
    assert.match(
      output,
      /Move shared code into src\/git\/, src\/markdown\/ or src\/schemas\//,
    );
  }

  test("fails on a command folder importing another, and says where to move shared code", async () => {
    const shared = ["git", "markdown", "schemas"];
    const commands = (await readdir(new URL("../src", import.meta.url))).filter(
      (name) => !shared.includes(name),
    );
    assert.ok(commands.length > 1);
    // Each imports the one before it, so each is tried on both sides.
    for (const [i, folder] of commands.entries()) {
      await assertImportRefused(
        `src/${folder}/a.ts`,
        `../${commands.at(i - 1)}/b.ts`,
      );
    }
  });

  test("fails on an import across the boundary of a src folder no config lists", async () => {
    await assertImportRefused("src/brand-new/a.ts", "../wiki/b.ts");
    await assertImportRefused("src/wiki/a.ts", "../brand-new/b.ts");
  });

  test("fails on a shared folder importing a command folder", async () => {
    await assertImportRefused("src/git/a.ts", "../wiki/b.ts");
    await assertImportRefused("src/markdown/a.ts", "../wiki/b.ts");
    await assertImportRefused("src/schemas/a.ts", "../wiki/b.ts");
  });

  test("fails on src importing from outside src, or through a path that leaves it", async () => {
    await assertImportRefused("src/wiki/a.ts", "../../scripts/b.ts");
    await assertImportRefused("src/wiki/a.ts", "../../plugin/dist/b.mjs");
    await assertImportRefused("src/wiki/a.ts", "../../src/docs/b.ts");
  });

  test("fails on the wiki's presence check importing anything but a Node built-in", async () => {
    for (const specifier of [
      "yaml",
      "./structure.ts",
      "../markdown/links.ts",
    ]) {
      const output = await assertLintFails("lint/style/noRestrictedImports", {
        "src/wiki/presence.ts": `import "${specifier}";\n`,
      });
      assert.match(output, /scripts\/wiki\.ts loads it before any package/);
    }
    await assertLintPasses({
      "src/wiki/presence.ts":
        'import { readdir } from "node:fs/promises";\n\nexport const list = readdir;\n',
    });
  });

  test("fails on console in src", async () => {
    for (const method of ["log", "info", "warn", "error", "debug"]) {
      await assertLintFails("lint/suspicious/noConsole", {
        "src/wiki/page.ts": `console.${method}("page");\n`,
      });
    }
    await assertLintFails("lint/suspicious/noConsole", {
      "src/brand-new/page.ts": 'console.log("page");\n',
    });
  });

  const cast =
    "export const title = (page: unknown) => page as { title: string };\n";

  test("fails on a cast in src and in scripts", async () => {
    for (const folder of ["src/wiki", "src/brand-new", "scripts"]) {
      await assertLintFails("lint/nursery/noUnsafeTypeAssertion", {
        [`${folder}/page.ts`]: cast,
      });
    }
  });

  test("fails on a cast to a wider type or through unknown, not only a narrowing one", async () => {
    for (const code of [
      'export const title = "page" as string;\n',
      'export const title = "page" as unknown as number;\n',
    ]) {
      await assertLintFails("lint/nursery/noUnsafeTypeAssertion", {
        "src/wiki/page.ts": code,
      });
    }
  });

  test("passes as const in src and scripts, and a cast in tests", async () => {
    const asConst = 'export const kinds = ["page", "source"] as const;\n';
    await assertLintPasses({
      "src/wiki/kinds.ts": asConst,
      "scripts/kinds.ts": asConst,
      "tests/page.test.ts": cast,
      "tests/helpers/page.ts": cast,
    });
  });

  test("no file in src or scripts suppresses the cast rule", async () => {
    for (const folder of ["src", "scripts"]) {
      const root = fileURLToPath(new URL(`../${folder}`, import.meta.url));
      const files = (await readdir(root, { recursive: true })).filter((name) =>
        name.endsWith(".ts"),
      );
      assert.notEqual(files.length, 0, folder);
      for (const name of files) {
        assert.doesNotMatch(
          await readFile(join(root, name), "utf8"),
          // A suppression may name the rule, its group or all of lint.
          /biome-ignore(?:-all|-start)?\s+lint(?:\/nursery(?:\/noUnsafeTypeAssertion)?)?(?![\w/])/,
          `${folder}/${name}`,
        );
      }
    }
  });

  test("passes code that keeps every convention", async () => {
    const b = "export const b = 1;\n";
    await assertLintPasses({
      "src/schemas/b.ts": b,
      "src/git/b.ts": b,
      "src/markdown/b.ts": 'export { b } from "../schemas/b.ts";\n',
      "src/brand-new/b.ts": b,
      "src/brand-new/wiki-page.ts":
        'export { join } from "node:path";\nexport { z } from "zod";\nexport { b as git } from "../git/b.ts";\nexport { b as markdown } from "../markdown/b.ts";\nexport { b as schema } from "../schemas/b.ts";\nexport { b } from "./b.ts";\n',
      "scripts/wiki.ts":
        'import { b } from "../src/brand-new/b.ts";\n\nconsole.log(b);\n',
      "tests/wiki-page.test.ts":
        'import { b } from "../src/brand-new/b.ts";\n\nconsole.log(b);\n',
    });
  });
});

describe("typecheck", () => {
  /**
   * Asserts that `code` fails `typecheck` as non-erasable in every folder that
   * holds code, and passes `lint`.
   */
  async function assertNotErasable(code: string): Promise<void> {
    const paths = codeFolders.map((folder) => `${folder}/page.ts`);
    const files = Object.fromEntries(paths.map((path) => [path, code]));
    const { exitCode, output } = await runRepoScript("typecheck", files);
    assert.notEqual(exitCode, 0, output);
    const errors = output.matchAll(/^(\S+?)\(.*\): error (TS\d+)/gm);
    assert.deepEqual(
      [...errors].map(([, path, error]) => `${path} ${error}`).sort(),
      paths.map((path) => `${path} TS1294`).sort(),
      output,
    );
    assert.match(output, /'erasableSyntaxOnly'/);
    await assertLintPasses(files);
  }

  test("fails on an enum, which lint leaves to it", async () => {
    await assertNotErasable("export enum Kind {\n  Page,\n}\n");
  });

  test("fails on a runtime namespace, which lint leaves to it", async () => {
    await assertNotErasable(
      "export namespace pages {\n  export const count = 1;\n}\n",
    );
  });

  test("fails on a parameter property, which lint leaves to it", async () => {
    await assertNotErasable(
      "export class Page {\n  constructor(readonly title: string) {}\n}\n",
    );
  });
});

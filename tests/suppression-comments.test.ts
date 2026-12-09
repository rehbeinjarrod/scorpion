import assert from "node:assert/strict";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "@babel/parser";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

const codeFolders = ["src", "scripts", "tests"];

const suppression =
  /^[ \t/*]*(@ts-ignore|@ts-expect-error|@ts-nocheck|Stryker\s+disable)/gim;

async function findSuppressions(root: string): Promise<string[]> {
  const found: string[] = [];
  for (const folder of codeFolders) {
    const names = await readdir(join(root, folder), { recursive: true });
    for (const name of names.filter((name) => /\.[cm]?ts$/.test(name)).sort()) {
      const file = `${folder}/${name}`;
      const source = await readFile(join(root, file), "utf8");
      const { comments } = parse(source, {
        sourceType: "module",
        plugins: ["typescript"],
      });
      for (const { value, loc } of comments ?? []) {
        for (const { 1: words, index } of value.matchAll(suppression)) {
          const line =
            (loc?.start.line ?? 1) +
            value.slice(0, index).split("\n").length -
            1;
          found.push(
            `${file}:${line}: remove the "${words}" comment and fix the cause of what it silences`,
          );
        }
      }
    }
  }
  return found;
}

async function findIn(files: Record<string, string>): Promise<string[]> {
  const root = await makeTempFolder("suppressions");
  for (const folder of codeFolders) await mkdir(join(root, folder));
  for (const [path, source] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), source);
  }
  return findSuppressions(root);
}

const suppressions = [
  "@ts-ignore",
  "@ts-expect-error",
  "@ts-nocheck",
  "Stryker disable",
];

describe("suppression comments", () => {
  test("no file in src, scripts or tests has a suppression comment", async () => {
    assert.deepEqual(await findSuppressions(repoRoot), []);
  });

  test("a suppression comment fails in line and block form, naming its file and line and saying to fix the cause", async () => {
    for (const words of suppressions) {
      for (const comment of [
        `// ${words} all: reason`,
        `/* ${words} all: reason */`,
        `/*\n * ${words} all: reason\n */`,
      ]) {
        const source = `const a = 1;\n${comment}\nexport const b = a;\n`;
        const line = comment.startsWith("/*\n") ? 3 : 2;
        assert.deepEqual(
          await findIn({ "src/wiki/page.ts": source }),
          [
            `src/wiki/page.ts:${line}: remove the "${words}" comment and fix the cause of what it silences`,
          ],
          comment,
        );
      }
    }
  });

  test("a suppression comment fails in src, scripts and tests, at any depth", async () => {
    const source = "// @ts-ignore\nexport {};\n";
    const found = await findIn({
      "src/wiki/page.ts": source,
      "scripts/page.ts": source,
      "tests/page.test.ts": source,
      "tests/helpers/page.ts": source,
    });
    assert.deepEqual(
      found.map((problem) => problem.split(": ")[0]),
      [
        "src/wiki/page.ts:1",
        "scripts/page.ts:1",
        "tests/helpers/page.ts:1",
        "tests/page.test.ts:1",
      ],
    );
  });

  test("the same words in a string or mid-sentence in a comment pass, and so does a biome-ignore comment", async () => {
    const strings = suppressions.flatMap((words) => [
      `"// ${words}"`,
      `'/* ${words} */'`,
      `\`\n// ${words}\n\``,
    ]);
    const mentions = suppressions.map((words) => `// Adds a ${words} comment.`);
    assert.deepEqual(
      await findIn({
        "tests/page.test.ts": `${mentions.join("\n")}\n// biome-ignore lint/suspicious/noExplicitAny: reason\nexport const page: any = [${strings.join(", ")}];\n`,
      }),
      [],
    );
  });
});

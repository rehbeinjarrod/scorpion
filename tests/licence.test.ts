import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

const apache2Url = "https://www.apache.org/licenses/LICENSE-2.0.txt";
const apache2Sha256 =
  "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30";
const copyright = "   Copyright 2026 Jarrod Rehbein\n";
const pluginManifest = "plugin/.claude-plugin/plugin.json";

async function readJson(root: string, path: string) {
  return JSON.parse(await readFile(join(root, path), "utf8"));
}

async function licenceFileProblems(root: string): Promise<string[]> {
  const problems: string[] = [];
  const licence = await readFile(join(root, "LICENSE"), "utf8");
  if (!licence.includes(copyright)) {
    problems.push(
      `LICENSE: fill in the copyright line as ${JSON.stringify(copyright.trim())}`,
    );
  }
  const asPublished = licence.replace(
    copyright,
    "   Copyright [yyyy] [name of copyright owner]\n",
  );
  if (
    createHash("sha256").update(asPublished).digest("hex") !== apache2Sha256
  ) {
    problems.push(
      `LICENSE isn't the Apache-2.0 text: copy it from ${apache2Url}, and fill in only the copyright line`,
    );
  }
  if (existsSync(join(root, "NOTICE"))) {
    problems.push(
      "NOTICE exists: delete it, as the repo carries no notices under Apache-2.0",
    );
  }
  return problems;
}

async function packageProblems(root: string): Promise<string[]> {
  const pkg = await readJson(root, "package.json");
  const problems: string[] = [];
  if (pkg.license !== "Apache-2.0")
    problems.push('package.json: set "license": "Apache-2.0"');
  if (pkg.private !== true)
    problems.push('package.json: set "private": true, as it stays private');
  return problems;
}

async function pluginProblems(root: string): Promise<string[]> {
  const manifest = await readJson(root, pluginManifest);
  return manifest.license === "Apache-2.0"
    ? []
    : [`${pluginManifest}: set "license": "Apache-2.0"`];
}

describe("licence", () => {
  test("LICENSE is the Apache-2.0 text and there is no NOTICE", async () => {
    assert.deepEqual(await licenceFileProblems(repoRoot), []);
  });

  test("package.json is Apache-2.0 and private", async () => {
    assert.deepEqual(await packageProblems(repoRoot), []);
  });

  test("plugin.json is Apache-2.0", async () => {
    assert.deepEqual(await pluginProblems(repoRoot), []);
  });

  test("names each licence problem and says how to fix it", async () => {
    const root = await makeTempFolder("licence");
    await mkdir(join(root, "plugin/.claude-plugin"), { recursive: true });
    await writeFile(join(root, "LICENSE"), "MIT License\n");
    await writeFile(join(root, "NOTICE"), "Notices\n");
    await writeFile(
      join(root, "package.json"),
      JSON.stringify({ license: "MIT" }),
    );
    await writeFile(
      join(root, pluginManifest),
      JSON.stringify({ license: "MIT" }),
    );

    assert.deepEqual(
      [
        ...(await licenceFileProblems(root)),
        ...(await packageProblems(root)),
        ...(await pluginProblems(root)),
      ],
      [
        `LICENSE: fill in the copyright line as "Copyright 2026 Jarrod Rehbein"`,
        `LICENSE isn't the Apache-2.0 text: copy it from ${apache2Url}, and fill in only the copyright line`,
        "NOTICE exists: delete it, as the repo carries no notices under Apache-2.0",
        'package.json: set "license": "Apache-2.0"',
        'package.json: set "private": true, as it stays private',
        `${pluginManifest}: set "license": "Apache-2.0"`,
      ],
    );
  });
});

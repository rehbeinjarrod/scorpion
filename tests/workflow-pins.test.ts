import assert from "node:assert/strict";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const workflows = join(".github", "workflows");
const sha = "3d3c42e5aac5ba805825da76410c181273ba90b1";

async function unpinnedUses(root: string): Promise<string[]> {
  const findings: string[] = [];
  const names = (await readdir(join(root, workflows))).filter((name) =>
    /\.ya?ml$/.test(name),
  );
  for (const name of names.sort()) {
    const lines = (await readFile(join(root, workflows, name), "utf8")).split(
      "\n",
    );
    lines.forEach((line, index) => {
      const match = /^\s*(?:-\s+)?uses:\s*["']?([^\s"'#]+)["']?\s*(#.*)?$/.exec(
        line,
      );
      if (match === null) return;
      const where = `${workflows}/${name}:${index + 1}`;
      const [, action, comment] = match;
      if (!/@[0-9a-f]{40}$/.test(String(action))) {
        findings.push(`${where}: ${action} is not pinned to a full commit SHA`);
      } else if (!/^#\s*\S/.test(comment ?? "")) {
        findings.push(`${where}: ${action} has no tag in a trailing comment`);
      }
    });
  }
  return findings;
}

describe("workflow pins", () => {
  test("every uses: in the repo's workflows is pinned to a full commit SHA, with its tag in a trailing comment", async () => {
    assert.deepEqual(await unpinnedUses(repoRoot), []);
  });

  test("names the file and line of each uses: pinned to a tag, a short SHA or no tag comment", async () => {
    const root = await makeTempFolder("workflow-pins");
    await mkdir(join(root, workflows), { recursive: true });
    await writeFile(
      join(root, workflows, "ci.yml"),
      [
        "jobs:",
        "  check:",
        "    steps:",
        `      - uses: actions/checkout@${sha} # v7.0.1`,
        "      - uses: actions/setup-node@v7",
        "        with:",
        "          node-version: 24",
        `      - uses: "actions/upload-artifact@${sha.slice(0, 7)}" # v7`,
        `        uses: actions/cache@${sha}`,
        "",
      ].join("\n"),
    );
    assert.deepEqual(await unpinnedUses(root), [
      ".github/workflows/ci.yml:5: actions/setup-node@v7 is not pinned to a full commit SHA",
      ".github/workflows/ci.yml:8: actions/upload-artifact@3d3c42e is not pinned to a full commit SHA",
      `.github/workflows/ci.yml:9: actions/cache@${sha} has no tag in a trailing comment`,
    ]);
  });
});

import assert from "node:assert/strict";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("..", import.meta.url));
const workflowsPath = join(".github", "workflows");
const fixtureSha = "3d3c42e5aac5ba805825da76410c181273ba90b1";
const pinExample =
  "Pin it as uses: actions/checkout@<sha> # v7.0.1, with the tag the SHA was taken from.";

async function unpinnedUses(root: string): Promise<string[]> {
  const findings: string[] = [];
  const names = (await readdir(join(root, workflowsPath))).filter((name) =>
    /\.ya?ml$/.test(name),
  );
  for (const name of names.sort()) {
    const lines = (
      await readFile(join(root, workflowsPath, name), "utf8")
    ).split("\n");
    lines.forEach((line, index) => {
      if (!/\buses["']?\s*:/.test(line)) return;
      const pin =
        /^\s*(?:-\s+)?uses:\s*["']?([^\s"'#]+?)["']?(?:\s+(#.*))?$/.exec(line);
      const action = pin?.[1] ?? line.trim();
      const where = `${workflowsPath}/${name}:${index + 1}`;
      if (!/@[0-9a-f]{40}$/.test(action)) {
        findings.push(
          `${where}: ${action} is not pinned to a full 40-character commit SHA, so a moved tag could change what runs. ${pinExample}`,
        );
      } else if (!/^#\s*v\d\S*\s*$/.test(pin?.[2] ?? "")) {
        findings.push(
          `${where}: ${action} has no tag in a trailing comment. ${pinExample}`,
        );
      }
    });
  }
  return findings;
}

describe("workflow pins", () => {
  test("every uses: in the repo's workflows is pinned to a full commit SHA, with its tag in a trailing comment", async () => {
    assert.deepEqual(await unpinnedUses(repoRoot), []);
  });

  test("names the file and line of each uses: pinned to a tag or a short SHA, or with no tag in a trailing comment", async () => {
    const root = await makeTempFolder("workflow-pins");
    await mkdir(join(root, workflowsPath), { recursive: true });
    await writeFile(
      join(root, workflowsPath, "ci.yml"),
      [
        "jobs:",
        "  check:",
        "    steps:",
        `      - uses: actions/checkout@${fixtureSha} # v7.0.1`,
        "      - uses: actions/setup-node@v7",
        "        with:",
        "          node-version: 24",
        `      - uses: "actions/upload-artifact@${fixtureSha.slice(0, 7)}" # v7`,
        `        uses: actions/cache@${fixtureSha}`,
        `      - uses: actions/labeler@${fixtureSha} # TODO`,
        "      - { uses: actions/stale@v9 }",
        "",
      ].join("\n"),
    );
    assert.deepEqual(await unpinnedUses(root), [
      `.github/workflows/ci.yml:5: actions/setup-node@v7 is not pinned to a full 40-character commit SHA, so a moved tag could change what runs. ${pinExample}`,
      `.github/workflows/ci.yml:8: actions/upload-artifact@3d3c42e is not pinned to a full 40-character commit SHA, so a moved tag could change what runs. ${pinExample}`,
      `.github/workflows/ci.yml:9: actions/cache@${fixtureSha} has no tag in a trailing comment. ${pinExample}`,
      `.github/workflows/ci.yml:10: actions/labeler@${fixtureSha} has no tag in a trailing comment. ${pinExample}`,
      `.github/workflows/ci.yml:11: - { uses: actions/stale@v9 } is not pinned to a full 40-character commit SHA, so a moved tag could change what runs. ${pinExample}`,
    ]);
  });
});

import assert from "node:assert/strict";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { parse } from "yaml";
import { isMapping, readFrontMatter } from "../src/markdown/front-matter.ts";
import { type LedgerRow, storyLedger } from "../src/schemas/ledger.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

const casesFolder = "evals/cases";
const specsFolder = "docs/specs";

const evalLayerAndEarlier = new Set([
  "bind",
  "conventions-as-lint-rules",
  "eval-layer",
  "go-public",
  "pr-and-clean-up",
  "research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling",
  "shrink-prose",
  "spec-lifecycle-specs-land-when-built-spec-review-and-closure",
  "story-ledger",
  "verify-the-tests",
  "widen",
]);

const storyTag = /^story:(\d+)([a-z]*)$/;

function storyName(story: number, part = ""): string {
  return `${story}${part}`;
}

function isMissing(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

async function readDirOrNothing(path: string): Promise<string[]> {
  try {
    return (await readdir(path, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (isMissing(error)) return [];
    throw error;
  }
}

async function readOrNothing(path: string): Promise<string | undefined> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

function tagsOf(data: unknown): string[] {
  if (!isMapping(data) || !Array.isArray(data.tags)) return [];
  return data.tags.filter((tag): tag is string => typeof tag === "string");
}

async function caseTags(
  root: string,
  folder: string,
): Promise<string[] | undefined> {
  const caseFile = await readOrNothing(join(root, folder, "case.yaml"));
  const promptFile = await readOrNothing(join(root, folder, "prompt.md"));
  if (caseFile === undefined && promptFile === undefined) return undefined;
  const tags = caseFile === undefined ? [] : tagsOf(parse(caseFile));
  if (promptFile !== undefined) {
    const frontMatter = readFrontMatter(promptFile);
    if (frontMatter.ok) tags.push(...tagsOf(frontMatter.data));
  }
  return tags;
}

async function coverageGaps(root: string): Promise<string[]> {
  const gaps: string[] = [];
  const ledgers = new Map<string, LedgerRow[]>();
  const specFiles = await readdir(join(root, specsFolder));
  for (const file of specFiles
    .filter((f) => f.endsWith(".ledger.json"))
    .sort()) {
    const { rows } = storyLedger.parse(
      JSON.parse(await readFile(join(root, specsFolder, file), "utf8")),
    );
    ledgers.set(basename(file, ".ledger.json"), rows);
  }

  const cases = new Map<string, string[] | undefined>();
  for (const skill of await readDirOrNothing(join(root, casesFolder))) {
    for (const name of await readDirOrNothing(join(root, casesFolder, skill))) {
      const folder = `${casesFolder}/${skill}/${name}`;
      cases.set(folder, await caseTags(root, folder));
    }
  }

  for (const [slug, rows] of ledgers) {
    const ledger = `${specsFolder}/${slug}.ledger.json`;
    for (const row of rows) {
      const story = storyName(row.story, row.part);
      if (
        row.class === "eval-only" &&
        row.evalCase === null &&
        !evalLayerAndEarlier.has(slug)
      ) {
        gaps.push(
          `${ledger}: story ${story} is eval-only and names no eval case`,
        );
      }
      for (const folder of row.evalCase ?? []) {
        const tags = cases.get(folder);
        if (tags === undefined) {
          gaps.push(
            `${ledger}: story ${story} names ${folder}, which isn't an eval case`,
          );
          continue;
        }
        for (const tag of [`spec:${slug}`, `story:${story}`]) {
          if (!tags.includes(tag)) gaps.push(`${folder}: lacks the tag ${tag}`);
        }
      }
    }
  }

  for (const [folder, tags = []] of cases) {
    const stories = tags.filter((tag) => tag.startsWith("story:"));
    if (stories.length === 0) continue;
    const specs = tags.filter((tag) => tag.startsWith("spec:"));
    if (specs.length !== 1) {
      gaps.push(`${folder}: has story tags, so needs exactly one spec: tag`);
      continue;
    }
    const slug = specs[0]?.slice("spec:".length) ?? "";
    const rows = ledgers.get(slug);
    if (rows === undefined) {
      gaps.push(`${folder}: tagged spec:${slug}, which has no ledger`);
      continue;
    }
    for (const tag of stories) {
      const match = storyTag.exec(tag);
      const row = match
        ? rows.find(
            (r) =>
              storyName(r.story, r.part) ===
              storyName(Number(match[1]), match[2]),
          )
        : undefined;
      if (!row?.evalCase?.includes(folder)) {
        gaps.push(`${folder}: tagged ${tag}, but no row of ${slug} names it`);
      }
    }
  }
  return gaps;
}

const issue = "https://github.com/rehbeinjarrod/scorpion/issues/99";

function row(
  story: number,
  part: string | undefined,
  evalCase: string[] | null,
) {
  return {
    story,
    ...(part ? { part } : {}),
    class: "eval-only",
    clause: 4,
    tests: [],
    deletion: "An agent doing the thing",
    mutation: null,
    evalCase,
  };
}

function caseYaml(tags: string[]): string {
  return `schema_version: "1.1"\nname: a case\ntags: [${tags.join(", ")}]\n`;
}

async function gapsIn(files: Record<string, string>): Promise<string[]> {
  const root = await makeTempFolder("eval-coverage");
  await mkdir(join(root, specsFolder), { recursive: true });
  for (const [path, text] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), text);
  }
  return coverageGaps(root);
}

function ledger(rows: unknown[]): string {
  return JSON.stringify({ issue, rows });
}

const capture = "evals/cases/wiki-capture/report";
const later = "docs/specs/later-spec.ledger.json";

describe("eval case coverage", () => {
  test("every ledger's eval cases and every tagged case agree, both ways", async () => {
    assert.deepEqual(await coverageGaps(repoRoot), []);
  });

  test("a row's case that carries its spec and story tags, in case.yaml or prompt.md, has no gaps", async () => {
    const query = "evals/cases/wiki-query/answer";
    assert.deepEqual(
      await gapsIn({
        [later]: ledger([
          row(1, "b", [capture, query]),
          row(2, undefined, [query]),
        ]),
        [`${capture}/case.yaml`]: caseYaml([
          "spec:later-spec",
          "story:1b",
          "wiki",
        ]),
        [`${query}/prompt.md`]:
          "---\ntags: [spec:later-spec, story:1b, story:2]\n---\nAnswer this.\n",
      }),
      [],
    );
  });

  test("a row naming a folder that isn't an eval case is a gap", async () => {
    assert.deepEqual(
      await gapsIn({
        [later]: ledger([row(1, "b", [capture])]),
        [`${capture}/notes.md`]: "Not a case.\n",
      }),
      [`${later}: story 1b names ${capture}, which isn't an eval case`],
    );
  });

  test("a row's case that lacks its spec or story tag is a gap", async () => {
    assert.deepEqual(
      await gapsIn({
        [later]: ledger([row(1, "b", [capture])]),
        [`${capture}/case.yaml`]: caseYaml(["story:1"]),
      }),
      [
        `${capture}: lacks the tag spec:later-spec`,
        `${capture}: lacks the tag story:1b`,
        `${capture}: has story tags, so needs exactly one spec: tag`,
      ],
    );
  });

  test("a tagged case its row doesn't name, or whose story or spec doesn't exist, is a gap", async () => {
    const other = "evals/cases/wiki-ingest/other";
    assert.deepEqual(
      await gapsIn({
        [later]: ledger([row(1, "b", null), row(2, undefined, [capture])]),
        [`${capture}/case.yaml`]: caseYaml([
          "spec:later-spec",
          "story:2",
          "story:1b",
          "story:9",
          "story:x",
        ]),
        [`${other}/case.yaml`]: caseYaml(["spec:gone", "story:1"]),
      }),
      [
        `${later}: story 1b is eval-only and names no eval case`,
        `${capture}: tagged story:1b, but no row of later-spec names it`,
        `${capture}: tagged story:9, but no row of later-spec names it`,
        `${capture}: tagged story:x, but no row of later-spec names it`,
        `${other}: tagged spec:gone, which has no ledger`,
      ],
    );
  });

  test("a case with no story tag is ignored", async () => {
    assert.deepEqual(
      await gapsIn({
        [later]: ledger([]),
        "evals/cases/canary/bash-works/case.yaml": caseYaml(["canary"]),
      }),
      [],
    );
  });

  test("an eval-only row with no case is a gap only for a spec that lands after Eval layer", async () => {
    const rows = ledger([row(1, "b", null)]);
    assert.deepEqual(
      await gapsIn({
        "docs/specs/eval-layer.ledger.json": rows,
        "docs/specs/widen.ledger.json": rows,
        [later]: rows,
      }),
      [`${later}: story 1b is eval-only and names no eval case`],
    );
  });
});

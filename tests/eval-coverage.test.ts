import assert from "node:assert/strict";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { readCases } from "../src/evals/cases.ts";
import { type LedgerRow, storyLedger } from "../src/schemas/ledger.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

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

function storyName(story: number, part = ""): string {
  return `${story}${part}`;
}

function accountsFor(row: LedgerRow, folder: string): boolean {
  if (row.supersededBy !== undefined) return row.class === "eval-only";
  return row.evalCase?.includes(folder) ?? false;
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

  const cases = new Map(
    (await readCases(root)).map((c) => [c.folder, c.tags] as const),
  );

  for (const [slug, rows] of ledgers) {
    const ledger = `${specsFolder}/${slug}.ledger.json`;
    for (const row of rows) {
      if (row.supersededBy !== undefined) continue;
      const story = storyName(row.story, row.part);
      if (
        row.waiver === undefined &&
        row.class === "eval-only" &&
        row.evalCase === null &&
        !evalLayerAndEarlier.has(slug)
      ) {
        gaps.push(
          `${ledger}: story ${story} is eval-only, with no eval case or waiver`,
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

  for (const [folder, tags] of cases) {
    const stories = tags.filter((tag) => tag.startsWith("story:"));
    if (stories.length === 0) continue;
    const slugs = tags
      .filter((tag) => tag.startsWith("spec:"))
      .map((tag) => tag.slice("spec:".length));
    if (slugs.length === 0) {
      gaps.push(`${folder}: has story tags, so needs a spec: tag`);
      continue;
    }
    const missing = slugs.filter((slug) => !ledgers.has(slug));
    if (missing.length > 0) {
      for (const slug of missing) {
        gaps.push(`${folder}: tagged spec:${slug}, which has no ledger`);
      }
      continue;
    }
    const specAccountsFor = (slug: string, tag: string) =>
      (ledgers.get(slug) ?? []).some(
        (r) =>
          `story:${storyName(r.story, r.part)}` === tag &&
          accountsFor(r, folder),
      );
    for (const tag of stories) {
      if (!slugs.some((slug) => specAccountsFor(slug, tag))) {
        gaps.push(
          `${folder}: tagged ${tag}, but no row of ${slugs.join(" or ")} accounts for it`,
        );
      }
    }
    if (slugs.length === 1) continue;
    for (const slug of slugs) {
      if (!stories.some((tag) => specAccountsFor(slug, tag))) {
        gaps.push(
          `${folder}: tagged spec:${slug}, but no row of ${slug} accounts for its story tags`,
        );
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
const earlier = "docs/specs/earlier-spec.ledger.json";
const bothSpecsTags = [
  "spec:earlier-spec",
  "story:41b",
  "spec:later-spec",
  "story:28b",
];

function supersededBy(story: number, part: string, superseded: object) {
  return { ...superseded, supersededBy: { issue, story, part } };
}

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
        `${capture}: has story tags, so needs a spec: tag`,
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
        `${later}: story 1b is eval-only, with no eval case or waiver`,
        `${capture}: tagged story:1b, but no row of later-spec accounts for it`,
        `${capture}: tagged story:9, but no row of later-spec accounts for it`,
        `${capture}: tagged story:x, but no row of later-spec accounts for it`,
        `${other}: tagged spec:gone, which has no ledger`,
      ],
    );
  });

  test("a case two specs' live rows name carries both specs' tags, with no gaps", async () => {
    assert.deepEqual(
      await gapsIn({
        [earlier]: ledger([row(41, "b", [capture])]),
        [later]: ledger([row(28, "b", [capture])]),
        [`${capture}/case.yaml`]: caseYaml(bothSpecsTags),
      }),
      [],
    );
  });

  test("a superseded row's tags, left on the case its successor names, are no gap", async () => {
    assert.deepEqual(
      await gapsIn({
        [earlier]: ledger([supersededBy(28, "b", row(41, "b", null))]),
        [later]: ledger([row(28, "b", [capture])]),
        [`${capture}/case.yaml`]: caseYaml(bothSpecsTags),
      }),
      [],
    );
  });

  test("a superseded row's tags are no gap on a case its successor doesn't name", async () => {
    const other = "evals/cases/wiki-capture/other";
    assert.deepEqual(
      await gapsIn({
        [earlier]: ledger([supersededBy(28, "b", row(41, "b", null))]),
        [later]: ledger([row(28, "b", [other])]),
        [`${capture}/case.yaml`]: caseYaml(["spec:earlier-spec", "story:41b"]),
        [`${other}/case.yaml`]: caseYaml(["spec:later-spec", "story:28b"]),
      }),
      [],
    );
  });

  test("a case two specs' rows name is a gap when it lacks one spec's tags", async () => {
    assert.deepEqual(
      await gapsIn({
        [earlier]: ledger([row(41, "b", [capture])]),
        [later]: ledger([row(28, "b", [capture])]),
        [`${capture}/case.yaml`]: caseYaml(["spec:earlier-spec", "story:41b"]),
      }),
      [
        `${capture}: lacks the tag spec:later-spec`,
        `${capture}: lacks the tag story:28b`,
      ],
    );
  });

  test("a story or spec tag that no row of the case's specs accounts for is a gap", async () => {
    assert.deepEqual(
      await gapsIn({
        [earlier]: ledger([
          row(41, "b", null),
          supersededBy(28, "b", {
            ...row(42, undefined, null),
            class: "test",
            clause: 1,
          }),
        ]),
        [later]: ledger([row(28, "b", [capture])]),
        [`${capture}/case.yaml`]: caseYaml([...bothSpecsTags, "story:42"]),
      }),
      [
        `${earlier}: story 41b is eval-only, with no eval case or waiver`,
        `${capture}: tagged story:41b, but no row of earlier-spec or later-spec accounts for it`,
        `${capture}: tagged story:42, but no row of earlier-spec or later-spec accounts for it`,
        `${capture}: tagged spec:earlier-spec, but no row of earlier-spec accounts for its story tags`,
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

  test("an eval-only row with a waiver is no gap, in any spec", async () => {
    const waived = {
      ...row(1, "b", null),
      waiver: {
        reason: "A run has no tools for it",
        issue: "https://github.com/rehbeinjarrod/scorpion/issues/41",
      },
    };
    const rows = ledger([waived, row(2, undefined, null)]);
    assert.deepEqual(
      await gapsIn({
        "docs/specs/eval-layer.ledger.json": rows,
        [later]: rows,
      }),
      [`${later}: story 2 is eval-only, with no eval case or waiver`],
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
      [`${later}: story 1b is eval-only, with no eval case or waiver`],
    );
  });
});

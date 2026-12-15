import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { describe, test } from "node:test";
import { type Finding, runDocs } from "../src/docs/cli.ts";
import { cleanEnv, git } from "./helpers/git.ts";
import { makeTempFolder } from "./helpers/temp-folder.ts";

async function writeFiles(cwd: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    const target = join(cwd, path);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, content);
  }
}

async function docsRepo(
  tracked: Record<string, string>,
  untracked: Record<string, string> = {},
): Promise<string> {
  const cwd = await makeTempFolder("docs");
  git(cwd, "init", "--quiet", "--initial-branch=main");
  await writeFiles(cwd, {
    ".gitignore": "docs/research/*\n!docs/research/AGENTS.md\n",
    ...tracked,
  });
  git(cwd, "add", ".");
  await writeFiles(cwd, untracked);
  return cwd;
}

async function check(cwd: string) {
  const result = await runDocs({
    args: ["check"],
    repoRoot: cwd,
    childEnv: cleanEnv(),
  });
  const findings: Finding[] =
    result.stdout === "" ? [] : JSON.parse(result.stdout).findings;
  return { ...result, findings };
}

function brief(findings: Finding[]): string[] {
  return findings.map((f) =>
    "line" in f
      ? `${f.rule} ${f.file}:${f.line} ${f.link}`
      : `${f.rule} ${f.file}`,
  );
}

const common = [
  "---",
  "type: how-to",
  "status: current",
  "date: 2026-12-07",
  "tags: [how-to]",
  "---",
  "",
].join("\n");

const guide = `${common}# Guide\n\n## Install\n\nText.\n`;

const issueUrl = "https://github.com/rehbeinjarrod/scorpion/issues/99";

function adr(spec: string, status = "accepted"): string {
  return [
    "---",
    "type: adr",
    `status: ${status}`,
    "date: 2026-12-07",
    "decision-makers: [Jarrod Rehbein]",
    `spec: ${spec}`,
    "tags: [adr]",
    "---",
    "# Use a thing",
    "",
  ].join("\n");
}

const landedSpec = [
  "---",
  "type: spec",
  "status: built",
  "date: 2026-12-07",
  `issue: "${issueUrl}"`,
  "requirements: [../requirements/0001-a.md]",
  "tags: [spec]",
  "---",
  "# A thing",
  "",
].join("\n");

const adrPath = "docs/architecture/decisions/0001-use-a-thing.md";
const specPath = "docs/specs/a-thing.md";
const slicedPath = "docs/requirements/0001-a.md";
const sliced = [
  "---",
  "type: requirement",
  "id: REQ-0001",
  "level: solution",
  "category: functional",
  "priority: must",
  "originator: Jarrod Rehbein",
  "status: draft",
  "date: 2026-12-14",
  "tags: [requirement]",
  "---",
  "# A need",
  "",
].join("\n");

describe("docs check: links", () => {
  test("passes valid relative links and heading anchors, and exits 0", async () => {
    const cwd = await docsRepo({
      "AGENTS.md":
        "# Rules\n\nSee [the guide](docs/guide.md#install), [the docs](docs/), [below](#rules) and [a site](https://example.com/missing).\n",
      "docs/guide.md": guide,
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
    assert.equal(result.stderr, "");
  });

  test("passes a link to the repo root, one with a query, an empty one, one to the top of a file and one from a site's root", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": guide,
      "docs/index.md": `${common}# Index\n\n[Root](../), [plain](guide.md?plain=1#install), [empty](), [top](#), [its top](guide.md#), [about](/about) and [a site](//example.com/a).\n`,
    });
    assert.deepEqual((await check(cwd)).findings, []);
  });

  test("passes a link to a folder whose only tracked file is folders below it", async () => {
    const cwd = await docsRepo({
      "AGENTS.md":
        "# Rules\n\n[Docs](docs/), [a](docs/a/) and [b](docs/a/b/)\n",
      "docs/a/b/guide.md": guide,
    });
    assert.deepEqual((await check(cwd)).findings, []);
  });

  test("reports a link whose percent-encoding can't be decoded, and one with a colon in its path", async () => {
    const cwd = await docsRepo({
      "AGENTS.md": "# Rules\n\n[Bad](b%E0.md)\n\n[Gone](docs/gone:part.md)\n",
    });
    assert.deepEqual((await check(cwd)).findings, [
      {
        rule: "relative-link",
        file: "AGENTS.md",
        line: 3,
        link: "b%E0.md",
        message: "The link is not valid percent-encoding",
      },
      {
        rule: "relative-link",
        file: "AGENTS.md",
        line: 5,
        link: "docs/gone:part.md",
        message:
          "No file at docs/gone:part.md that git tracks, so a clone wouldn't have it: link a committed file or an external URL",
      },
    ]);
  });

  test("reports a missing file and a missing heading anchor as JSON findings, and exits 1", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": guide,
      "docs/index.md": `${common}# Index\n\n[Gone](gone.md)\n\n[Renamed](guide.md#setup)\n\n[Below](#gone)\n`,
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      "relative-link docs/index.md:9 gone.md",
      "anchor docs/index.md:11 guide.md#setup",
      "anchor docs/index.md:13 #gone",
    ]);
    assert.deepEqual(
      result.findings.map((f) => f.message),
      [
        "No file at docs/gone.md that git tracks, so a clone wouldn't have it: link a committed file or an external URL",
        'No heading in docs/guide.md has the GitHub anchor "#setup"',
        'No heading in docs/index.md has the GitHub anchor "#gone"',
      ],
    );
    assert.equal(result.exitCode, 1);
  });

  test("reports an anchor Obsidian doesn't resolve to the same heading", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": `${common}# Guide\n\n## Set up: first\n\n## Node.js\n`,
      "docs/index.md": `${common}# Index\n\n[Setup](guide.md#set-up-first)\n\n[Node](guide.md#nodejs)\n`,
    });
    const { findings } = await check(cwd);
    assert.deepEqual(brief(findings), [
      "obsidian-anchor docs/index.md:9 guide.md#set-up-first",
      "obsidian-anchor docs/index.md:11 guide.md#nodejs",
    ]);
    assert.equal(
      findings[0]?.message,
      'Obsidian doesn\'t resolve "#set-up-first" to the heading "Set up: first" on line 9; link a heading whose GitHub and Obsidian anchors are the same, such as a single word, or link the file and name the heading in words',
    );
  });

  test("passes an anchor to a heading that ends in punctuation, or that matches an earlier one but for a space", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": `${common}# Guide\n\n## Why?\n\n## Set up\n\n## Setup\n`,
      "docs/index.md": `${common}# Index\n\n[Why](guide.md#why) and [setup](guide.md#setup)\n`,
    });
    assert.deepEqual((await check(cwd)).findings, []);
  });

  test("checks images and link reference definitions too", async () => {
    const cwd = await docsRepo({
      "AGENTS.md":
        "# Rules\n\n![A picture](gone.png)\n\nSee [the guide][guide].\n\n[guide]: gone.md\n",
    });
    assert.deepEqual(brief((await check(cwd)).findings), [
      "relative-link AGENTS.md:3 gone.png",
      "relative-link AGENTS.md:7 gone.md",
    ]);
  });

  test("checks links in root files and SKILL.md files", async () => {
    const cwd = await docsRepo({
      "CONTEXT.md": "# Context\n\n[Gone](docs/gone.md)\n",
      ".claude/skills/thing/SKILL.md": "# Thing\n\n[Gone](../../../gone.md)\n",
    });
    assert.deepEqual(brief((await check(cwd)).findings), [
      "relative-link .claude/skills/thing/SKILL.md:3 ../../../gone.md",
      "relative-link CONTEXT.md:3 docs/gone.md",
    ]);
  });

  test("leaves out untracked files and research-wiki content, but checks the research rules file", async () => {
    const cwd = await docsRepo(
      { "docs/research/AGENTS.md": "# Rules\n\n[Gone](gone.md)\n" },
      {
        "docs/draft.md": "# Draft\n\n[Gone](gone.md)\n",
        "docs/research/wiki/page.md": "# Page\n\n[Gone](gone.md)\n",
      },
    );
    assert.deepEqual(brief((await check(cwd)).findings), [
      "relative-link docs/research/AGENTS.md:3 gone.md",
    ]);
  });

  test("leaves out research-wiki content git tracks", async () => {
    const cwd = await docsRepo({});
    await writeFiles(cwd, {
      "docs/research/wiki/tracked.md": "# Page\n\n[Gone](gone.md)\n",
    });
    git(cwd, "add", "--force", "docs/research/wiki/tracked.md");
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("leaves out the research-wiki content an eval case lays over the fixture wiki, but checks its other files", async () => {
    const cwd = await docsRepo({
      "evals/cases/wiki-ingest/a-case/workspace/docs/research/log.md":
        "# Log\n\n[Page](areas/page.md)\n",
      "evals/cases/wiki-ingest/a-case/workspace/research-out/report.md":
        "# Report\n\n[Gone](gone.md)\n",
      "evals/cases/wiki-ingest/a-case/docs/research/log.md":
        "# Log\n\n[Gone](gone.md)\n",
    });
    assert.deepEqual(brief((await check(cwd)).findings), [
      "relative-link evals/cases/wiki-ingest/a-case/docs/research/log.md:3 gone.md",
      "relative-link evals/cases/wiki-ingest/a-case/workspace/research-out/report.md:3 gone.md",
    ]);
  });

  test("takes a tracked file deleted but not staged as gone, reporting what still names it", async () => {
    const cwd = await docsRepo({
      "AGENTS.md": "# Rules\n\n[Guide](docs/guide.md)\n",
      "docs/guide.md": guide,
      [adrPath]: adr("../../specs/a-thing.md"),
      [specPath]: landedSpec,
    });
    await rm(join(cwd, "docs/guide.md"));
    await rm(join(cwd, specPath));
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      "relative-link AGENTS.md:3 docs/guide.md",
      `front-matter ${adrPath}`,
    ]);
    assert.equal(result.exitCode, 1);
  });

  test("reports a link to a git-ignored file, which clones don't have", async () => {
    const cwd = await docsRepo(
      { "AGENTS.md": "# Rules\n\n[Page](docs/research/wiki/page.md)\n" },
      { "docs/research/wiki/page.md": "# Page\n" },
    );
    assert.deepEqual(brief((await check(cwd)).findings), [
      "relative-link AGENTS.md:3 docs/research/wiki/page.md",
    ]);
  });

  test("reports a link to an untracked file or a folder holding only those, until it is staged", async () => {
    const cwd = await docsRepo(
      {
        "AGENTS.md":
          "# Rules\n\n[Guide](docs/guide.md)\n\n[Install](docs/guide.md#install)\n\n[Docs](docs/)\n",
      },
      { "docs/guide.md": guide },
    );
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      "relative-link AGENTS.md:3 docs/guide.md",
      "relative-link AGENTS.md:5 docs/guide.md#install",
      "relative-link AGENTS.md:7 docs/",
    ]);
    assert.equal(
      result.findings[0]?.message,
      "No file at docs/guide.md that git tracks, so a clone wouldn't have it: link a committed file or an external URL",
    );
    assert.equal(result.exitCode, 1);

    git(cwd, "add", "docs/guide.md");
    const staged = await check(cwd);
    assert.deepEqual(staged.findings, []);
    assert.equal(staged.exitCode, 0);
  });
});

describe("docs check: front matter", () => {
  test("passes a doc with the common front matter, other keys allowed", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": guide.replace("tags:", "owner: me\ntags:"),
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("reports a doc that breaks the common schema once, naming each property at fault, and exits 1", async () => {
    const cwd = await docsRepo({
      "docs/guide.md":
        '---\ntype: ""\ndate: 7 December 2026\ntags: []\n---\n# Guide\n',
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), ["front-matter docs/guide.md"]);
    for (const property of ["type", "status", "date", "tags"]) {
      assert.match(
        result.findings[0]?.message ?? "",
        new RegExp(`\\b${property}: `),
      );
    }
    assert.equal(result.exitCode, 1);
  });

  test("reports a doc with any one of type, status, date or tags missing or bad", async () => {
    for (const [property, ...bad] of [
      ["type", '""', "[how-to]"],
      ["status", '""', "1"],
      ["date", "7 December 2026", "2026-13-07"],
      ["tags", "[]", "how-to", "[1]"],
    ] as const) {
      const line = new RegExp(`^${property}: .*\\n`, "m");
      for (const broken of ["", ...bad.map((v) => `${property}: ${v}\n`)]) {
        const cwd = await docsRepo({
          "docs/guide.md": guide.replace(line, broken),
        });
        const { findings } = await check(cwd);
        const message = broken || `no ${property}`;
        assert.deepEqual(
          brief(findings),
          ["front-matter docs/guide.md"],
          message,
        );
        assert.match(
          findings[0]?.message ?? "",
          new RegExp(`^${property}\\b[^;]*$`),
          message,
        );
      }
    }
  });

  test("reports a doc with no front matter", async () => {
    const cwd = await docsRepo({ "docs/agents/guide.md": "# Guide\n" });
    assert.deepEqual((await check(cwd)).findings, [
      {
        rule: "front-matter",
        file: "docs/agents/guide.md",
        message: "No front matter block at the top of the file",
      },
    ]);
  });

  test("reports a doc whose front matter isn't at the top", async () => {
    const cwd = await docsRepo({ "docs/late.md": `# Late\n\n${common}` });
    assert.deepEqual(brief((await check(cwd)).findings), [
      "front-matter docs/late.md",
    ]);
  });

  test("reports front matter that isn't valid YAML or isn't a mapping, saying so", async () => {
    const cwd = await docsRepo({
      "docs/broken.md": "---\ntags: [a\n---\n# Broken\n",
      "docs/list.md": "---\n- a\n---\n# List\n",
    });
    const { findings } = await check(cwd);
    assert.deepEqual(brief(findings), [
      "front-matter docs/broken.md",
      "front-matter docs/list.md",
    ]);
    assert.match(
      findings[0]?.message ?? "",
      /^Front matter is not valid YAML: \S/,
    );
    assert.match(findings[1]?.message ?? "", /^Invalid input: expected object/);
  });

  test("passes front matter after a byte order mark, closed with trailing spaces, or ending the file", async () => {
    const cwd = await docsRepo({
      "docs/bare.md": common.trimEnd(),
      "docs/marked.md": `\uFEFF${guide}`,
      "docs/spaced.md": common.replace(/---\n$/, "--- \t\n# Spaced\n"),
    });
    assert.deepEqual((await check(cwd)).findings, []);
  });

  test("passes a valid ADR and a valid landed spec", async () => {
    const cwd = await docsRepo({
      [adrPath]: adr("../../specs/a-thing.md"),
      "docs/architecture/decisions/0002-use-another.md": adr(
        issueUrl,
        "proposed",
      ),
      [specPath]: landedSpec,
      [slicedPath]: sliced,
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("reports an ADR that breaks the ADR schema", async () => {
    const cwd = await docsRepo({
      [adrPath]: adr(issueUrl, "current"),
      "docs/architecture/decisions/0002-no-spec.md": adr(
        issueUrl,
        "proposed",
      ).replace(/^spec: .*\n/m, ""),
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      `front-matter ${adrPath}`,
      "front-matter docs/architecture/decisions/0002-no-spec.md",
    ]);
    assert.match(result.findings[0]?.message ?? "", /\bstatus: /);
    assert.match(result.findings[1]?.message ?? "", /\bspec: /);
    assert.equal(result.exitCode, 1);
  });

  test("reports a landed spec that breaks the spec schema", async () => {
    const cwd = await docsRepo({
      [specPath]: landedSpec.replace("status: built", "status: draft"),
      "docs/specs/no-issue.md": landedSpec.replace(/^issue: .*\n/m, ""),
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      `front-matter ${specPath}`,
      "front-matter docs/specs/no-issue.md",
    ]);
    assert.match(result.findings[0]?.message ?? "", /\bstatus: /);
    assert.match(result.findings[1]?.message ?? "", /\bissue: /);
    assert.equal(result.exitCode, 1);
  });

  test("reports a landed spec naming no requirements, an empty list, or a link that isn't relative", async () => {
    const cwd = await docsRepo({
      [slicedPath]: sliced,
      [specPath]: landedSpec.replace(/^requirements: .*\n/m, ""),
      "docs/specs/empty.md": landedSpec.replace(
        /^requirements: .*$/m,
        "requirements: []",
      ),
      "docs/specs/absolute.md": landedSpec.replace(
        /^requirements: .*$/m,
        `requirements: ["${issueUrl}", /docs/requirements/0001-a.md]`,
      ),
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      `front-matter ${specPath}`,
      "front-matter docs/specs/absolute.md",
      "front-matter docs/specs/empty.md",
    ]);
    for (const finding of result.findings)
      assert.match(finding.message, /\brequirements(\.\d+)?: /);
    assert.equal(result.exitCode, 1);
  });

  test("passes a valid feature file, and reports one that breaks the feature schema", async () => {
    const entryPoints = "entry-points: [npm test]";
    const tests = "tests: [{ file: tests/a.test.ts, name: it works }]";
    const feature = (...lines: string[]) =>
      `${[
        "---",
        "type: feature",
        "status: current",
        "date: 2026-12-08",
        "tags: [feature]",
        ...lines,
        "---",
      ].join("\n")}\n# A feature\n`;
    const folder = "docs/guides/reference/features";
    const cwd = await docsRepo({
      [`${folder}/a-valid.md`]: feature(entryPoints, tests),
      [`${folder}/b-none.md`]: feature(),
      [`${folder}/c-empty.md`]: feature("entry-points: []", "tests: []"),
      [`${folder}/d-type.md`]: feature(entryPoints, tests).replace(
        "type: feature",
        "type: reference",
      ),
      [`${folder}/e-outside.md`]: feature(
        entryPoints,
        tests.replace("tests/a.test.ts", "../a.test.ts"),
      ),
      "docs/guides/reference/other.md": common,
    });
    const result = await check(cwd);
    assert.deepEqual(
      result.findings.map((f) => [
        f.file.slice(folder.length + 1),
        [...f.message.matchAll(/(?:^|; )([\w.-]+): /g)].map((m) => m[1]),
      ]),
      [
        ["b-none.md", ["entry-points", "tests"]],
        ["c-empty.md", ["entry-points", "tests"]],
        ["d-type.md", ["type"]],
        ["e-outside.md", ["tests.0.file"]],
      ],
    );
    assert.equal(result.exitCode, 1);
  });

  test("reports an ADR naming a landed spec that doesn't exist", async () => {
    const cwd = await docsRepo({
      [adrPath]: adr("../../specs/gone.md"),
      [specPath]: landedSpec,
      [slicedPath]: sliced,
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [`front-matter ${adrPath}`]);
    assert.match(
      result.findings[0]?.message ?? "",
      /\bspec: .*docs\/specs\/gone\.md/,
    );
    assert.equal(result.exitCode, 1);
  });

  test("reports an ADR naming an untracked landed spec, until it is staged", async () => {
    const cwd = await docsRepo(
      { [adrPath]: adr("../../specs/a-thing.md"), [slicedPath]: sliced },
      { [specPath]: landedSpec },
    );
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [`front-matter ${adrPath}`]);
    assert.equal(
      result.findings[0]?.message,
      "spec: No landed spec at docs/specs/a-thing.md that git tracks",
    );
    assert.equal(result.exitCode, 1);

    git(cwd, "add", specPath);
    const staged = await check(cwd);
    assert.deepEqual(staged.findings, []);
    assert.equal(staged.exitCode, 0);
  });

  test("leaves out AGENTS.md files, templates, research-wiki content, untracked files and docs outside docs/", async () => {
    const cwd = await docsRepo(
      {
        "CONTEXT.md": "# Context\n",
        "docs/architecture/AGENTS.md": "# Rules\n",
        "docs/specs/AGENTS.md": "# Rules\n",
        "docs/research/AGENTS.md": "# Rules\n",
        "docs/templates/docs/adr.md": "---\ndate: {{date}}\n---\n# ADR\n",
        "docs/templates/product/brief.md": "# Brief\n",
      },
      {
        "docs/draft.md": "# Draft\n",
        "docs/research/wiki/page.md": "# Page\n",
      },
    );
    await writeFiles(cwd, { "docs/research/wiki/tracked.md": "# Page\n" });
    git(cwd, "add", "--force", "docs/research/wiki/tracked.md");
    assert.deepEqual((await check(cwd)).findings, []);
  });
});

describe("docs check: requirements and business rules", () => {
  const record = (fields: Record<string, string | undefined>) =>
    `${[
      "---",
      ...Object.entries(fields)
        .filter(([, value]) => value !== undefined)
        .map(([key, value]) => `${key}: ${value}`),
      "---",
    ].join("\n")}\n# A record\n`;

  const requirement = (fields: Record<string, string | undefined> = {}) =>
    record({
      type: "requirement",
      id: "REQ-0001",
      level: "solution",
      category: "functional",
      priority: "must",
      originator: "Jarrod Rehbein",
      status: "draft",
      date: "2026-12-14",
      tags: "[requirement]",
      ...fields,
    });

  const rule = (fields: Record<string, string | undefined> = {}) =>
    record({
      type: "business-rule",
      id: "BR-0001",
      originator: "Jarrod Rehbein",
      status: "draft",
      source: `"${issueUrl}"`,
      date: "2026-12-14",
      tags: "[business-rule]",
      ...fields,
    });

  const requirements = "docs/requirements";
  const rules = "docs/requirements/business-rules";

  const specIssueUrl = "https://github.com/rehbeinjarrod/scorpion/issues/98";
  const proposedAdr = adr(specIssueUrl, "proposed");

  async function faults(tracked: Record<string, string>) {
    const result = await check(await docsRepo(tracked));
    return {
      exitCode: result.exitCode,
      faults: result.findings.map((f) => [
        f.file,
        [...f.message.matchAll(/(?:^|; )([\w.-]+): /g)].map((m) => m[1]),
      ]),
    };
  }

  test("passes a valid requirement and business rule, each with every optional field, and leaves out the rules file", async () => {
    const result = await check(
      await docsRepo({
        [`${requirements}/AGENTS.md`]: "# Rules\n",
        [`${requirements}/0001-a-need.md`]: requirement(),
        [`${requirements}/0002-fast.md`]: requirement({
          id: "REQ-0002",
          category: "non-functional",
          quality: "performance-efficiency",
          priority: "should",
          status: "superseded",
          "superseded-by": "0003-faster.md",
          "derives-from":
            "[0001-a-need.md, ../architecture/decisions/0001-use-a-thing.md]",
          "depends-on": "[0001-a-need.md]",
          rules: "[business-rules/0001-a-rule.md]",
        }),
        [`${requirements}/0003-faster.md`]: requirement({
          id: "REQ-0003",
          level: "stakeholder",
          category: undefined,
          priority: "could",
          status: "approved",
        }),
        [`${requirements}/0004-never.md`]: requirement({
          id: "REQ-0004",
          level: "transition",
          category: "constraint",
          priority: "wont",
          status: "retired",
          "derives-from": "[../architecture/decisions/0001-use-a-thing.md]",
        }),
        [adrPath]: proposedAdr,
        [`${rules}/0001-a-rule.md`]: rule(),
        [`${rules}/0002-another.md`]: rule({
          id: "BR-0002",
          status: "superseded",
          "superseded-by": "0001-a-rule.md",
          source: "../../architecture/decisions/0001-use-a-thing.md",
        }),
      }),
    );
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("reports a requirement that breaks the requirement schema, naming each property at fault", async () => {
    assert.deepEqual(
      await faults({
        [`${requirements}/0001-a.md`]: requirement({
          type: "doc",
          level: "system",
          priority: "high",
          status: "accepted",
        }),
        [`${requirements}/0002-b.md`]: requirement({
          id: "REQ-0002",
          originator: '" "',
          date: undefined,
          tags: undefined,
        }),
        [`${requirements}/0003-c.md`]: requirement({
          id: "REQ-0003",
          spec: `"${issueUrl}"`,
          "derives-from": `["${issueUrl}"]`,
        }),
        [`${requirements}/0004-d.md`]: requirement({
          id: "REQ-0004",
          originator: undefined,
        }),
      }),
      {
        exitCode: 1,
        faults: [
          [
            `${requirements}/0001-a.md`,
            ["type", "level", "priority", "status"],
          ],
          [`${requirements}/0002-b.md`, ["originator", "date", "tags"]],
          [`${requirements}/0003-c.md`, ["derives-from.0"]],
          [`${requirements}/0004-d.md`, ["originator"]],
        ],
      },
    );
  });

  test("reports a requirement whose front matter has a field the schema lacks, such as spec", async () => {
    const result = await check(
      await docsRepo({
        [`${requirements}/0001-a.md`]: requirement({ spec: `"${issueUrl}"` }),
      }),
    );
    assert.equal(result.findings.length, 1);
    assert.match(result.findings[0]?.message ?? "", /\bspec\b/);
    assert.equal(result.exitCode, 1);
  });

  test("reports a solution or transition requirement with no category, and a business or stakeholder one with one", async () => {
    assert.deepEqual(
      await faults({
        [`${requirements}/0001-a.md`]: requirement({ category: undefined }),
        [`${requirements}/0002-b.md`]: requirement({
          id: "REQ-0002",
          level: "transition",
          category: undefined,
        }),
        [`${requirements}/0003-c.md`]: requirement({
          id: "REQ-0003",
          level: "business",
        }),
        [`${requirements}/0004-d.md`]: requirement({
          id: "REQ-0004",
          level: "stakeholder",
        }),
        [`${requirements}/0005-e.md`]: requirement({
          id: "REQ-0005",
          category: "behavioural",
        }),
      }),
      {
        exitCode: 1,
        faults: [
          [`${requirements}/0001-a.md`, ["category"]],
          [`${requirements}/0002-b.md`, ["category"]],
          [`${requirements}/0003-c.md`, ["category"]],
          [`${requirements}/0004-d.md`, ["category"]],
          [`${requirements}/0005-e.md`, ["category"]],
        ],
      },
    );
  });

  test("reports a non-functional requirement with no quality, and any other with one", async () => {
    assert.deepEqual(
      await faults({
        [`${requirements}/0001-a.md`]: requirement({
          category: "non-functional",
        }),
        [`${requirements}/0002-b.md`]: requirement({
          id: "REQ-0002",
          quality: "security",
        }),
        [`${requirements}/0003-c.md`]: requirement({
          id: "REQ-0003",
          level: "business",
          category: undefined,
          quality: "security",
        }),
        [`${requirements}/0004-d.md`]: requirement({
          id: "REQ-0004",
          category: "non-functional",
          quality: "functional-suitability",
        }),
      }),
      {
        exitCode: 1,
        faults: [
          [`${requirements}/0001-a.md`, ["quality"]],
          [`${requirements}/0002-b.md`, ["quality"]],
          [`${requirements}/0003-c.md`, ["quality"]],
          [`${requirements}/0004-d.md`, ["quality"]],
        ],
      },
    );
  });

  test("reports superseded-by on a record that isn't superseded, and a superseded record without it", async () => {
    assert.deepEqual(
      await faults({
        [`${requirements}/0001-a.md`]: requirement({
          "superseded-by": "0002-b.md",
        }),
        [`${requirements}/0002-b.md`]: requirement({
          id: "REQ-0002",
          status: "superseded",
        }),
        [`${rules}/0001-a.md`]: rule({
          status: "approved",
          "superseded-by": "0002-b.md",
        }),
        [`${rules}/0002-b.md`]: rule({ id: "BR-0002", status: "superseded" }),
      }),
      {
        exitCode: 1,
        faults: [
          [`${requirements}/0001-a.md`, ["superseded-by"]],
          [`${requirements}/0002-b.md`, ["superseded-by"]],
          [`${rules}/0001-a.md`, ["superseded-by"]],
          [`${rules}/0002-b.md`, ["superseded-by"]],
        ],
      },
    );
  });

  test("reports a business rule that breaks the business-rule schema, or carries a classification", async () => {
    const result = await faults({
      [`${rules}/0001-a.md`]: rule({ source: undefined, status: "accepted" }),
      [`${rules}/0002-b.md`]: rule({ id: "BR-0002", source: '""' }),
      [`${rules}/0003-c.md`]: rule({
        id: "BR-0003",
        type: "requirement",
        originator: undefined,
      }),
    });
    assert.deepEqual(result, {
      exitCode: 1,
      faults: [
        [`${rules}/0001-a.md`, ["status", "source"]],
        [`${rules}/0002-b.md`, ["source"]],
        [`${rules}/0003-c.md`, ["type", "originator"]],
      ],
    });

    const classified = await check(
      await docsRepo({
        [`${rules}/0001-a.md`]: rule({ level: "solution", priority: "must" }),
      }),
    );
    assert.equal(classified.findings.length, 1);
    assert.match(classified.findings[0]?.message ?? "", /\blevel\b/);
    assert.match(classified.findings[0]?.message ?? "", /\bpriority\b/);
  });

  test("reports an id that doesn't match its file's number or kind, and a record whose file has no number", async () => {
    const result = await check(
      await docsRepo({
        [`${requirements}/0001-a.md`]: requirement({ id: "REQ-0002" }),
        [`${requirements}/0002-b.md`]: requirement({ id: "BR-0002" }),
        [`${requirements}/a-need.md`]: requirement(),
        [`${requirements}/v2-0001-a.md`]: requirement(),
        [`${rules}/0007-a.md`]: rule(),
        [`${rules}/0002-b.md`]: rule({ id: "REQ-0002" }),
      }),
    );
    assert.deepEqual(
      result.findings.map((f) => [f.file, f.message]),
      [
        [
          `${requirements}/0001-a.md`,
          "id: REQ-0002 doesn't match the file's number; must be REQ-0001",
        ],
        [`${requirements}/0002-b.md`, "id: Must be REQ-NNNN"],
        [
          `${requirements}/a-need.md`,
          "File name must be NNNN-<slug>.md, where NNNN is the number in its id",
        ],
        [`${rules}/0002-b.md`, "id: Must be BR-NNNN"],
        [
          `${rules}/0007-a.md`,
          "id: BR-0001 doesn't match the file's number; must be BR-0007",
        ],
        [
          `${requirements}/v2-0001-a.md`,
          "File name must be NNNN-<slug>.md, where NNNN is the number in its id",
        ],
      ],
    );
    assert.equal(result.exitCode, 1);
  });

  async function linkFindings(tracked: Record<string, string>) {
    const result = await check(await docsRepo(tracked));
    return {
      exitCode: result.exitCode,
      findings: result.findings.map((f) =>
        "line" in f
          ? [f.rule, `${f.file}:${f.line}`, f.message]
          : [f.rule, f.file, f.message],
      ),
    };
  }

  test("reports a derives-from, depends-on or rules link to the wrong kind of record", async () => {
    assert.deepEqual(
      await linkFindings({
        [adrPath]: proposedAdr,
        "docs/guide.md": guide,
        [`${requirements}/0001-a.md`]: requirement({
          "derives-from": `[0002-b.md, ../architecture/decisions/0001-use-a-thing.md, business-rules/0001-a.md, ../guide.md]`,
          "depends-on": `[0002-b.md, ../architecture/decisions/0001-use-a-thing.md, AGENTS.md]`,
          rules: "[business-rules/0001-a.md, 0002-b.md]",
        }),
        [`${requirements}/AGENTS.md`]: "# Rules\n",
        [`${requirements}/0002-b.md`]: requirement({ id: "REQ-0002" }),
        [`${rules}/0001-a.md`]: rule(),
      }),
      {
        exitCode: 1,
        findings: [
          [
            "record-link",
            `${requirements}/0001-a.md`,
            `derives-from: ${rules}/0001-a.md is a business rule; must be a requirement or an ADR`,
          ],
          [
            "record-link",
            `${requirements}/0001-a.md`,
            "derives-from: docs/guide.md is no record; must be a requirement or an ADR",
          ],
          [
            "record-link",
            `${requirements}/0001-a.md`,
            `depends-on: ${adrPath} is an ADR; must be a requirement`,
          ],
          [
            "record-link",
            `${requirements}/0001-a.md`,
            `depends-on: ${requirements}/AGENTS.md is no record; must be a requirement`,
          ],
          [
            "record-link",
            `${requirements}/0001-a.md`,
            `rules: ${requirements}/0002-b.md is a requirement; must be a business rule`,
          ],
        ],
      },
    );
  });

  test("reports a superseded-by to a different kind of record or to itself", async () => {
    assert.deepEqual(
      await linkFindings({
        [`${requirements}/0001-a.md`]: requirement({
          status: "superseded",
          "superseded-by": "0001-a.md",
        }),
        [`${requirements}/0002-b.md`]: requirement({
          id: "REQ-0002",
          status: "superseded",
          "superseded-by": "business-rules/0001-a.md",
        }),
        [`${requirements}/0003-c.md`]: requirement({
          id: "REQ-0003",
          status: "superseded",
          "superseded-by": "0004-d.md",
        }),
        [`${requirements}/0004-d.md`]: requirement({ id: "REQ-0004" }),
        [`${rules}/0001-a.md`]: rule({
          status: "superseded",
          "superseded-by": "../0004-d.md",
        }),
        [`${rules}/0002-b.md`]: rule({
          id: "BR-0002",
          status: "superseded",
          "superseded-by": "0002-b.md",
        }),
        [`${rules}/0003-c.md`]: rule({
          id: "BR-0003",
          status: "superseded",
          "superseded-by": "0001-a.md",
        }),
      }),
      {
        exitCode: 1,
        findings: [
          [
            "record-link",
            `${requirements}/0001-a.md`,
            "superseded-by: Names the record itself; must name the record that replaced it",
          ],
          [
            "record-link",
            `${requirements}/0002-b.md`,
            `superseded-by: ${rules}/0001-a.md is a business rule; must be a requirement`,
          ],
          [
            "record-link",
            `${rules}/0001-a.md`,
            `superseded-by: ${requirements}/0004-d.md is a requirement; must be a business rule`,
          ],
          [
            "record-link",
            `${rules}/0002-b.md`,
            "superseded-by: Names the record itself; must name the record that replaced it",
          ],
        ],
      },
    );
  });

  test("reports a link field naming a record that git doesn't track", async () => {
    assert.deepEqual(
      await linkFindings({
        [`${requirements}/0001-a.md`]: requirement({
          "depends-on": "[0009-gone.md, 0010-%zz.md]",
          rules: "[business-rules/0009-gone.md]",
        }),
        [`${rules}/0001-a.md`]: rule({
          source: "../../architecture/decisions/0009-gone.md",
        }),
      }),
      {
        exitCode: 1,
        findings: [
          [
            "record-link",
            `${requirements}/0001-a.md`,
            `depends-on: No file at ${requirements}/0009-gone.md that git tracks`,
          ],
          [
            "record-link",
            `${requirements}/0001-a.md`,
            "depends-on: The link is not valid percent-encoding",
          ],
          [
            "record-link",
            `${requirements}/0001-a.md`,
            `rules: No file at ${rules}/0009-gone.md that git tracks`,
          ],
          [
            "record-link",
            `${rules}/0001-a.md`,
            "source: No file at docs/architecture/decisions/0009-gone.md that git tracks",
          ],
        ],
      },
    );
  });

  test("reports a cycle in depends-on, including a requirement that depends on itself", async () => {
    assert.deepEqual(
      await linkFindings({
        [`${requirements}/0001-a.md`]: requirement({
          "depends-on": "[0002-b.md]",
        }),
        [`${requirements}/0002-b.md`]: requirement({
          id: "REQ-0002",
          "depends-on": "[0005-e.md, 0003-c.md]",
        }),
        [`${requirements}/0003-c.md`]: requirement({
          id: "REQ-0003",
          "depends-on": "[0001-a.md]",
        }),
        [`${requirements}/0004-d.md`]: requirement({
          id: "REQ-0004",
          "depends-on": "[0004-d.md]",
        }),
        [`${requirements}/0005-e.md`]: requirement({ id: "REQ-0005" }),
        [`${requirements}/0006-f.md`]: requirement({
          id: "REQ-0006",
          "depends-on": "[0001-a.md, 0005-e.md]",
        }),
      }),
      {
        exitCode: 1,
        findings: [
          [
            "depends-on-cycle",
            `${requirements}/0001-a.md`,
            `depends-on: Forms a cycle, ${requirements}/0001-a.md → ${requirements}/0002-b.md → ${requirements}/0003-c.md → ${requirements}/0001-a.md, so the requirements can't be ordered`,
          ],
          [
            "depends-on-cycle",
            `${requirements}/0004-d.md`,
            `depends-on: Forms a cycle, ${requirements}/0004-d.md → ${requirements}/0004-d.md, so the requirements can't be ordered`,
          ],
        ],
      },
    );
  });

  test("reports a constraint with neither a business rule in rules nor an ADR in derives-from", async () => {
    const constraint = (id: string, fields: Record<string, string> = {}) =>
      requirement({ id, category: "constraint", ...fields });
    assert.deepEqual(
      await linkFindings({
        [adrPath]: proposedAdr,
        [`${rules}/0001-a.md`]: rule(),
        [`${requirements}/0001-a.md`]: constraint("REQ-0001"),
        [`${requirements}/0002-b.md`]: constraint("REQ-0002", {
          "derives-from": "[0001-a.md]",
          "depends-on": "[0001-a.md]",
        }),
        [`${requirements}/0003-c.md`]: constraint("REQ-0003", {
          rules: "[business-rules/0001-a.md]",
        }),
        [`${requirements}/0004-d.md`]: constraint("REQ-0004", {
          "derives-from":
            "[0001-a.md, ../architecture/decisions/0001-use-a-thing.md]",
        }),
        [`${requirements}/0005-e.md`]: requirement({ id: "REQ-0005" }),
        [`${requirements}/0006-f.md`]: constraint("REQ-0006", {
          "derives-from": "[business-rules/0001-a.md]",
        }),
      }),
      {
        exitCode: 1,
        findings: [
          [
            "constraint-source",
            `${requirements}/0001-a.md`,
            "category: A constraint names its source, a business rule in rules or an ADR in derives-from",
          ],
          [
            "constraint-source",
            `${requirements}/0002-b.md`,
            "category: A constraint names its source, a business rule in rules or an ADR in derives-from",
          ],
          [
            "record-link",
            `${requirements}/0006-f.md`,
            `derives-from: ${rules}/0001-a.md is a business rule; must be a requirement or an ADR`,
          ],
          [
            "constraint-source",
            `${requirements}/0006-f.md`,
            "category: A constraint names its source, a business rule in rules or an ADR in derives-from",
          ],
        ],
      },
    );
  });

  test("reports a landed spec whose requirements link to anything but a requirement git tracks", async () => {
    assert.deepEqual(
      await linkFindings({
        [adrPath]: proposedAdr,
        [`${requirements}/0001-a.md`]: requirement(),
        [`${requirements}/AGENTS.md`]: "# Rules\n",
        [`${rules}/0001-a.md`]: rule({ source: "../0001-a.md" }),
        [specPath]: landedSpec.replace(
          /^requirements: .*$/m,
          "requirements: [../requirements/0001-a.md, b-thing.md, ../requirements/business-rules/0001-a.md, ../architecture/decisions/0001-use-a-thing.md, ../requirements/AGENTS.md, ../requirements/0009-gone.md]",
        ),
        "docs/specs/b-thing.md": landedSpec,
      }),
      {
        exitCode: 1,
        findings: [
          [
            "record-link",
            specPath,
            "requirements: docs/specs/b-thing.md is a spec; must be a requirement",
          ],
          [
            "record-link",
            specPath,
            `requirements: ${rules}/0001-a.md is a business rule; must be a requirement`,
          ],
          [
            "record-link",
            specPath,
            `requirements: ${adrPath} is an ADR; must be a requirement`,
          ],
          [
            "record-link",
            specPath,
            `requirements: ${requirements}/AGENTS.md is no record; must be a requirement`,
          ],
          [
            "record-link",
            specPath,
            `requirements: No file at ${requirements}/0009-gone.md that git tracks`,
          ],
        ],
      },
    );
  });

  test("reports a requirement or business rule linking to a landed spec or a spec's issue, in front matter or body", async () => {
    const otherSpecIssue =
      "https://github.com/rehbeinjarrod/scorpion/issues/97";
    assert.deepEqual(
      await linkFindings({
        [specPath]: landedSpec,
        [adrPath]: `${proposedAdr}\nFrom [the spec](../../specs/a-thing.md).\n`,
        "docs/architecture/decisions/0002-use-another.md": adr(
          otherSpecIssue,
          "proposed",
        ),
        "docs/guide.md": `${guide}\n[spec](specs/a-thing.md) and [issue](${issueUrl}).\n`,
        [`${requirements}/0001-a.md`]: `${requirement({
          "derives-from": "[../specs/a-thing.md]",
        })}\nSee [the spec](../specs/a-thing.md), [its issue](${issueUrl}/) and [another](${specIssueUrl}#issuecomment-1).\n\n<${otherSpecIssue}>\n\nAnd [a decision](https://github.com/rehbeinjarrod/scorpion/issues/5), [a redirect](https://example.com/r?to=${issueUrl}).\n`,
        [`${rules}/0001-a.md`]: rule({ source: "../../specs/a-thing.md" }),
        [`${rules}/0002-b.md`]: rule({ id: "BR-0002" }),
        [`${rules}/0003-c.md`]: rule({
          id: "BR-0003",
          source: `"${specIssueUrl}"`,
        }),
        [`${rules}/0004-d.md`]: rule({
          id: "BR-0004",
          source: '"https://github.com/rehbeinjarrod/scorpion/issues/5"',
        }),
      }),
      {
        exitCode: 1,
        findings: [
          [
            "spec-link",
            `${requirements}/0001-a.md`,
            `derives-from: ${specPath} is a spec; a requirement or business rule never names one`,
          ],
          [
            "spec-link",
            `${requirements}/0001-a.md:15`,
            `${specPath} is a spec; a requirement or business rule never names one`,
          ],
          [
            "spec-link",
            `${requirements}/0001-a.md:15`,
            `${issueUrl}/ is a spec's issue; a requirement or business rule never names one`,
          ],
          [
            "spec-link",
            `${requirements}/0001-a.md:15`,
            `${specIssueUrl}#issuecomment-1 is a spec's issue; a requirement or business rule never names one`,
          ],
          [
            "spec-link",
            `${requirements}/0001-a.md:17`,
            `${otherSpecIssue} is a spec's issue; a requirement or business rule never names one`,
          ],
          [
            "spec-link",
            `${rules}/0001-a.md`,
            `source: ${specPath} is a spec; a requirement or business rule never names one`,
          ],
          [
            "spec-link",
            `${rules}/0002-b.md`,
            `source: ${issueUrl} is a spec's issue; a requirement or business rule never names one`,
          ],
          [
            "spec-link",
            `${rules}/0003-c.md`,
            `source: ${specIssueUrl} is a spec's issue; a requirement or business rule never names one`,
          ],
        ],
      },
    );
  });
  test("reports a spec link in the body of a record that breaks its schema", async () => {
    const result = await check(
      await docsRepo({
        [specPath]: landedSpec,
        [`${requirements}/0001-a.md`]: `${requirement({ priority: "high" })}\nSee [the spec](../specs/a-thing.md).\n`,
      }),
    );
    assert.deepEqual(
      result.findings.map((f) => [f.rule, f.file]),
      [
        ["front-matter", `${requirements}/0001-a.md`],
        ["spec-link", `${requirements}/0001-a.md`],
      ],
    );
  });
});

describe("docs check: doc names", () => {
  test("reports a doc whose file name isn't kebab-case, and exits 1", async () => {
    const paths = [
      ".claude/skills/thing/My_Steps.md",
      "docs/-guide.md",
      "docs/Guide.md",
      "docs/a--b.md",
      "docs/camelCase.md",
      "docs/guide-.md",
      "docs/guide.MD",
      "docs/guide.md.md",
      "docs/my.guide.md",
      "docs/snake_case.md",
      "docs/two words.md",
    ];
    const cwd = await docsRepo(
      Object.fromEntries(paths.map((path) => [path, guide])),
    );
    const result = await check(cwd);
    assert.deepEqual(
      brief(result.findings),
      paths.map((path) => `doc-name ${path}`),
    );
    assert.match(result.findings[0]?.message ?? "", /kebab-case/);
    assert.equal(result.exitCode, 1);
  });

  test("passes kebab-case names, whatever their folders are called", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": guide,
      "docs/My Folder/0001-use-a-thing.md": guide,
    });
    const result = await check(cwd);
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("passes the fixed names in exactly their case", async () => {
    const cwd = await docsRepo({
      "AGENTS.md": "# Rules\n",
      "CLAUDE.md": "@AGENTS.md\n",
      "CONTEXT.md": "# Context\n",
      "README.md": "# Readme\n",
      ".claude/skills/thing/SKILL.md": "# Thing\n",
    });
    assert.deepEqual((await check(cwd)).findings, []);
  });

  test("reports a fixed name in any other case, naming the right one", async () => {
    const cwd = await docsRepo({
      "a/agents.md": "# Rules\n",
      "b/Claude.md": "# Rules\n",
      "c/context.md": "# Context\n",
      "d/Readme.md": "# Readme\n",
      "e/skill.md": "# Thing\n",
    });
    const result = await check(cwd);
    assert.deepEqual(brief(result.findings), [
      "doc-name a/agents.md",
      "doc-name b/Claude.md",
      "doc-name c/context.md",
      "doc-name d/Readme.md",
      "doc-name e/skill.md",
    ]);
    assert.match(result.findings[0]?.message ?? "", /AGENTS\.md/);
    assert.equal(result.exitCode, 1);
  });

  test("leaves out untracked files, research-wiki content and files that aren't docs", async () => {
    const cwd = await docsRepo(
      { "docs/My_Data.json": "{}\n", "docs/My_Page.mdx": "# Page\n" },
      { "docs/My Draft.md": "# Draft\n" },
    );
    await writeFiles(cwd, { "docs/research/wiki/My Page.md": "# Page\n" });
    git(cwd, "add", "--force", "docs/research/wiki/My Page.md");
    assert.deepEqual((await check(cwd)).findings, []);
  });
});

describe("docs check: wikilinks", () => {
  async function checkLines(...lines: string[]) {
    return check(
      await docsRepo({
        "CONTEXT.md": "# Context\n",
        "docs/guides/guide.md": guide,
        "docs/index.md": `${common}${lines.join("\n")}\n`,
      }),
    );
  }

  test("reports a wikilink to a committed doc: plain, with an alias, with a heading and as an embed", async () => {
    const result = await checkLines(
      "See [[guide]].",
      "See [[guide|the guide]].",
      "See [[guide#Install]] and [[guide#Install|installing]].",
      "![[guide]]",
    );
    assert.deepEqual(brief(result.findings), [
      "wikilink docs/index.md:7 [[guide]]",
      "wikilink docs/index.md:8 [[guide|the guide]]",
      "wikilink docs/index.md:9 [[guide#Install]]",
      "wikilink docs/index.md:9 [[guide#Install|installing]]",
      "wikilink docs/index.md:10 ![[guide]]",
    ]);
    assert.match(result.findings[0]?.message ?? "", /guides\/guide\.md/);
    assert.equal(result.exitCode, 1);
  });

  test("reports a wikilink whose alias or heading holds brackets", async () => {
    const result = await checkLines(
      "See [[guide|the [x] guide]] and [[guide#Install [x] now]].",
      "Strip [[ or [[guide]].",
    );
    assert.deepEqual(brief(result.findings), [
      "wikilink docs/index.md:7 [[guide|the [x] guide]]",
      "wikilink docs/index.md:7 [[guide#Install [x] now]]",
      "wikilink docs/index.md:8 [[guide]]",
    ]);
  });

  test("matches the target by file name or path, with or without .md, in any case", async () => {
    const links = [
      "[[guide.md]]",
      "[[ guide ]]",
      "[[Guide]]",
      "[[guides/guide]]",
      "[[docs/guides/guide.md]]",
      "[[/docs/guides/guide]]",
      "[[docs/./guides/guide]]",
      "[[./guides/guide]]",
      "[[../CONTEXT]]",
      "[[context]]",
    ];
    const result = await checkLines(...links);
    assert.deepEqual(
      brief(result.findings),
      links.map((link, i) => `wikilink docs/index.md:${i + 7} ${link}`),
    );
  });

  test("reports a wikilink in a table, where its alias's bar is escaped, and in front matter", async () => {
    const cwd = await docsRepo({
      "docs/guide.md": guide,
      "docs/index.md": `${common.replace("tags:", 'related: "[[guide]]"\ntags:')}| A |\n|---|\n| [[guide\\|the guide]] |\n`,
    });
    assert.deepEqual(brief((await check(cwd)).findings), [
      "wikilink docs/index.md:5 [[guide]]",
      "wikilink docs/index.md:10 [[guide\\|the guide]]",
    ]);
  });

  test("passes a wikilink whose target names no doc", async () => {
    const result = await checkLines(
      "Set *Use [[Wikilinks]]* off, and strip `[[ ]]` or [[ ]].",
      "[[uide]] [[other/guide]] [[guides]] [[#Install]] ![[guide.png]]",
      "[[../guide]] [[./guide]] [[../other/guide.md]]",
    );
    assert.deepEqual(result.findings, []);
    assert.equal(result.exitCode, 0);
  });

  test("passes a wikilink in a code span or code block, but not one beside it", async () => {
    const result = await checkLines(
      "Write `[[guide]]` or ``![[guide]]``.",
      "",
      "```md",
      "[[guide]]",
      "```",
      "",
      "    [[guide]]",
      "",
      "Not `code` [[guide]].",
    );
    assert.deepEqual(brief(result.findings), [
      "wikilink docs/index.md:15 [[guide]]",
    ]);
    const around = await checkLines("[[guide]] before `code`![[guide]]");
    assert.deepEqual(brief(around.findings), [
      "wikilink docs/index.md:7 [[guide]]",
      "wikilink docs/index.md:7 ![[guide]]",
    ]);
  });

  test("names the doc beside the file when others have the same name", async () => {
    const cwd = await docsRepo({
      "docs/a/guide.md": guide,
      "docs/b/guide.md": guide,
      "docs/b/index.md": `${common}[[guide]]\n`,
    });
    assert.deepEqual(
      (await check(cwd)).findings.map((f) => f.message),
      [
        "A wikilink to docs/b/guide.md; write a Markdown link to guide.md instead",
      ],
    );
  });

  test("passes a wikilink to an untracked doc, until it is staged", async () => {
    const cwd = await docsRepo(
      { "AGENTS.md": "# Rules\n\n[[guide]]\n" },
      { "docs/guide.md": guide },
    );
    assert.deepEqual((await check(cwd)).findings, []);
    git(cwd, "add", "docs/guide.md");
    assert.deepEqual(brief((await check(cwd)).findings), [
      "wikilink AGENTS.md:3 [[guide]]",
    ]);
  });
});

describe("docs check: the command", () => {
  test("prints usage and exits 2 on anything but check", async () => {
    const cwd = await docsRepo({});
    for (const args of [[], ["nope"], ["check", "extra"]]) {
      const result = await runDocs({
        args,
        repoRoot: cwd,
        childEnv: cleanEnv(),
      });
      assert.equal(result.exitCode, 2, args.join(" "));
      assert.equal(result.stdout, "");
      assert.match(result.stderr, /Usage: docs check/);
    }
  });

  test("exits 2 outside a git repo", async () => {
    const cwd = await makeTempFolder("docs");
    const result = await runDocs({
      args: ["check"],
      repoRoot: cwd,
      childEnv: cleanEnv({ GIT_CEILING_DIRECTORIES: dirname(cwd) }),
    });
    assert.equal(result.exitCode, 2);
    assert.equal(result.stdout, "");
    assert.match(result.stderr, /git/);
  });
});

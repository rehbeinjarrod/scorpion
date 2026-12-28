import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, globSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { isMapping, readFrontMatter } from "../src/markdown/front-matter.ts";
import { feature } from "../src/schemas/feature.ts";
import { storyLedger } from "../src/schemas/ledger.ts";
import { section as markdownSection } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

function sectionOf(text: string, heading: string) {
  return text.split(heading)[1]?.split(/^#{1,3} /m)[0] ?? "";
}

function codeSection() {
  return sectionOf(
    readFileSync(join(repoRoot, "AGENTS.md"), "utf8"),
    "## Code\n",
  );
}

function commandRow(command: string) {
  const row = codeSection()
    .split("\n")
    .find((line) => line.startsWith(`| \`${command}\` |`));
  assert.ok(row, `AGENTS.md's commands table has no ${command} row`);
  return row;
}

function commandRows() {
  return codeSection()
    .split("\n")
    .filter((line) => line.startsWith("| `"));
}

function git(...args: string[]) {
  return spawnSync("git", args, { cwd: repoRoot, encoding: "utf8" });
}

describe("committed docs", () => {
  for (const path of [
    "CONTEXT.md",
    "docs/requirements/AGENTS.md",
    "docs/research/AGENTS.md",
    "docs/specs/AGENTS.md",
  ]) {
    test(`${path} exists, git tracks it and doesn't ignore it`, () => {
      assert.ok(existsSync(join(repoRoot, path)), `${path} is missing`);
      assert.equal(
        git("ls-files", "--error-unmatch", path).status,
        0,
        `git doesn't track ${path}`,
      );
      const ignored = git("check-ignore", "--no-index", "--quiet", path);
      assert.equal(ignored.status, 1, `git check-ignore: ${ignored.status}`);
    });
  }

  test("the root AGENTS.md says research output is a report to capture, then ingest, by the wiki's rules", () => {
    const agents = readFileSync(join(repoRoot, "AGENTS.md"), "utf8");
    const rule = agents
      .split("\n")
      .find((line) => /research output is a report/i.test(line));

    assert.ok(rule, "AGENTS.md has no line saying research output is a report");
    assert.match(rule, /capture it, then ingest it/i);
    assert.match(rule, /\]\(docs\/research\/AGENTS\.md\)/);
  });

  test("the root AGENTS.md layout table lists docs/specs/ and points at its rules file", () => {
    const agents = readFileSync(join(repoRoot, "AGENTS.md"), "utf8");
    const row = agents
      .split("\n")
      .find((line) => /^\|\s*`docs\/specs\/`\s*\|/.test(line));

    assert.ok(row, "AGENTS.md's layout table has no docs/specs/ row");
    assert.match(row, /docs\/specs\/AGENTS\.md/);
  });

  test("the root AGENTS.md layout table lists docs/requirements/ and points at its rules file", () => {
    const agents = readFileSync(join(repoRoot, "AGENTS.md"), "utf8");
    const row = agents
      .split("\n")
      .find((line) => /^\|\s*`docs\/requirements\/`\s*\|/.test(line));

    assert.ok(row, "AGENTS.md's layout table has no docs/requirements/ row");
    assert.match(row, /Read `docs\/requirements\/AGENTS\.md` before writing/);
  });

  describe("the requirement core's rules", () => {
    const rules = () =>
      readFileSync(
        join(repoRoot, ".claude/skills/write-requirement/SKILL.md"),
        "utf8",
      );
    const part = (heading: string) => markdownSection(rules(), heading);
    const fieldRow = (heading: string, field: string) =>
      part(heading)
        .split("\n")
        .find((line) => line.startsWith(`| \`${field}\` |`)) ?? "";

    test("the requirements rules give a requirement's file name, front matter and body", () => {
      const form = part("## A requirement");
      assert.match(form, /Name the file `docs\/requirements\/NNNN-<slug>\.md`/);
      assert.match(
        form,
        /reclassifying or rewording a requirement leaves it unchanged/,
      );
      for (const field of [
        "type",
        "id",
        "level",
        "category",
        "quality",
        "priority",
        "originator",
        "status",
        "superseded-by",
        "date",
        "derives-from",
        "depends-on",
        "rules",
        "tags",
      ]) {
        assert.ok(fieldRow("## A requirement", field), `no ${field} row`);
      }
      assert.match(
        form,
        /\*\*Need\*\*[\s\S]*\*\*Rationale\*\*[\s\S]*\*\*Acceptance criteria\*\*[\s\S]*\*\*Sources\*\*/,
      );
      assert.match(
        form,
        /\*\*Rationale\*\*: [^\n]*Every requirement has one\./,
      );
      assert.match(
        form,
        /each an observable end state that a journey, doc, measure or test could show/,
      );
    });

    test("the requirements rules classify by BABOK level, category, ISO/IEC 25010:2023 quality and MoSCoW priority", () => {
      assert.match(
        fieldRow("## A requirement", "level"),
        /`business`, `stakeholder`, `solution` or `transition`, the BABOK levels/,
      );
      assert.match(
        fieldRow("## A requirement", "category"),
        /At `solution` and `transition` level only: `functional`, `non-functional`, `interface`, `data` or `constraint`/,
      );
      assert.match(
        fieldRow("## A requirement", "quality"),
        /For a `non-functional` requirement only: `performance-efficiency`, `compatibility`, `interaction-capability`, `reliability`, `security`, `maintainability`, `flexibility` or `safety`, the ISO\/IEC 25010:2023 qualities less functional suitability/,
      );
      assert.match(
        fieldRow("## A requirement", "priority"),
        /`must`, `should`, `could` or `wont` \(MoSCoW\)/,
      );
      assert.match(
        part("### Classifying"),
        /\*\*A constraint names its source\*\*: a business rule in `rules`, or an ADR in `derives-from`\./,
      );
    });

    test("the requirements rules draw the line between a requirement and an implementation choice", () => {
      assert.match(
        part("### A requirement or an implementation choice"),
        /Tool picks, thresholds, file layout, skill names and one-off events are implementation choices/,
      );
    });

    test("the requirements rules say a requirement never names a spec", () => {
      assert.match(
        part("### Requirements and specs"),
        /^A requirement never names a spec, landed or in its issue: not in any front-matter field, its Sources or anywhere else in its body\./m,
      );
    });

    test("the requirements rules give a business rule's file name, front matter and body, with no classification", () => {
      const form = part("## A business rule");
      assert.match(
        form,
        /Name the file `docs\/requirements\/business-rules\/NNNN-<slug>\.md`/,
      );
      assert.match(form, /numbered in a sequence of their own/);
      for (const field of [
        "type",
        "id",
        "originator",
        "status",
        "superseded-by",
        "source",
        "date",
        "tags",
      ]) {
        assert.ok(fieldRow("## A business rule", field), `no ${field} row`);
      }
      assert.match(
        fieldRow("## A business rule", "source"),
        /any link, such as an issue, an ADR or an external URL/,
      );
      assert.match(
        form,
        /a \*\*Statement\*\*, the policy the business holds, and a \*\*Rationale\*\*\. A business rule has no level, category, quality or priority, and never names a requirement\./,
      );
    });

    test("the requirements rules say only the operator approves, by a PR changing only status", () => {
      const lifecycle = part("## Lifecycle");
      assert.match(
        lifecycle,
        /`draft` → `approved` → `superseded` or `retired`\. `superseded` and `retired` are final\./,
      );
      assert.match(
        lifecycle,
        /^- Only the operator approves\. The approval is a PR changing only `status`, so it can't hide a wording change\./m,
      );
    });

    test("the requirements rules say a draft changes freely, and may be deleted or retired", () => {
      assert.match(
        part("## Lifecycle"),
        /^- A draft changes freely, and may be deleted or retired\.$/m,
      );
    });

    test("the requirements rules say what an approved requirement and an approved business rule may change", () => {
      assert.match(
        part("## Lifecycle"),
        /^- An approved requirement changes only its `priority`, `category`, `quality` and `depends-on`, and link targets\. An approved business rule changes only link targets\.$/m,
      );
    });

    test("the requirements rules say superseding changes only status and adds superseded-by, and retiring changes only status", () => {
      assert.match(
        part("## Lifecycle"),
        /^- To change anything else in an approved record, supersede it: write a new record, and in the old one change only `status`, to `superseded`, and add `superseded-by`\. Retiring an approved record changes only `status`\.$/m,
      );
    });

    test("the requirements rules say a superseded or retired record changes only link targets", () => {
      assert.match(
        part("## Lifecycle"),
        /^- A superseded or retired record changes only link targets\.$/m,
      );
    });
  });

  test("the root AGENTS.md commands table lists the temp sweep", () => {
    assert.match(
      commandRow("npm run temp -- sweep"),
      /removes leftover `scorpion-\*` folders and `evals scaffold` workspaces from the temp folder and `\.scorpion-evals-\*` folders from home, then prints the temp file system's space/i,
    );
  });

  test("the root AGENTS.md commands table lists check:plugin, and check's row names it as a step", () => {
    assert.match(
      commandRow("npm run check:plugin"),
      /`claude plugin validate --strict`/,
    );
    assert.match(commandRow("npm run check"), /`check:plugin`/);
  });

  test("the root AGENTS.md commands table says evals rehash is run by hand, never in CI", () => {
    assert.match(
      commandRow("npm run evals -- rehash"),
      /\bby hand\b.*\bnever in CI\b/,
    );
  });

  test("the root AGENTS.md commands table has a row for every npm command the feature map lists", () => {
    const commands = globSync("docs/guides/reference/features/*.md", {
      cwd: repoRoot,
    }).flatMap((path) => {
      const read = readFrontMatter(readFileSync(join(repoRoot, path), "utf8"));
      assert.ok(read.ok, path);
      return feature
        .parse(read.data)
        ["entry-points"].filter((entry) => entry.startsWith("npm "));
    });
    assert.ok(commands.length > 15, `only ${commands.length} npm commands`);
    const firstCells = commandRows().map((row) =>
      (row.split(" | ")[0] ?? "").replace(/^\| /, "").replaceAll("`", ""),
    );
    for (const command of commands) {
      assert.ok(
        firstCells.some(
          (cell) => cell === command || cell.startsWith(`${command} `),
        ),
        `AGENTS.md's commands table has no ${command} row`,
      );
    }
  });

  test("each row of the root AGENTS.md commands table says what it does in at most 25 words", () => {
    const rows = commandRows();
    assert.ok(rows.length > 15, `only ${rows.length} rows`);
    for (const row of rows) {
      const does = row.split(" | ").slice(1).join(" | ").replace(/ \|$/, "");
      const words = does.split(/\s+/).filter(Boolean).length;
      assert.ok(words <= 25, `${words} words: ${row}`);
    }
  });

  test("the root AGENTS.md says that a costly full run needs --all", () => {
    const rule = codeSection()
      .split("\n\n")
      .find((p) => p.startsWith("A command whose full run is costly"));
    assert.ok(rule, "AGENTS.md's Code section has no --all paragraph");
    assert.equal(
      rule,
      "A command whose full run is costly, such as `mutate` or `specs pinned`, makes that run only with `--all`, and prints its usage and exits 2 when given no scope. Give the next such command the same.",
    );
  });

  test("the root AGENTS.md says that --help gives a command's detail", () => {
    const rule = codeSection()
      .split("\n\n")
      .find((p) => p.startsWith("For a command's detail, "));
    assert.ok(rule, "AGENTS.md's Code section has no --help paragraph");
    assert.match(
      rule,
      /^For a command's detail, run it with `--help`, alone or after a subcommand, such as `npm run wiki -- lint --help`: it prints the usage and does nothing else\./,
    );
    assert.match(rule, /Give every new command the same\.$/);
  });

  describe("the root AGENTS.md's comment rule", () => {
    const rule = () => {
      const found = codeSection()
        .split("\n\n")
        .find((p) => p.includes("`pstack:comment-sicko`"));
      assert.ok(
        found,
        "AGENTS.md's Code section has no comment rule paragraph",
      );
      return found;
    };

    test("the root AGENTS.md tells an agent whose ticket changed code to spawn comment-sicko on its diff, after the code review and before mutate", () => {
      assert.match(
        rule(),
        /^When your ticket changed code in `src\/`, `scripts\/` or `tests\/`, spawn `pstack:comment-sicko` on your diff, after acting on the code review and before `mutate`\./,
      );
    });

    test("the root AGENTS.md says no comment in this repo defines a public API contract", () => {
      assert.match(
        rule(),
        /No comment in this repo defines a public API contract\./,
      );
    });

    test("the root AGENTS.md says how to check comment-sicko's result", () => {
      assert.match(
        rule(),
        /Undo any change it makes that isn't to a comment, restore a comment only with proof that one of `comment-sicko`'s own exceptions applies, and reject a flag only when it is factually wrong, with the reason in your final message\./,
      );
    });

    test("the root AGENTS.md says to fix what comment-sicko flags within the diff, and to hold with a test or type what only a deleted comment stated", () => {
      assert.match(
        rule(),
        /Fix what it flags within your diff, and add a test or type for behaviour that only a deleted comment stated\./,
      );
    });

    test("the root AGENTS.md says to note a missing pstack in the final message and carry on", () => {
      assert.match(
        rule(),
        /When pstack isn't installed, say so in your final message and carry on\.$/,
      );
    });
  });

  test("nothing check, CI or the repo's hooks run needs pstack", () => {
    const tracked = git(
      "ls-files",
      "package.json",
      ".claude/settings.json",
      ".github",
      ".githooks",
      "scripts",
      "src",
    )
      .stdout.split("\n")
      .filter(Boolean);
    assert.ok(tracked.includes("scripts/check.ts"));
    assert.ok(tracked.includes(".github/workflows/ci.yml"));
    for (const file of tracked) {
      const text = readFileSync(join(repoRoot, file), "utf8");
      assert.doesNotMatch(text, /pstack|comment-sicko/, file);
    }
  });

  test("the root AGENTS.md gives the steps after the code review in order: comment-sicko, mutate, the proof, then the evals", () => {
    const paragraphs = codeSection().split("\n\n");
    const steps = [
      "When your ticket changed code in `src/`, `scripts/` or `tests/`, spawn `pstack:comment-sicko`",
      "When your ticket changed `src/` outside `src/schemas/`, run `npm run mutate",
      "After acting on the code review, `comment-sicko` and `mutate`, commit your work, then run the **proof**",
      "Run the proof again after any later commit",
      "When your ticket adds or edits an eval case, ",
    ].map((start) => paragraphs.findIndex((p) => p.startsWith(start)));
    assert.ok(!steps.includes(-1), `a step is missing: ${steps}`);
    assert.deepEqual(
      steps,
      steps.toSorted((a, b) => a - b),
    );
  });

  describe("the root AGENTS.md's rule for a row the diff breaks", () => {
    const rule = () => {
      const [, found] =
        codeSection().match(
          /^(When your diff breaks a story ledger's row, [\s\S]*?)\n\nWhen your ticket changed code in /m,
        ) ?? [];
      assert.ok(found, "AGENTS.md's Code section has no broken row rule");
      return found;
    };

    test("the root AGENTS.md lets the implementing session make exactly three edits to a row its diff breaks, in the commit that breaks it", () => {
      assert.match(
        rule(),
        /^When your diff breaks a story ledger's row, make any of these edits that fits, in the same commit, so `check` stays green:\n\n/,
      );
      assert.deepEqual(
        rule()
          .split("\n")
          .filter((line) => line.startsWith("- ")),
        [
          "- The name and file of a test your diff renamed or moved.",
          "- The file of mutation text your diff moved word for word.",
          "- Mutation text your diff reworded, and its replacement where that repeats the old words.",
        ],
      );
    });

    test("the root AGENTS.md says the implementing session changes nothing else in a row, and that every row it edits is still judged", () => {
      assert.match(
        rule(),
        /^Change nothing else in a row\. The proof below lists every row you edit under `judge`, so it is still judged\.$/m,
      );
    });

    test("the root AGENTS.md leaves a row red when the diff deleted its test or mutated text with no successor, and declares it in the commit message", () => {
      assert.match(
        rule(),
        /^When your diff deleted a test a row names, or the text it mutates, and nothing takes its place, leave the row alone\. Say in the commit message that `check` is red and which rows cause it\.$/m,
      );
    });
  });

  describe("the root AGENTS.md's touched rows rule", () => {
    const paragraph = (start: string) => {
      const found = codeSection()
        .split("\n\n")
        .find((p) => p.startsWith(start));
      assert.ok(found, `AGENTS.md's Code section has no "${start}" paragraph`);
      return found;
    };
    const rule = () => paragraph("After acting on the code review, ");
    const againRule = () => paragraph("Run the proof again ");

    test("the root AGENTS.md has an agent commit its work, then run specs pinned --base, after acting on the code review", () => {
      assert.match(
        rule(),
        /^After acting on the code review, `comment-sicko` and `mutate`, commit your work, then run the \*\*proof\*\*, `npm run specs -- pinned --base origin\/main`\./,
      );
    });

    test("the root AGENTS.md has one fresh agent, not a fork, call review-ledger with the rows left to judge, and its result committed", () => {
      assert.match(
        rule(),
        /When it lists any row under `judge`, spawn one fresh `general-purpose` agent, not a fork, so your context doesn't shape its judgement, and have it call the `review-ledger` skill with all of those rows, the proof's JSON and `origin\/main` as the base\. .*Commit what it hands back\./,
      );
    });

    test("the root AGENTS.md has the proof's own JSON put in the ledger agent's prompt, with no second run to get it", () => {
      assert.match(
        rule(),
        /Put the JSON your run printed in its prompt, and don't run the proof again to get it\./,
      );
    });

    test("the root AGENTS.md starts no agent when no row is left to judge", () => {
      assert.match(rule(), /When `judge` is empty, start no agent\./);
    });

    test("the root AGENTS.md says the implementing session never repairs a finding itself", () => {
      assert.match(
        rule(),
        /Never repair a finding of the proof yourself, such as by re-pinning its row: leave it to that agent\./,
      );
    });

    test("the root AGENTS.md has the rows settled, the rows judged and each row change given in the final message", () => {
      assert.match(
        rule(),
        /In your final message, say how many rows were settled and how many judged, and give each row change with its reason\.$/,
      );
    });

    test("the root AGENTS.md runs the proof again after any later commit, except the ledger agent's own and one that only records eval results", () => {
      assert.match(
        againRule(),
        /^Run the proof again after any later commit, except the ledger agent's own and one that only records eval results\./,
      );
    });

    test("the root AGENTS.md hands the rows a later proof newly lists to the same ledger agent, resumed, and to no agent when there are none", () => {
      assert.match(
        againRule(),
        /When it lists rows under `judge` that no earlier proof did, resume the same ledger agent with those rows and the new JSON, or start one as above if none has run\. When it lists no new row, start and resume no agent\.$/,
      );
    });
  });

  describe("the root AGENTS.md's mutate rule", () => {
    const rule = () => {
      const found = codeSection()
        .split("\n\n")
        .find((p) => p.includes("run `npm run mutate -- --base origin/main`"));
      assert.ok(found, "AGENTS.md's Code section has no mutate rule paragraph");
      return found;
    };

    test("the root AGENTS.md tells an agent whose ticket changed code in scope to run mutate once, after acting on the code review", () => {
      assert.match(
        rule(),
        /^When your ticket changed `src\/` outside `src\/schemas\/`, run `npm run mutate -- --base origin\/main` once, after acting on the code review and before the proof\./,
      );
    });

    test("the root AGENTS.md says to kill, simplify or give a reason for each survivor", () => {
      assert.match(
        rule(),
        /For each survivor it lists, kill it with a test, simplify the code, or give the reason it stays in your final message\./,
      );
    });

    test("the root AGENTS.md says not to run mutate again to check the answers, and leaves new survivors to whole-scope runs", () => {
      assert.match(
        rule(),
        /Don't run it again to check those answers: a survivor they introduce is left to a later run of the whole scope\./,
      );
    });
  });

  describe("the root AGENTS.md's eval case rule", () => {
    const paragraphs = () => codeSection().split("\n\n");
    const paragraph = (start: string) => {
      const found = paragraphs().find((p) => p.startsWith(start));
      assert.ok(found, `AGENTS.md's Code section has no "${start}" paragraph`);
      return found;
    };
    const runRule = () =>
      paragraph("When your ticket adds or edits an eval case, ");
    const verdictRule = () => paragraph("The build isn't finished until ");
    const cannotRunRule = () => paragraph("When the machine can't run evals, ");

    test("the root AGENTS.md has an agent whose ticket adds or edits an eval case run it last in the build, after the proof, without asking", () => {
      assert.match(
        runRule(),
        /^When your ticket adds or edits an eval case, run it on your branch as the last step of the build, after the proof and any ledger agent, without asking the operator\./,
      );
    });

    test("the root AGENTS.md has the agent pick the cases from the causes evals stale --base gives, and run none when it added or edited no case", () => {
      assert.match(
        runRule(),
        /Pick the cases from the causes `npm run evals -- stale --base origin\/main` gives under `changed`: a new case has the cause `new case`, and an edited one has its own folder among its causes\. With neither, run no evals\./,
      );
    });

    test("the root AGENTS.md runs a new case with its skill's stale cases, an edited case alone, and leaves every other stale case to the PR", () => {
      assert.match(
        runRule(),
        /run `npm run evals -- run --stale --base origin\/main` with a `--case` glob for each new case's skill, such as `--case 'pr\/\*'`, and one for each edited case, such as `--case pr\/<case>`\. Leave every other stale case for the PR to list\./,
      );
    });

    test("the root AGENTS.md has the eval results committed in the eval ledger on the ticket's branch", () => {
      assert.match(
        runRule(),
        /Commit the results in `evals\/ledger\.json` on the ticket's branch\.$/,
      );
    });

    test("the root AGENTS.md says the build isn't finished until each new eval case has a pass verdict", () => {
      assert.match(
        verdictRule(),
        /^The build isn't finished until each new case has a `pass` verdict, so fix one that fails\./,
      );
    });

    test("the root AGENTS.md has the eval run repeated for a case it gave no result", () => {
      assert.match(
        verdictRule(),
        /Repeat the run for a case it lists under `rerun`, which has no result\./,
      );
    });

    test("the root AGENTS.md has an existing eval case that fails run once more, then fixed or given with both results", () => {
      assert.match(
        verdictRule(),
        /Run an existing case that fails once more, by `--case` without `--stale`\. If it fails again, fix it, or give both results in your final message\./,
      );
    });

    test("the root AGENTS.md has the same evals run again after a fix, with no rule of its own for the proof", () => {
      assert.match(
        verdictRule(),
        /When a failing case leads to a fix, commit it, then repeat the same eval run\.$/,
      );
      assert.doesNotMatch(verdictRule(), /specs -- pinned|proof/);
    });

    test("the root AGENTS.md has an agent whose machine can't run evals say which cases haven't run and why, and finish the build", () => {
      assert.match(
        cannotRunRule(),
        /^When the machine can't run evals, such as with no token or a failing canary, say in your final message which cases haven't run and why, and finish the build\.$/,
      );
    });
  });

  test("the root AGENTS.md says how the mutation floor is set, that it is raised only by hand, and that a red weekly run blocks no PR", () => {
    const rule = codeSection()
      .split("\n\n")
      .find((p) => p.startsWith("The mutation floor is "));
    assert.ok(rule, "AGENTS.md's Code section has no mutation floor paragraph");
    assert.match(rule, /`thresholds\.break` in `stryker\.config\.json`/);
    assert.match(
      rule,
      /two runs with `--all` on one commit, taking the lower score rounded down/,
    );
    assert.match(rule, /Raise it only by hand\./);
    assert.match(rule, /A red weekly run blocks no PR\./);
  });

  test("the root AGENTS.md says a lifecycle gets a transition table only when all three conditions hold", () => {
    const rule = markdownSection(
      readFileSync(join(repoRoot, "AGENTS.md"), "utf8"),
      "## Conventions",
    );
    assert.match(
      rule,
      /^Give a lifecycle a transition table, .*, only when all three hold:$/m,
    );
    for (const condition of [
      /^- Its status is recorded in a file as one of a fixed set of values\.$/m,
      /^- Some change between two valid statuses is forbidden\.$/m,
      /^- A check can see the status before and after, and judge the move without knowing who approved it\.$/m,
    ]) {
      assert.match(rule, condition);
    }
  });

  test("the root AGENTS.md's Code section says to bump the plugin's version in any PR that changes shipped content", () => {
    const rule = codeSection()
      .split("\n\n")
      .find((p) => /^Bump `version`/.test(p));

    assert.ok(rule, "AGENTS.md's Code section has no bump rule paragraph");
    assert.match(
      rule,
      /^Bump `version` in `plugin\/\.claude-plugin\/plugin\.json` in any PR that changes shipped content under `plugin\/`: patch for fixes, minor for new or changed skills\./,
    );
  });

  test("the root AGENTS.md says to list every entry point in the front matter of exactly one feature's file", () => {
    assert.match(
      markdownSection(
        readFileSync(join(repoRoot, "AGENTS.md"), "utf8"),
        "## Docs",
      ),
      /^- List every entry point in the front matter of exactly one file in `docs\/guides\/reference\/features\/`/m,
    );
  });

  test("the root AGENTS.md links the conventions table", () => {
    const agents = readFileSync(join(repoRoot, "AGENTS.md"), "utf8");

    assert.match(
      markdownSection(agents, "## Conventions"),
      /\]\(docs\/agents\/conventions\.md\)/,
    );
  });

  test("the root AGENTS.md and the conventions table say the table lists enforced rules only", () => {
    const agents = readFileSync(join(repoRoot, "AGENTS.md"), "utf8");
    const table = readFileSync(
      join(repoRoot, "docs/agents/conventions.md"),
      "utf8",
    );

    assert.match(
      markdownSection(agents, "## Conventions"),
      /^\[The conventions table\]\(docs\/agents\/conventions\.md\) lists the enforced rules only\b/m,
    );
    assert.match(
      markdownSection(table, "# Conventions"),
      /^This table lists the enforced rules only\. /m,
    );
  });

  test("the root AGENTS.md says the conventions table lists each rule with the enforcer that holds it and the tests that prove it", () => {
    const agents = readFileSync(join(repoRoot, "AGENTS.md"), "utf8");

    assert.match(
      markdownSection(agents, "## Conventions"),
      /^\[The conventions table\]\(docs\/agents\/conventions\.md\) lists [^.]*\beach with the enforcer that holds it and the tests that prove it\./m,
    );
  });

  test("the root AGENTS.md says to fix a correction and give its rule an enforcer and a table row, or else the nearest rules file", () => {
    const agents = readFileSync(join(repoRoot, "AGENTS.md"), "utf8");

    assert.match(
      markdownSection(agents, "## Conventions"),
      /^When the operator corrects you, fix the mistake and give the rule the strongest enforcer that works, with a test that proves it fails on a violation, and a row in the table\. When no check can hold the rule, put it in the nearest rules file\.$/m,
    );
  });

  test("the wiki's rules say no build step starts a wiki operation", () => {
    const rules = readFileSync(
      join(repoRoot, "docs/research/AGENTS.md"),
      "utf8",
    );

    assert.match(rules, /no build step starts a wiki operation/i);
  });

  test("the wiki's rules say a source never changes once it is captured, while new sources can always be created", () => {
    const sources = markdownSection(
      readFileSync(join(repoRoot, "docs/research/AGENTS.md"), "utf8"),
      "## Sources",
    );

    assert.match(sources, /^Never change a source once it is captured\./m);
    assert.match(sources, /\bNew sources can always be created\./);
  });

  const objectiveDefinitions: [path: string, find: (text: string) => string][] =
    [
      ["docs/research/AGENTS.md", (text) => sectionOf(text, "### Objectives")],
      [
        ".claude/skills/wiki-filing/SKILL.md",
        (text) => sectionOf(text, "## Objective"),
      ],
      ...["wiki-lint", "wiki-review"].map(
        (skill): [string, (text: string) => string] => [
          `.claude/skills/${skill}/SKILL.md`,
          (text) =>
            text
              .split("\n")
              .find((line) => /`objective`.*one fixed link/.test(line)) ?? "",
        ],
      ),
    ];
  test("the wiki rules, the filing core and the lint and review skills all define objective as one fixed link", () => {
    for (const [path, find] of objectiveDefinitions) {
      const definition = find(readFileSync(join(repoRoot, path), "utf8"));

      assert.match(
        definition,
        /one fixed link/,
        `${path} has no objective definition`,
      );
      for (const target of [
        /GitHub issue URL/,
        /requirement/,
        /ADR/,
        /landed spec/,
      ]) {
        assert.match(definition, target, path);
      }
    }
  });

  test("the wiki's rules leave archiving a project whose objective is met or dropped to the operator's weekly review", () => {
    const rules = readFileSync(
      join(repoRoot, "docs/research/AGENTS.md"),
      "utf8",
    );

    assert.match(
      rules,
      /Archiving a project whose objective is met or dropped stays with the operator's weekly \[review\]\(#review\)\./,
    );
  });

  test("the wiki rules' front-matter table names the field objective, pointing to Objectives", () => {
    const rules = readFileSync(
      join(repoRoot, "docs/research/AGENTS.md"),
      "utf8",
    );
    assert.match(
      rules,
      /^\| `objective` \| Projects only, and required there: .*one fixed link \(see "Objectives" below\) \|$/m,
    );
    assert.doesNotMatch(rules, /^\| `goal` \|/m);
  });

  test("the wiki rules' refiling table and the review skill's moves say objective", () => {
    const rules = readFileSync(
      join(repoRoot, "docs/research/AGENTS.md"),
      "utf8",
    );
    const review = readFileSync(
      join(repoRoot, ".claude/skills/wiki-review/SKILL.md"),
      "utf8",
    );

    assert.match(
      rules,
      /^\| Project \| Archive \| Its objective is met, its findings are promoted, or the objective is dropped\. \|$/m,
    );
    assert.match(
      markdownSection(review, "## 5. Moves"),
      /^\*\*Projects\.\*\* For each project, check that its objective is still live, and say what you found:$/m,
    );
  });

  test("the promote skill defines objective as one fixed link and checks a project's objective before archiving it", () => {
    const skill = readFileSync(
      join(repoRoot, ".claude/skills/wiki-promote/SKILL.md"),
      "utf8",
    );

    assert.match(
      skill,
      /A page moved into `projects\/` needs an `objective` added by hand, as one fixed link: a spec's GitHub issue URL, or a relative path to a requirement, an ADR or a landed spec;/,
    );
    assert.match(
      markdownSection(skill, "## 7. Offer to archive a finished project"),
      /^When the page is in `projects\/`, read its `objective` and say whether this promote meets it\. It is met when the objective links to the committed doc,/m,
    );
  });

  describe("the ADR rules file's ADRs and specs rules", () => {
    const adrsAndSpecs = () =>
      markdownSection(
        readFileSync(join(repoRoot, "docs/architecture/AGENTS.md"), "utf8"),
        "### ADRs and specs",
      );

    test("the ADR rules let an agent building the spec amend a proposed ADR", () => {
      assert.match(
        adrsAndSpecs(),
        /^- A new ADR stays `proposed` until its spec closes\. While it is proposed, any agent building the spec may amend it to record what the build sharpens\./m,
      );
    });

    test("the ADR rules say an ADR arising outside spec work names the spec that session produces", () => {
      assert.match(
        markdownSection(
          readFileSync(
            join(repoRoot, ".claude/skills/write-adr/SKILL.md"),
            "utf8",
          ),
          "## Writing one",
        ),
        /^- Every ADR belongs to a spec, and names it in its `spec` front-matter field: .* An ADR that arises outside spec work, such as from a grilling or an architecture review, names the spec that session produces\.$/m,
      );
    });

    test("the ADR rules say accepting an ADR sets its status and spec in one edit, and changes no other line of it", () => {
      assert.match(
        adrsAndSpecs(),
        /^- An ADR is accepted only in its spec's closure PR, which sets `status: accepted` and points `spec` at the landed spec in the same edit, and changes no other line of it\./m,
      );
    });

    test("the ADR rules say an ADR is rejected only while proposed, and an accepted one dropped only by superseding it", () => {
      assert.match(
        adrsAndSpecs(),
        /^- An ADR can be rejected only while it is proposed, and only the operator moves it to `rejected`;.* An accepted ADR is dropped only by superseding it\.$/m,
      );
    });
  });

  describe("the write-adr skill's rules for a settled ADR", () => {
    const superseding = () =>
      markdownSection(
        readFileSync(
          join(repoRoot, ".claude/skills/write-adr/SKILL.md"),
          "utf8",
        ),
        "## Superseding one",
      );

    test("the write-adr skill says superseding an ADR changes only the old one's status line", () => {
      assert.match(
        superseding(),
        /When a new ADR replaces an accepted one, change only the old one's `status` line, to `superseded by ADR-NNNN`\./,
      );
    });

    test("the write-adr skill says a settled ADR's number and text are permanent, so it is never renamed, deleted or edited", () => {
      assert.match(
        superseding(),
        /^Once accepted or rejected, an ADR's number and text are permanent: never rename, delete or edit it\b/m,
      );
    });

    test("the write-adr skill lets a link's target change in a settled ADR when the linked file moves", () => {
      assert.match(
        superseding(),
        /\bnever rename, delete or edit it, except to change a link's target when the linked file moves\./,
      );
    });
  });

  test("the ADR rules name the operator, not the human, as who accepts and rejects", () => {
    const rules = readFileSync(
      join(repoRoot, "docs/architecture/AGENTS.md"),
      "utf8",
    );

    assert.doesNotMatch(rules, /\bthe human\b/i);
    assert.match(rules, /the operator's merge is the acceptance/i);
    assert.match(rules, /only the operator moves it to `rejected`/i);
  });

  describe("the specs rules file's story ledger rule", () => {
    const rules = () =>
      readFileSync(join(repoRoot, "docs/specs/AGENTS.md"), "utf8");
    const ledger = () => sectionOf(rules(), "## The story ledger\n");

    test("an eval-only row's evalCase lists the eval cases tagged with its spec and story, or is null", () =>
      assert.match(
        ledger(),
        /An `eval-only` row's `evalCase` lists the eval case folders under `evals\/cases\/` that carry the tags `spec:<spec-slug>` and `story:<n><part>` in their `case\.yaml` or `prompt\.md` front matter, or is null when no case covers it\. Every other row's `evalCase` is null\./,
      ));

    test("every eval-only row of a spec that lands after Eval layer names an eval case", () =>
      assert.match(
        ledger(),
        /For a spec that lands after \[Eval layer\]\(https:\/\/github\.com\/rehbeinjarrod\/scorpion\/issues\/346\), every `eval-only` row names a case\./,
      ));

    test("a case two specs' rows name gets the later spec's tags with its ledger, and may keep a superseded row's", () =>
      assert.match(
        ledger(),
        /When a later spec's rows name a case an earlier spec's rows also name, add the later spec's tags beside the earlier ones in the PR that commits its ledger\. After closure marks the earlier rows superseded, their tags may stay on the case\./,
      ));

    test("a superseded row names the story that took over in `supersededBy`, names no tests, and is skipped by `specs pinned`", () =>
      assert.match(
        ledger(),
        /A story that a later spec superseded keeps its row, with `supersededBy` naming the story that took over, as an ADR or a requirement records its successor: its `issue`, the superseding spec's GitHub issue URL, its `story`, and for a split story its `part`\. `npm run specs -- check` reports a `supersededBy` whose spec has no landed ledger, or whose story or part that ledger has no row for\. A superseded row names no tests, and its `mutation` and `evalCase` are null, so `specs pinned` skips it\./,
      ));

    test("the rules say where the ledger lives, that it is mutable, and that spec review writes it", () => {
      assert.match(ledger(), /`docs\/specs\/<spec-slug>\.ledger\.json`/);
      assert.match(ledger(), /\bthe ledger is mutable\b/i);
      assert.match(ledger(), /spec review writes it/i);
    });

    test("the rules leave classing a story to the classify-stories core", () => {
      assert.match(
        ledger(),
        /How a story is classed is in \[the `classify-stories` skill\]\(\.\.\/\.\.\/\.claude\/skills\/classify-stories\/SKILL\.md\)/,
      );
      assert.doesNotMatch(rules(), /^#+ Classifying a story$/m);
    });
  });

  describe("the classify-stories core's rule for classifying a story", () => {
    const rules = () =>
      readFileSync(
        join(repoRoot, ".claude/skills/classify-stories/SKILL.md"),
        "utf8",
      );
    const classifying = () => sectionOf(rules(), "## Classifying a story\n");
    const clause = (n: number) =>
      classifying()
        .split(new RegExp(`^${n}\\. `, "m"))[1]
        ?.split(/^\d\. /m)[0]
        ?.split("\n\n")[0] ?? "";
    const paragraphStarting = (start: RegExp) =>
      classifying()
        .split(/\n\n/)
        .find((paragraph) => start.test(paragraph));

    test("the review-ledger core's rules no longer hold the clauses", () => {
      const ledgerRules = readFileSync(
        join(repoRoot, ".claude/skills/review-ledger/references/ledger.md"),
        "utf8",
      );

      assert.doesNotMatch(ledgerRules, /^#+ Classifying a story$/m);
      assert.doesNotMatch(ledgerRules, /\*\*One-off event\*\*/);
      assert.doesNotMatch(ledgerRules, /mixed story is split into parts/i);
    });

    test("the section opens with the aim: hold each story at the lowest layer of the pyramid that can hold it, as the clauses climb it", () => {
      assert.match(
        classifying(),
        /^Hold each story at the lowest layer of the pyramid that can hold it\. A lower layer tells the agents maintaining the code soonest that a change broke an earlier one, tells them the same way every run, and costs least to run\. The clauses climb the pyramid: tests \(1, 2\), enforcers \(3\), evals \(4\)\./m,
      );
    });

    test("the clauses are applied in order, with the first match deciding", () => {
      assert.match(
        classifying(),
        /Apply them in order; the first that matches decides\./,
      );
    });

    test("no example is taken from the specs the pass-k cases class, #32 and #346", () => {
      assert.doesNotMatch(rules(), /#32\b/);
      assert.doesNotMatch(rules(), /spec-lifecycle-/);
      assert.doesNotMatch(rules(), /#346\b/);
      assert.doesNotMatch(rules(), /eval-layer\.md/);
    });

    describe("with nothing given for what holds the stories", () => {
      const specAlone = () =>
        paragraphStarting(
          /^When \*\*What holds the stories now\*\* isn't given, the clauses decide from the spec's text alone\./,
        ) ?? "";

      test("text states a story's rule only when a sentence of the spec names it and says so, which splits the story, with a worked example", () => {
        assert.match(
          specAlone(),
          /Text states a story's rule only when a sentence of the spec, Implementation Decisions included, names a text and says it states this story's rule\./,
        );
        assert.match(
          specAlone(),
          /The story then splits, unless clause 1 already holds all of it: a clause 1 part for that statement, and the rest by the clause that holds it\./,
        );
        assertLandedExample(specAlone(), "the rule for the spec alone");
      });

      test("the whole spec is searched for such a sentence before each story is classed", () => {
        assert.match(
          specAlone(),
          /Before classing each story, look through the whole spec for such a sentence\./,
        );
      });

      test("text named for another purpose, or only for its topic, and a decision naming no text or saying what a skill does, don't count", () => {
        assert.match(
          specAlone(),
          /A text named for another purpose doesn't count, nor one said only to cover the rule's topic, nor a decision that gives the rule and names no text, nor one that says what a skill, command or PR does rather than what a text says\./,
        );
      });

      test("the rule doesn't use the phrase the single-story cases' specs share", () => {
        assert.ok(specAlone());
        assert.doesNotMatch(specAlone(), /the rules for writing requirements/);
      });

      test("a check holds a story only when the spec names it, but for a file never changing", () => {
        assert.match(
          specAlone(),
          /A check holds a story only when the spec names that check, except that a check on the diff always holds a rule that a file never changes\./,
        );
      });

      test("a story with neither stays whole", () => {
        assert.match(
          specAlone(),
          /With neither, the story stays whole: no clause 1 part for text the spec doesn't say states its rule\./,
        );
      });
    });

    test("clause 1 takes what every file of a kind must or may contain, or must be named, whole, whatever check reads those files, with a worked example, leaving clause 3 a story about the check itself or about a change", () => {
      const line = clause(1).split(
        /What every file of a kind must or may contain, or must be named, is this clause too, and the story stays whole, whatever schema or check the spec says reads those files\./,
      )[1];

      assert.ok(line, "clause 1's every-file line is missing");
      assertLandedExample(line, "clause 1's every-file line");
      assert.match(
        line,
        /Such a check makes a story clause 3 only when the story's own subject is the check, or its rule is about a change to the files, such as one never changing once it lands\. A ban on what files hold isn't this line's: a later clause decides it\./,
      );
    });

    test("clause 4 never takes a story or part whose text names an artifact and what it must contain, whatever its so-that says an agent does", () => {
      assert.match(
        clause(4),
        /A story, or part of one, whose own words name an artifact and what it must contain is clause 1, never this one, whatever its "so that" says an agent does with it\./,
      );
    });

    test("clause 4's exclusion covers a rules file and what it says, and a folder and what belongs in it", () => {
      assert.match(
        clause(4),
        /That includes a rules file or skill and what it says, and a folder and what belongs in it\./,
      );
    });

    test("a story splits only into parts of different classes", () => {
      assert.match(
        classifying(),
        /Split a story only into parts of different classes: one whose parts would all be `test`, by clauses 1 and 2, stays whole, at the first clause that matches\./,
      );
    });

    test("a split story's parts are labelled lowest clause first", () => {
      assert.match(
        sectionOf(rules(), "## The entries\n"),
        /one per part of a split story, labelled `a`, `b`, … from the lowest clause to the highest\./,
      );
    });

    test("clause 3 takes a story whose own subject is a gated test or check over the repo's files, leaving clauses 1 and 2 a test that only pins an artifact or a command and a story naming a command's output, with a worked example", () => {
      const text = clause(3);

      assert.match(
        text,
        /A story whose own subject is a test or check over the repo's files, run by a gate such as `npm test` or a hook and failing a change that breaks the rule, is this clause, not clause 1 or 2, even when it names a file or a command: the check it asks for is its enforcer\./,
      );
      assert.match(
        text,
        /A test that only pins a story's artifact or a command's behaviour stays at clause 1 or 2, as does a story naming a command's output or exit code, even when that command checks files\./,
      );

      const example = text
        .split(/A story whose own subject is a test or check/)[1]
        ?.split(/A test that only pins/)[0];

      assert.ok(example, "the line has no example between its two sentences");
      assertLandedExample(example, "clause 3's test-or-check line");
    });

    const assertLandedExample = (text: string, where: string) => {
      const example =
        /\[#\d+ story \d+[a-c]?\]\(\.\.\/\.\.\/\.\.\/(docs\/specs\/[a-z0-9-]+\.md)\)/.exec(
          text,
        );

      const spec = example?.[1];

      assert.ok(spec, `${where} has no worked example linking a landed spec`);
      assert.ok(
        existsSync(join(repoRoot, spec.replace(/\.md$/, ".ledger.json"))),
        `${where}'s example links ${spec}, which isn't a landed spec with a ledger`,
      );
    };

    const assertClause = (
      n: number,
      name: string,
      cls: string,
      says: RegExp[],
    ) => {
      const text = clause(n);

      assert.ok(
        text.startsWith(`**${name}** → \`${cls}\``),
        `clause ${n} is missing or doesn't read "**${name}** → \`${cls}\`"`,
      );
      for (const pattern of says) assert.match(text, pattern);
      assertLandedExample(text, `clause ${n}`);
    };

    test("clause 0, One-off event, classes a story `done` with its evidence and a worked example from a landed spec", () =>
      assertClause(0, "One-off event", "done", [
        /A backfill, a first run or a local-only change\./,
        /`deletion` holds the evidence/,
      ]));
    test("clause 1, Artifact, classes a story `test`, says wording pins count, and has a worked example from a landed spec", () =>
      assertClause(1, "Artifact", "test", [
        /names a file, folder, front-matter field, table row, sentence or template, and what it must contain/,
        /wording pins count/i,
      ]));
    test("clause 2, Code behaviour, classes a story `test` driven through its entry function, with a worked example from a landed spec", () =>
      assertClause(2, "Code behaviour", "test", [
        /names a command's output, exit code or the files it writes/,
        /drives the command's entry function/,
      ]));
    test("clause 3, Must hold every time and a check on the files or the diff decides it whoever writes them, classes a story `enforcer` with a worked example from a landed spec", () =>
      assertClause(
        3,
        "Must hold every time, and a check on the files or the diff decides it, whoever writes them",
        "enforcer",
        [/hook, script or lint rule/i],
      ));

    test("clause 3 has a clause 1 part pin a rules file's or skill's statement of the rule, or the config the enforcer reads", () => {
      assert.match(
        clause(3),
        /When a rules file or skill also states the rule, or the enforcer reads it from config, a clause 1 part pins that statement or config, so changing either can't stop the enforcer holding the story unseen\./,
      );
    });

    test("the clauses decide by what is checked, never by who produces it", () => {
      assert.match(
        clause(3),
        /Clauses decide by what is checked, never by who produces it\b/,
      );
    });
    test("clause 4, Judgement, classes a story `eval-only` with a worked example from a landed spec", () =>
      assertClause(4, "Judgement", "eval-only", [
        /What remains: output that only a grader or a judge can score\b/,
      ]));

    test("a story the lowest matching clause holds only part of is split, part by part, until the whole story is held, with a worked example", () => {
      const split = paragraphStarting(
        /^When the lowest matching clause holds only part of a story, split it: that clause classes the part it holds, and the clauses above class the rest, part by part, until the whole story is held\./,
      );

      assert.ok(split, "the split rule is missing");
      assertLandedExample(split, "the split rule");
      assert.doesNotMatch(classifying(), /exactly one class/);
    });
  });

  describe("the classify-stories core's list of stories to class", () => {
    const skill = () =>
      readFileSync(
        join(repoRoot, ".claude/skills/classify-stories/SKILL.md"),
        "utf8",
      );

    test("the core takes, optionally, the stories to class, and hands back entries for those alone", () => {
      assert.match(
        skill(),
        /^- \*\*The stories to class\*\*, optional: their numbers\. When given, class those alone, and hand back entries for no other story\./m,
      );
    });

    test("without the list, the core classes every story of the spec", () => {
      assert.match(
        skill(),
        /^- \*\*The stories to class\*\*.* Without it, class every story of the spec\.$/m,
      );
    });
  });

  describe("the specs rules file's landing rules", () => {
    const rules = () =>
      readFileSync(join(repoRoot, "docs/specs/AGENTS.md"), "utf8");
    const where = () => markdownSection(rules(), "## Where a spec lives");
    const loop = () => markdownSection(rules(), "## Spec review and closure");

    test("the specs rules say every built spec lands under docs/specs/", () => {
      assert.match(
        rules(),
        /^This folder holds \*\*landed specs\*\*: the fixed record of each spec once it is built\./m,
      );
      assert.match(where(), /^- At closure the spec lands here\b/m);
    });

    test("the specs rules say a spec is written and refined in its issue until it is built", () => {
      assert.match(
        where(),
        /^- A spec is written and refined in its GitHub issue\b.*\. It stays there until its closure\./m,
      );
    });

    test("the specs rules say a landed spec never changes, except for a growing requirements list and deleting the sentence that it names none", () => {
      assert.match(
        where(),
        /^- A landed spec never changes, except for [^.]*, a `requirements:` list that only grows, [^.]*, and deleting the sentence "It names no requirements\."\./m,
      );
    });

    test("the specs rules let a link's target change in a landed spec when the linked file moves", () => {
      assert.match(
        where(),
        /^- A landed spec never changes, except for [^.]*\ba link's target when the linked file moves\b/m,
      );
    });

    test("the specs rules let a landed spec's Supersedes section grow, only by lines matching a supersededBy already in a ledger", () => {
      assert.match(
        where(),
        /^- A landed spec never changes, except for [^.]*, a `Supersedes` section that grows only by lines matching a `supersededBy` already in a ledger, /m,
      );
    });

    test("the specs rules and the spec-review skill say a landed spec is the issue's final text, appended verbatim", () => {
      assert.match(
        where(),
        /lands here as the issue's final text: the record of what agents were authorised to build\./,
      );

      const land = markdownSection(
        readFileSync(
          join(repoRoot, ".claude/skills/spec-review/SKILL.md"),
          "utf8",
        ),
        "#### Land the spec",
      );
      assert.match(land, /append the issue's body exactly as it stands/);
      assert.match(
        land,
        /Never retype, reword or trim it: the landed spec is the issue's final text\./,
      );
    });

    test("the specs rules say how specs land, their front matter, and the review and closure loop", () => {
      assert.match(where(), /^- At closure the spec lands here\b/m);

      const landed = markdownSection(rules(), "## A landed spec");
      for (const [field, holds] of [
        ["type", "`spec`"],
        ["status", "`built`"],
        ["date", "The closure date"],
        ["issue", "The spec issue's URL"],
        ["tags", "`[spec, …]`"],
      ]) {
        assert.ok(
          landed.includes(`| \`${field}\` | ${holds}`),
          `the front-matter table has no ${field} row holding ${holds}`,
        );
      }

      assert.match(
        loop(),
        /^The operator reviews a spec with the \[`spec-review` skill\]\(\.\.\/\.\.\/\.claude\/skills\/spec-review\/SKILL\.md\), which holds the review's rules, and runs it again until it is clean\./m,
      );
      assert.match(
        loop(),
        /A clean review opens one closure PR, which lands the spec here with its ledger beside it, accepts the spec's ADRs and closes its issue\./,
      );
      assert.match(
        loop(),
        /The operator's merge of the closure PR is the acceptance\./,
      );
    });
  });

  describe("the specs rules file's specs and requirements rules", () => {
    const specsAndRequirements = () =>
      markdownSection(
        readFileSync(join(repoRoot, "docs/specs/AGENTS.md"), "utf8"),
        "## Specs and requirements",
      );

    test("the specs rules say a spec is a slice of the requirements, so covering less or wording it differently is not a miss", () => {
      assert.match(
        specsAndRequirements(),
        /^- A spec is a slice of the requirements in \[`docs\/requirements\/`\]\(\.\.\/requirements\/\)\./m,
      );
      assert.match(
        specsAndRequirements(),
        /A spec that covers less than a requirement, or words it differently, is a slice, not a miss or a duplicate\./,
      );
    });

    test("the specs rules say requirements never track the specs that slice them", () => {
      assert.match(
        specsAndRequirements(),
        /^- Requirements never track the specs that slice them\b/m,
      );
    });

    test("the specs rules say every spec names at least one requirement, including one it delivers only part of", () => {
      assert.match(
        specsAndRequirements(),
        /^- Every spec names at least one requirement in its `requirements:` list, including each requirement it delivers only part of\./m,
      );
      assert.doesNotMatch(specsAndRequirements(), /may name no requirements/);
    });

    test("closure never touches a requirement, said once in the spec-review skill's closure step", () => {
      assert.match(
        markdownSection(
          readFileSync(
            join(repoRoot, ".claude/skills/spec-review/SKILL.md"),
            "utf8",
          ),
          "### Clean",
        ),
        /touches nothing else: no landed spec, no requirement,/,
      );
      assert.doesNotMatch(specsAndRequirements(), /\bclosure\b/);
    });
  });

  describe("the glossary's terms for building the product", () => {
    const building = () =>
      sectionOf(
        readFileSync(join(repoRoot, "CONTEXT.md"), "utf8"),
        "### Building the product\n",
      );
    const definition = (term: string) =>
      building().split(`**${term}**:\n`)[1]?.split("\n")[0] ?? "";

    const assertDefines = (term: string, says: RegExp) => {
      const text = definition(term);

      assert.ok(text, `CONTEXT.md has no ${term} under Building the product`);
      assert.match(text, says);
    };

    test("CONTEXT.md defines Requirement under Building the product", () =>
      assertDefines(
        "Requirement",
        /^Something the product needs or demands, stated as an end state with its acceptance criteria, and prioritised and classified so that specs can slice it\. It covers the repo's own build tooling as well as what the product ships, and most of its non-functional requirements\. A requirement can cut across specs, and no spec has to deliver all of it\..* A requirement never tracks the specs that slice it\b/,
      ));

    test("CONTEXT.md defines Business rule under Building the product", () =>
      assertDefines(
        "Business rule",
        /^A policy the business holds, recorded with its source, that requirements point up to\. A rule constrains requirements and never names one\.$/,
      ));

    test("CONTEXT.md defines Story ledger under Building the product", () =>
      assertDefines(
        "Story ledger",
        /record of how each of its stories is pinned, one row per story, or per part of a split story/i,
      ));

    test("CONTEXT.md defines Pinned under Building the product", () =>
      assertDefines(
        "Pinned",
        /pinned when a named deterministic test fails if what the story names is deleted/i,
      ));

    test("CONTEXT.md defines Pin under Building the product", () =>
      assertDefines(
        "Pin",
        /^The tests and mutations a story ledger's row names, which together hold its story\. A row that names no tests has no pin\.$/,
      ));

    test("CONTEXT.md defines Touched row under Building the product", () =>
      assertDefines(
        "Touched row",
        /^A row of a landed spec's story ledger that a diff edits, or whose pin, the code its tests share, or what surrounds its mutations it changes, so it is proven again, and judged again where the proof can't settle it\. A touched ledger is one with a touched row\.$/,
      ));

    test("CONTEXT.md defines Eval-only story under Building the product", () =>
      assertDefines(
        "Eval-only story",
        /only an agent's judgement satisfies, so only an eval case can cover it/i,
      ));

    test("CONTEXT.md defines Eval case under Building the product", () =>
      assertDefines(
        "Eval case",
        /^A scripted run of an agent on a skill, graded on what the agent does, that covers one or more eval-only stories\.$/,
      ));

    test("CONTEXT.md defines Case environment under Building the product", () =>
      assertDefines(
        "Case environment",
        /^Everything that can change an eval case's result: its workspace, the skills and hooks it mounts, its prompt and graders, and the pinned models and CLI version\.$/,
      ));

    test("CONTEXT.md defines Stale case under Building the product", () =>
      assertDefines(
        "Stale case",
        /^An eval case whose environment differs from the one its last recorded result came from, so that result no longer counts until it runs again\.$/,
      ));

    test("CONTEXT.md defines Canary case under Building the product", () =>
      assertDefines(
        "Canary case",
        /^The eval case run first in every eval run, to show the run's environment works\. When it fails, nothing from the run is recorded\.$/,
      ));

    test('CONTEXT.md reserves "pinned" for a deterministic test and "covered by an eval" for an eval case', () => {
      assertDefines("Pinned", /\bpinned when a named deterministic test\b/i);
      assertDefines(
        "Eval-only story",
        /A story with an eval case is "covered by an eval", never "pinned"\./,
      );
    });

    test("CONTEXT.md defines Ticket under Building the product", () =>
      assertDefines(
        "Ticket",
        /^An issue sized for one agent session to build, usually a sub-issue of a spec\. Its PR closes it\.$/,
      ));

    test("CONTEXT.md defines Binding check under Building the product", () => {
      assertDefines(
        "Binding check",
        /^A check whose failure stops work from moving on: an agent's turn ending, a push, or a merge\. A check that only reports is advisory, not binding\.$/,
      );
      assert.match(
        building().split("**Binding check**:\n")[1]?.split("\n")[1] ?? "",
        /^_Avoid_: gate, guard, required check \(a required check is one way to bind, at merge\)$/,
      );
    });

    test("CONTEXT.md defines Enforcer under Building the product", () => {
      assertDefines(
        "Enforcer",
        /^The one check that holds a rule, so nobody has to remember it\. A rule with no enforcer is a judgement call\.$/,
      );
      assert.equal(
        building().split("**Enforcer**:\n")[1]?.split("\n")[1],
        "_Avoid_: guard, validator",
      );
    });

    test("CONTEXT.md defines Passing run under Building the product", () =>
      assertDefines(
        "Passing run",
        /^One run of an eval case in which every scored grader passed, deterministic and model-judged alike\.$/,
      ));

    test("CONTEXT.md defines Run budget under Building the product", () =>
      assertDefines(
        "Run budget",
        /^The bar spec review holds a spec to before any reviewer starts: once the spec's sub-issues name three or more findings runs, the distinct commits in their "Found by spec review \(…\) at <commit>" lines, waived ones included, spec review lists the open sub-issues and asks the operator whether to review again or stop to fix or waive them\. It reviews only on their yes\.$/,
      ));

    test("CONTEXT.md defines Verdict under Building the product", () =>
      assertDefines(
        "Verdict",
        /^An eval case's pass or fail, from how many of its runs were passing runs: it passes at 3 of 3, or at 4 or more of 5\. A case tagged `pass-k` passes instead when its story agreement is at least 0\.9\. A case's score is a measurement and decides nothing\.$/,
      ));

    test("CONTEXT.md defines Story agreement under Building the product", () =>
      assertDefines(
        "Story agreement",
        /^Of the stories a `pass-k` eval case's spec lists or any of its runs classes, the share that all its runs class the same way, as the same parts with the same classes\. A story missing from a run, or from every run, disagrees\.$/,
      ));

    test("CONTEXT.md defines Regressed case under Building the product", () =>
      assertDefines(
        "Regressed case",
        /^An eval case whose last verdict is fail\. An eval run reports it, and does not fail because of it\.$/,
      ));

    test("CONTEXT.md defines Core skill under Building the product", () =>
      assertDefines(
        "Core skill",
        /^A model-invoked skill that owns rules more than one skill applies, which other skills call for those rules\.$/,
      ));

    test("CONTEXT.md defines Orchestrator skill under Building the product", () =>
      assertDefines(
        "Orchestrator skill",
        /^A skill, usually started by the operator, whose steps call core skills and hold only the rules no other skill applies\.$/,
      ));

    test("CONTEXT.md defines Routing case under Building the product", () =>
      assertDefines(
        "Routing case",
        /^An eval case graded only on whether an orchestrator skill calls the core skill it should\.$/,
      ));
  });

  describe("REQ-0050, an eval run's verdicts", () => {
    const path =
      "docs/requirements/0050-an-eval-run-gives-each-case-a-verdict-and-fails-only-when-it-could-not-score.md";
    const text = () => readFileSync(join(repoRoot, path), "utf8");
    const criteria = () => markdownSection(text(), "## Acceptance criteria");

    test("REQ-0050 is a draft requirement deriving from REQ-0023", () => {
      const front = readFrontMatter(text());

      assert.ok(front.ok, `${path}: ${front.ok || front.message}`);
      assert.ok(isMapping(front.data), `${path}'s front matter isn't a map`);
      assert.equal(front.data.id, "REQ-0050");
      assert.equal(front.data.type, "requirement");
      assert.equal(front.data.status, "draft");
      assert.deepEqual(front.data["derives-from"], [
        "0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md",
      ]);
    });

    test("REQ-0050 states its pass mark, that a regressed case is reported and doesn't fail the run, and that only a run that couldn't score fails", () => {
      const lines = criteria().split("\n");
      for (const says of [
        /^- \[ \] Each eval case's verdict follows a pass mark stated where the eval command is documented\.$/,
        /^- \[ \] A regressed case is reported by the eval run that found it\.$/,
        /^- \[ \] A regressed case doesn't fail the eval run\.$/,
        /^- \[ \] An eval run fails only when it couldn't score: the environment check failed, a case couldn't be scored, or the command refused\.$/,
      ])
        assert.ok(
          lines.some((line) => says.test(line)),
          `${path}'s acceptance criteria don't match ${says}`,
        );
    });
  });

  describe("the evals feature reference", () => {
    const path = "docs/guides/reference/features/evaluate-the-skills.md";
    const text = () =>
      readFileSync(join(repoRoot, path), "utf8").replace(/\s+/g, " ");

    test("the evals feature reference states the verdict rule", () =>
      assert.match(
        text(),
        /its `verdict`, `pass` at 3 of 3 or at 4 or more of 5 and `fail` otherwise/,
      ));

    test("the evals feature reference states a pass-k case's 0.9 pass mark as a revisable regression alarm", () => {
      assert.match(
        text(),
        /Its verdict is `pass` at a story agreement of 0\.9 or more\. The 0\.9 pass mark is a regression alarm, revisable when the cases show it is set wrong, not a measured bound/,
      );
    });

    test("the evals feature reference says a regressed case doesn't fail a run, and what does", () => {
      assert.match(
        text(),
        /A regressed case is reported and doesn't fail the run/,
      );
      assert.match(
        text(),
        /It exits 1 only when a case is listed to rerun or the canary failed, whatever the verdicts/,
      );
    });

    test("the evals feature reference says what a case environment holds, how a case gets its CLIs, and that the runner's own code is left out", () => {
      for (const says of [
        /Each case has one \*\*case environment\*\*: everything that can change its result, built in one place\./,
        /- \*\*The pins\*\*: the model, the judge model and the `claude` CLI version/,
        /- \*\*The workspace\*\*: each CLI the case uses, `scripts\/wiki\.ts` or `scripts\/specs\.ts`, as a bundle with its packages inside, and beside `specs` the test reporter `specs pinned` needs; a generated `package\.json`, holding only the module type and a script for each CLI laid; the case's declared inputs; and the case's own `workspace\/` files\./,
        /- \*\*The eval plugin\*\*: the case's own folder, its prompt and graders included, its skill's folder in `\.claude\/skills\/`, and the folder of each core and skill it declares, whole\./,
        /\*\*The CLIs a case gets\*\* are worked out, never declared\. It gets a CLI when its prompt, or any file of a skill it mounts whole, names that CLI's npm command, `npm run wiki` or `npm run specs`\. A stub doesn't count/,
        /A case that declares `\.claude\/settings\.json` gets the wiki CLI too/,
        /A case that uses neither CLI gets neither/,
        /It leaves out the case's \*\*coverage tags\*\*, `spec:` and `story:`, .*?: they are neither hashed nor laid/,
        /Its other tags stay, such as `canary`, `trigger`, `routing` and `pass-k`/,
        /Some skills are mounted as a \*\*stub\*\*: the skill's own `SKILL\.md` front matter, its real name and description, and a body saying "Reply `core called` and stop"\./,
        /- \*\*A case tagged `routing`\*\* gets a stub of each core it declares in place of the core/,
        /- \*\*A case tagged `trigger`\*\* gets its own skill, and the cores and skills it declares, whole, and every other skill as a stub/,
        /The runner's own code is left out: `run`, the steps of `scaffold` and the git setup of `fake-gh`\. After a change to it that matters, start a full run by hand, with `npm run evals -- run --all`\./,
      ]) {
        assert.match(text(), says);
      }
    });

    test("the evals feature reference names every evals test that the case environment's story ledger names", () => {
      const evalsTests = "tests/evals.test.ts";
      const evalsTestNames = (tests: { file: string; name: string }[]) =>
        tests.filter(({ file }) => file === evalsTests).map(({ name }) => name);
      const { rows } = storyLedger.parse(
        JSON.parse(
          readFileSync(
            join(
              repoRoot,
              "docs/specs/case-environment-an-eval-case-goes-stale-only-when-something-it-uses-changes.ledger.json",
            ),
            "utf8",
          ),
        ),
      );
      const pinning = new Set(evalsTestNames(rows.flatMap((row) => row.tests)));
      assert.ok(pinning.size > 0, `the ledger names no test in ${evalsTests}`);

      const read = readFrontMatter(readFileSync(join(repoRoot, path), "utf8"));
      assert.ok(read.ok, path);
      const listed = new Set(evalsTestNames(feature.parse(read.data).tests));

      assert.deepEqual(
        [...pinning].filter((name) => !listed.has(name)),
        [],
      );
    });
  });

  test("the Eval layer ledger's story 10 row names #505 story 3 as its successor", () => {
    const path = "docs/specs/eval-layer.ledger.json";
    const { rows } = storyLedger.parse(
      JSON.parse(readFileSync(join(repoRoot, path), "utf8")),
    );
    const row = rows.find((r) => r.story === 10);

    assert.ok(row, `${path} has no story 10 row`);
    assert.deepEqual(row.supersededBy, {
      issue: "https://github.com/rehbeinjarrod/scorpion/issues/505",
      story: 3,
    });
  });

  describe("the glossary's terms for filing research", () => {
    const glossary = () => readFileSync(join(repoRoot, "CONTEXT.md"), "utf8");
    const filing = () => markdownSection(glossary(), "#### Filing (PARA)");
    const entry = (term: string) =>
      filing().split(`**${term}**:\n`)[1]?.split("\n") ?? [];

    test("CONTEXT.md defines Objective as the build outcome a project serves, named by one fixed link", () => {
      const [definition = ""] = entry("Objective");

      assert.ok(definition, "CONTEXT.md has no Objective under Filing (PARA)");
      assert.match(
        definition,
        /^The build outcome a project serves, named by one fixed link: a spec's issue, a requirement, an ADR or a landed spec\. It names the outcome and never tracks progress towards it; the issue tracker does that\.$/,
      );
    });

    test("Objective's Avoid line lists goal and not objective", () => {
      const avoid = entry("Objective")[1] ?? "";

      assert.match(avoid, /^_Avoid_: /);
      const words = avoid.replace(/^_Avoid_: /, "").split(/,\s*/);
      assert.ok(words.includes("goal"), `${avoid} doesn't list goal`);
      assert.ok(!words.includes("objective"), `${avoid} lists objective`);
    });

    test("CONTEXT.md has no Goal entry, and its Project and Resource entries say objective", () => {
      assert.doesNotMatch(glossary(), /^\*\*Goal\*\*:$/m);
      assert.match(
        entry("Project")[0] ?? "",
        /^Research serving one named build objective, filed while that objective is live\./,
      );
      assert.match(
        entry("Resource")[0] ?? "",
        /^Reference research on a topic, not tied to an objective\.$/,
      );
    });
  });
});

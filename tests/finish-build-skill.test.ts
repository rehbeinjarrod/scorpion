import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { readFrontMatter } from "../src/markdown/front-matter.ts";
import { section as markdownSection } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");
const skill = () => read(".claude/skills/finish-build/SKILL.md");
const afterReview = () =>
  markdownSection(skill(), "## After acting on the code review").trim();

function paragraph(start: string) {
  const found = afterReview()
    .split("\n\n")
    .find((p) => p.startsWith(start));
  assert.ok(found, `the finish-build skill has no "${start}" paragraph`);
  return found;
}

describe("the finish-build skill", () => {
  test("finish-build is a core: model-invocable and hidden from the operator's menu", () => {
    const result = readFrontMatter(skill());
    assert.ok(result.ok, result.ok ? "" : result.message);
    const data = result.data as Record<string, unknown>;
    assert.equal(data.name, "finish-build");
    assert.equal(data["user-invocable"], false);
    assert.notEqual(data["disable-model-invocation"], true);
  });

  test("the root AGENTS.md names both moments to call finish-build, and repeats none of its steps", () => {
    const agents = read("AGENTS.md");
    assert.match(
      agents,
      /^Call the `finish-build` skill when your diff breaks a story ledger's row, before you edit the row, and again after acting on the code review: it holds the rest of the build\.$/m,
    );
    const steps = skill()
      .split("\n")
      .filter((line) =>
        /^(- |When |After |Run |Change |The build )/.test(line),
      );
    assert.ok(steps.length > 10, `only ${steps.length} steps`);
    for (const step of steps) assert.ok(!agents.includes(step), step);
    assert.doesNotMatch(agents, /comment-sicko|review-ledger|`judge`/);
  });

  describe("the finish-build skill's comment rule", () => {
    const rule = () => {
      const found = afterReview()
        .split("\n\n")
        .find((p) => p.includes("`pstack:comment-sicko`"));
      assert.ok(found, "the finish-build skill has no comment rule paragraph");
      return found;
    };

    test("the finish-build skill tells an agent whose ticket changed code to spawn comment-sicko on its diff, after the code review and before mutate", () => {
      assert.match(
        rule(),
        /^When your ticket changed code in `src\/`, `scripts\/` or `tests\/`, spawn `pstack:comment-sicko` on your diff, after acting on the code review and before `mutate`\./,
      );
    });

    test("the finish-build skill says no comment in this repo defines a public API contract", () => {
      assert.match(
        rule(),
        /No comment in this repo defines a public API contract\./,
      );
    });

    test("the finish-build skill says how to check comment-sicko's result", () => {
      assert.match(
        rule(),
        /Undo any change it makes that isn't to a comment, restore a comment only with proof that one of `comment-sicko`'s own exceptions applies, and reject a flag only when it is factually wrong, with the reason in your final message\./,
      );
    });

    test("the finish-build skill says to fix what comment-sicko flags within the diff, and to hold with a test or type what only a deleted comment stated", () => {
      assert.match(
        rule(),
        /Fix what it flags within your diff, and add a test or type for behaviour that only a deleted comment stated\./,
      );
    });

    test("the finish-build skill says to note a missing pstack in the final message and carry on", () => {
      assert.match(
        rule(),
        /When pstack isn't installed, say so in your final message and carry on\.$/,
      );
    });
  });

  test("the finish-build skill gives the steps after the code review in order: comment-sicko, mutate, the proof, then the evals", () => {
    const paragraphs = afterReview().split("\n\n");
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

  describe("the finish-build skill's rule for a row the diff breaks", () => {
    const rule = () =>
      markdownSection(
        skill(),
        "## When your diff breaks a ledger's row",
      ).trim();

    test("the finish-build skill lets the implementing session make exactly three edits to a row its diff breaks, in the commit that breaks it", () => {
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

    test("the finish-build skill says the implementing session changes nothing else in a row, and that every row it edits is still judged", () => {
      assert.match(
        rule(),
        /^Change nothing else in a row\. The proof below lists every row you edit under `judge`, so it is still judged\.$/m,
      );
    });

    test("the finish-build skill leaves a row red when the diff deleted its test or mutated text with no successor, and declares it in the commit message", () => {
      assert.match(
        rule(),
        /^When your diff deleted a test a row names, or the text it mutates, and nothing takes its place, leave the row for the agent that judges the proof\. Say in the commit message that `check` is red and which rows cause it\.$/m,
      );
    });
  });

  describe("the finish-build skill's touched rows rule", () => {
    const rule = () => paragraph("After acting on the code review, ");
    const againRule = () => paragraph("Run the proof again ");

    test("the finish-build skill has an agent commit its work, then run specs pinned --base, after acting on the code review", () => {
      assert.match(
        rule(),
        /^After acting on the code review, `comment-sicko` and `mutate`, commit your work, then run the \*\*proof\*\*, `npm run specs -- pinned --base origin\/main`\./,
      );
    });

    test("the finish-build skill has one fresh agent, not a fork, call review-ledger with the rows left to judge, and its result committed", () => {
      assert.match(
        rule(),
        /When it lists any row under `judge`, spawn one fresh `general-purpose` agent, not a fork, so your context doesn't shape its judgement, and have it call the `review-ledger` skill with all of those rows, the proof's JSON and `origin\/main` as the base\. .*Commit what it hands back\./,
      );
    });

    test("the finish-build skill has the proof's own JSON put in the ledger agent's prompt, with no second run to get it", () => {
      assert.match(
        rule(),
        /Put the JSON your run printed in its prompt, and don't run the proof again to get it\./,
      );
    });

    test("the finish-build skill starts no agent when no row is left to judge", () => {
      assert.match(rule(), /When `judge` is empty, start no agent\./);
    });

    test("the finish-build skill says the implementing session never repairs a finding itself", () => {
      assert.match(
        rule(),
        /Never repair a finding of the proof yourself, such as by re-pinning its row: leave it to that agent\./,
      );
    });

    test("the finish-build skill has the rows settled, the rows judged and each row change given in the final message", () => {
      assert.match(
        rule(),
        /In your final message, say how many rows were settled and how many judged, counting each row once across every proof, and give each row change with its reason\.$/,
      );
    });

    test("the finish-build skill runs the proof again after any later commit, except the ledger agent's own and one that only records eval results", () => {
      assert.match(
        againRule(),
        /^Run the proof again after any later commit, except the ledger agent's own and one that only records eval results\./,
      );
    });

    test("the finish-build skill hands the rows a later proof newly lists, or newly faults, to the same ledger agent, resumed, and to no agent when there are none", () => {
      assert.match(
        againRule(),
        /When it lists a row under `judge` that no earlier proof did, or a new `proof-finding` on one already judged, resume the same ledger agent with those rows and the new JSON, or start one as above if none has run\. When it lists neither, start and resume no agent\.$/,
      );
    });
  });

  describe("the finish-build skill's mutate rule", () => {
    const rule = () => {
      const found = afterReview()
        .split("\n\n")
        .find((p) => p.includes("run `npm run mutate -- --base origin/main`"));
      assert.ok(found, "the finish-build skill has no mutate rule paragraph");
      return found;
    };

    test("the finish-build skill tells an agent whose ticket changed code in scope to run mutate once, after acting on the code review", () => {
      assert.match(
        rule(),
        /^When your ticket changed `src\/` outside `src\/schemas\/`, run `npm run mutate -- --base origin\/main` once, after acting on the code review and before the proof\./,
      );
    });

    test("the finish-build skill says to kill, simplify or give a reason for each survivor", () => {
      assert.match(
        rule(),
        /For each survivor it lists, kill it with a test, simplify the code, or give the reason it stays in your final message\./,
      );
    });

    test("the finish-build skill says not to run mutate again to check the answers, and leaves new survivors to whole-scope runs", () => {
      assert.match(
        rule(),
        /Don't run it again to check those answers: a survivor they introduce is left to a later run of the whole scope\./,
      );
    });
  });

  describe("the finish-build skill's eval case rule", () => {
    const runRule = () =>
      paragraph("When your ticket adds or edits an eval case, ");
    const verdictRule = () => paragraph("The build isn't finished until ");
    const cannotRunRule = () => paragraph("When the machine can't run evals, ");

    test("the finish-build skill has an agent whose ticket adds or edits an eval case run it last in the build, after the proof, without asking", () => {
      assert.match(
        runRule(),
        /^When your ticket adds or edits an eval case, run it on your branch as the last step of the build, after the proof and any ledger agent, without asking the operator\./,
      );
    });

    test("the finish-build skill has the agent pick the cases from the causes evals stale --base gives, and run none when it added or edited no case", () => {
      assert.match(
        runRule(),
        /Pick the cases from the causes `npm run evals -- stale --base origin\/main` gives under `changed`: a new case has the cause `new case`, and an edited one has its own folder among its causes\. With neither, run no evals\./,
      );
    });

    test("the finish-build skill runs a new case with its skill's stale cases, an edited case alone, and leaves every other stale case to the PR", () => {
      assert.match(
        runRule(),
        /run `npm run evals -- run --stale --base origin\/main` with a `--case` glob for each new case's skill, such as `--case 'pr\/\*'`, and one for each edited case, such as `--case pr\/<case>`\. Leave every other stale case for the PR to list\./,
      );
    });

    test("the finish-build skill has the eval results committed in the eval ledger on the ticket's branch", () => {
      assert.match(
        runRule(),
        /Commit the results in `evals\/ledger\.json` on the ticket's branch\.$/,
      );
    });

    test("the finish-build skill says the build isn't finished until each new eval case has a pass verdict", () => {
      assert.match(
        verdictRule(),
        /^The build isn't finished until each new case has a `pass` verdict, so fix one that fails\./,
      );
    });

    test("the finish-build skill has the eval run repeated for a case it gave no result", () => {
      assert.match(
        verdictRule(),
        /Repeat the run for a case it lists under `rerun`, which has no result\./,
      );
    });

    test("the finish-build skill has an existing eval case that fails run once more, then fixed or given with both results", () => {
      assert.match(
        verdictRule(),
        /Run an existing case that fails once more, by `--case` without `--stale`\. If it fails again, fix it, or give both results in your final message\./,
      );
    });

    test("the finish-build skill has the same evals run again after a fix, with no rule of its own for the proof", () => {
      assert.match(
        verdictRule(),
        /When a regressed case leads to a fix, commit it, then repeat the same eval run, still as the last step\.$/,
      );
      assert.doesNotMatch(verdictRule(), /specs -- pinned|proof/);
    });

    test("the finish-build skill has an agent whose machine can't run evals say which cases haven't run and why, and finish the build", () => {
      assert.match(
        cannotRunRule(),
        /^When the machine can't run evals, such as with no token or a failing canary, say in your final message which cases haven't run and why, and finish the build\.$/,
      );
    });
  });
});

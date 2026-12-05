import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

// Spec #1, story 37a: what the lint skill and the wiki rules say about the
// judgement pass, pinned in place. An agent following them (37b) needs an
// eval.
describe("the wiki-lint skill's judgement pass and the rules' Lint section", () => {
  const skill = () => read(".claude/skills/wiki-lint/SKILL.md");
  const rules = () => read("docs/research/AGENTS.md");
  const lint = () => section(rules(), "### Lint");
  const judgement = "## 3. Judgement pass";
  const settle = "## 4. Settle with the operator";
  const log = "## 5. Log";
  // The titles of the skill's numbered steps, in order.
  const headings = () =>
    [...skill().matchAll(/^## \d\. (.+)$/gm)].map(([, title]) => title);

  // Story 37a: the judgement pass runs after the script, then is settled
  // with the operator, then logged.
  test("the judgement pass follows the script pass and comes before settling and the log", () => {
    const steps = headings();
    const positions = [
      "Script pass",
      "Judgement pass",
      "Settle with the operator",
      "Log",
    ].map((s) => steps.indexOf(s));

    assert.ok(
      positions.every((i) => i !== -1),
      `the lint skill is missing a step: ${steps.join(", ")}`,
    );
    assert.deepEqual(
      [...positions].sort((a, b) => a - b),
      positions,
      "the lint skill's steps are out of order",
    );
  });

  // Story 37a: the four kinds of judgement finding the spec names, plus
  // unsupported claims, which the rules also call for.
  test("the judgement pass looks for contradictions, unsupported and superseded claims, missing pages and gaps", () => {
    for (const [label, pattern] of [
      ["Contradictions", /two pages state findings that can't both be true/],
      ["Unsupported claims", /a finding the sources its page lists don't say/],
      ["Superseded claims", /a finding a newer source has overtaken/],
      [
        "Missing pages",
        /a concept or entity that findings on two or more pages rest on, with no page of its own/,
      ],
      [
        "Gaps",
        /data a page needs but no source gives, open questions the pages raise/,
      ],
    ] as const) {
      assert.match(bullet(skill(), judgement, label), pattern, label);
    }
    assert.match(
      bullet(skill(), judgement, "Gaps"),
      /Phrase each as a question worth researching next\./,
    );
    assert.match(
      section(skill(), judgement),
      /Done when every page has been read and every judgement finding names the pages it rests on\./,
    );
  });

  // Story 37a: pages change only as the operator agrees.
  test("judgement findings change pages only as the operator agrees", () => {
    const text = section(skill(), settle);

    assert.match(
      text,
      /Act only on what the operator agrees to, by the rules, and run `npm run wiki -- lint` again when you changed anything\./,
    );
    assert.match(
      text,
      /Agent-started, skip this step: every judgement finding stays open for step 5\./,
    );
    assert.match(
      text,
      /A lint never writes a new page from memory\. Every new finding comes in through a source, so a missing page or a gap stays open until research fills it/,
    );
    assert.match(
      bullet(skill(), settle, "Missing page or gap"),
      /leave it open for a future research and ingest\./,
    );
    assert.match(
      skill().split(/^## 1\. /m)[0] ?? "",
      /Only the operator agrees to a fix by hand\. When an agent started this lint, or asks for it on someone's behalf, it is \*\*agent-started\*\*: run both passes, let `--fix` make its safe fixes, ask nothing, change nothing else, and log every other finding, judgement findings included, under Open\./,
    );
  });

  // Story 37a: what isn't settled is logged as open.
  test("judgement findings left unsettled are logged as open", () => {
    const text = section(skill(), log);

    assert.match(
      text,
      /\*\*Open\*\* lists every finding still open, one sub-bullet each: the script's by rule and file, then the judgement findings\./,
    );
    assert.match(
      text,
      /The opening line counts findings: those fixed, by the script or by hand, judgement findings settled included, and those still open\./,
    );
    assert.match(
      section(skill(), "## 6. Check"),
      /Report what was fixed, what is open, and the research the gaps suggest\./,
    );
  });

  // Story 37a: the rules are the authority the skill defers to.
  test("the wiki rules call for judgement checks that change pages only as the operator agrees", () => {
    const text = lint();

    assert.match(
      text,
      /^2\. Judgement checks: contradictions between pages, findings that newer sources have overtaken, claims the cited sources don't make, concepts with no page, and gaps or questions worth researching next\./m,
    );
    assert.match(
      text,
      /These change pages only as the operator agrees: an overtaken or contradicted finding gets the markers in "Drafts and disputes", an unsupported claim is reworded to what its sources say, and a missing page or a gap stays open until a source fills it\./,
    );
    assert.match(
      text,
      /An agent-started lint runs both passes, fixes only what `--fix` fixes, and lists every other finding, judgement findings included, as open/,
    );
  });
});

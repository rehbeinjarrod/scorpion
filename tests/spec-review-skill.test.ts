import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section as markdownSection } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const skill = () =>
  readFileSync(join(repoRoot, ".claude/skills/spec-review/SKILL.md"), "utf8");
const section = (heading: string) => markdownSection(skill(), heading);
// A reviewer's brief is the one line opening with its bold label.
const brief = (label: string) =>
  skill()
    .split("\n")
    .find((line) => line.startsWith(`**${label}**`)) ?? "";

// Spec review writes and keeps each spec's story ledger, and groups its
// findings. Its behaviour is eval-only until evals exist, so these tests pin
// the skill's text, read in place.
describe("the spec-review skill's story ledger and grouped findings", () => {
  const coverageBrief = () => brief("Coverage brief");

  test("the coverage brief classifies by the rule in the specs rules file, without restating it", () => {
    const brief = coverageBrief();

    assert.ok(brief, "the skill has no coverage brief");
    assert.match(brief, /\*Classifying a story\* in `docs\/specs\/AGENTS\.md`/);
    for (const clause of [/one-off event/i, /wording pins count/i]) {
      assert.doesNotMatch(brief, clause, "the brief restates the rule");
    }
  });

  test("the coverage brief returns every row on a first run, and only the changed rows, each with its reason, against a ledger on main", () => {
    const brief = coverageBrief();

    assert.match(brief, /With no ledger given, return a row for every story/);
    assert.match(
      brief,
      /return only the rows to add, change or remove, each with its reason/,
    );
  });

  test("eval-only rows are listed in the coverage report, not raised as findings", () => {
    assert.match(
      coverageBrief(),
      /the `eval-only` rows, listed by story: they aren't findings/,
    );
  });

  test("the skill runs the specs check on the ledger before handing it on", () => {
    const ledger = section("## 5. Ledger");

    assert.ok(ledger, "the skill has no Ledger step");
    assert.match(ledger, /npm run specs -- check/);
    assert.match(ledger, /never hand on a ledger the check rejects/i);
  });

  test("a findings run puts the full ledger in the first sub-issue's body, as a fenced JSON block, with a criterion to commit it", () => {
    const findings = section("### Findings");

    assert.match(
      findings,
      /first sub-issue's body carries the full ledger, as a fenced JSON block/i,
    );
    assert.match(findings, /```json/);
    assert.match(
      findings,
      /- \[ \] `docs\/specs\/<slug>\.ledger\.json` is committed/,
    );
  });

  test("a clean run commits the ledger in the closure PR", () => {
    assert.match(section("### Clean"), /lands the spec, commits its ledger/i);
    assert.match(
      section("#### Push"),
      /Commit the spec file, the spec's ledger and the accepted ADRs/,
    );
  });

  test("closure's file check allows the spec's ledger", () => {
    assert.match(
      section("#### Check"),
      /must list only the new spec file, the spec's ledger and the accepted ADRs/,
    );
  });

  test("findings are grouped one sub-issue per spec subsection and axis, split when too big for one agent session", () => {
    const findings = section("### Findings");

    assert.match(findings, /one sub-issue per spec subsection and axis/i);
    assert.match(findings, /too big for one agent session/i);
    assert.match(findings, /each with its axis and the spec line/i);
  });

  test("the sift still matches waived and open sub-issues finding by finding", () => {
    assert.match(section("## 4. Sift"), /finding by finding/i);
  });
});

// The review's shape: what it runs on, its two reviewers kept apart, and the
// single outcome each run ends in. The skill and the specs rules both say it,
// so these tests pin both, read in place.
describe("the spec-review skill's reviewers, sift and outcomes", () => {
  const rules = () =>
    readFileSync(join(repoRoot, "docs/specs/AGENTS.md"), "utf8");
  const findingsRule = () =>
    bullet(rules(), "## Spec review and closure", "Findings.");

  test("the skill takes a spec issue number as its argument", () => {
    assert.match(skill(), /^argument-hint: <spec issue number>$/m);
    assert.match(skill(), /^The argument is the spec issue's number\.$/m);
  });

  test("the skill pins a clean main and passes the done sub-issues and their PRs to the reviewers as pointers", () => {
    const pin = section("## 1. Pin `main`");
    assert.match(
      pin,
      /^Run `git fetch origin main`, then check that the checkout is on `main`,/m,
    );
    assert.match(pin, /`git status --porcelain` prints nothing/);
    assert.match(
      pin,
      /`git rev-parse HEAD` equals `git rev-parse origin\/main`\. When any check fails, say which, and stop/,
    );

    assert.match(
      section("## 3. Review"),
      /the \*\*done\*\* sub-issues, each as `#S title` with its merged PRs as `PR #P title`, as pointers to where to look/,
    );
  });

  test("the conformance brief asks for missing or partial behaviour, scope creep and behaviour built wrong, each quoting the spec line", () => {
    const conformance = brief("Conformance brief");

    assert.ok(conformance, "the skill has no conformance brief");
    assert.match(conformance, /\(a\) [^(]*missing or partial/);
    assert.match(conformance, /\(b\) [^(]*\(scope creep\)/);
    assert.match(conformance, /\(c\) [^(]*the implementation looks wrong/);
    assert.match(conformance, /Quote the spec line for each finding/);
  });

  test("the coverage brief reports a test or enforcer row with no tests as a finding, even when the code works", () => {
    assert.match(
      brief("Coverage brief"),
      /\(a\) `test` or `enforcer` rows with no tests, even when the code works,.*: these are the findings/,
    );
  });

  test("the skill spawns both reviewers in one message with fresh context, and presents their reports side by side without merging or reranking", () => {
    assert.match(
      section("## 3. Review"),
      /Spawn both reviewers in one message, as two `general-purpose` subagents, so they run in parallel with fresh context\./,
    );

    const aggregate = section("## 6. Aggregate");
    assert.match(
      aggregate,
      /under `## Conformance` and `## Coverage` headings/,
    );
    assert.match(
      aggregate,
      /Each axis stands alone, in its reviewer's order, so one can't mask the other/,
    );
  });

  test("the findings outcome opens each sub-issue labelled ready-for-agent under the spec, then stops", () => {
    const findings = section("### Findings");

    assert.match(findings, /gh issue create --label ready-for-agent /);
    assert.match(
      findings,
      /gh api --method POST repos\/\{owner\}\/\{repo\}\/issues\/N\/sub_issues/,
    );
    assert.match(findings, /and any closure PR you closed, and stop\./);

    assert.match(
      findingsRule(),
      /Open the findings as sub-issues of the spec, labelled `ready-for-agent`/,
    );
    assert.match(findingsRule(), /\bThen stop\./);
  });

  test("the skill skips findings whose sub-issue was closed as not planned", () => {
    assert.match(
      section("## 2. Gather the spec"),
      /- \*\*Waived\*\*: closed with `state_reason` `not_planned`\./,
    );
    assert.match(
      section("## 4. Sift"),
      /- \*\*Waived\*\*: a waived sub-issue already raised the same gap .*\. Skip it,/,
    );

    assert.match(
      findingsRule(),
      /The operator waives a finding by closing its sub-issue as "not planned" with a reason, and later reviews skip it\./,
    );
  });

  test("the skill and the specs rules end each run in exactly one outcome, findings or a closure PR", () => {
    const outcome = section("## 7. Outcome");
    assert.match(outcome, /^Take exactly one\./m);
    assert.match(outcome, /^### Findings$/m);
    assert.match(outcome, /^### Clean$/m);
    assert.match(
      section("### Clean"),
      /When step 4 left no new finding, open the closure PR/,
    );

    assert.match(
      markdownSection(rules(), "## Spec review and closure"),
      /Each run ends in exactly one outcome, never both:/,
    );
  });

  test("the skill and the specs rules say the review runs again once its findings are fixed or waived", () => {
    assert.match(
      section("### Findings"),
      /The operator runs the review again once they are fixed or waived\./,
    );

    assert.match(
      findingsRule(),
      /the review runs again once they are fixed\. The operator waives a finding/,
    );
  });
});

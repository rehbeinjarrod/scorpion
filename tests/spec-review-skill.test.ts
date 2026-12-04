import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));

// Spec review writes and keeps each spec's story ledger, and groups its
// findings. Its behaviour is eval-only until evals exist, so these tests pin
// the skill's text, read in place.
describe("the spec-review skill's story ledger and grouped findings", () => {
  const skill = () =>
    readFileSync(join(repoRoot, ".claude/skills/spec-review/SKILL.md"), "utf8");
  // The text under a heading, up to the next heading of the same or a higher
  // level. Headings inside fenced blocks, such as an issue body's, don't count.
  const section = (heading: string) => {
    const level = heading.indexOf(" ");
    const lines = skill().split("\n");
    const start = lines.indexOf(heading);
    if (start === -1) return "";
    let fence = "";
    const body: string[] = [];
    for (const line of lines.slice(start + 1)) {
      const marker = /^(`{3,})/.exec(line)?.[1];
      if (marker && (!fence || marker === fence)) {
        fence = fence ? "" : marker;
      } else if (!fence && new RegExp(`^#{1,${level}} `).test(line)) {
        break;
      }
      body.push(line);
    }
    return body.join("\n");
  };
  const coverageBrief = () =>
    skill()
      .split("\n")
      .find((line) => line.startsWith("**Coverage brief**")) ?? "";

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

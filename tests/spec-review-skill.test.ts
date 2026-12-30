import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { section as markdownSection } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const skill = () =>
  readFileSync(join(repoRoot, ".claude/skills/spec-review/SKILL.md"), "utf8");
const section = (heading: string) => markdownSection(skill(), heading);
const brief = (label: string) =>
  skill()
    .split("\n")
    .find((line) => line.startsWith(`**${label}**`)) ?? "";

describe("the spec-review skill's story ledger and grouped findings", () => {
  const coverageBrief = () => brief("Coverage brief");
  const ledgersRules = () =>
    readFileSync(
      join(repoRoot, ".claude/skills/review-ledger/references/ledger.md"),
      "utf8",
    );
  const ledgerRule = () =>
    markdownSection(
      readFileSync(join(repoRoot, "docs/specs/AGENTS.md"), "utf8"),
      "## The story ledger",
    );

  test("the coverage brief has the reviewer call the classify-stories core by its bare name for its classes, with only the ledger's rules pasted into its prompt, and doesn't restate the clauses", () => {
    const brief = coverageBrief();

    assert.ok(brief, "the skill has no coverage brief");
    assert.match(
      section("## 3. Review"),
      /^- for the coverage reviewer only, \[the ledger's rules\]\(\.\.\/review-ledger\/references\/ledger\.md\) from the `review-ledger` skill, verbatim;$/m,
    );
    assert.doesNotMatch(section("## 3. Review"), /classify-stories\/SKILL\.md/);
    assert.match(
      brief,
      /Call the `classify-stories` skill with the Skill tool, by that bare name,/,
    );
    assert.match(brief, /build a row from each entry it hands back/);
    for (const clause of [
      /one-off event/i,
      /\bartifact\b.*(?:→|\bis) `test`/i,
      /wording pins count/i,
      /code behaviour/i,
      /must hold every time/i,
      /\bjudgement\b.*(?:→|\bis) `eval-only`/i,
    ]) {
      assert.doesNotMatch(brief, clause, "the brief restates the rule");
    }
  });

  test("the coverage brief returns every row on a first run, and only the changed rows, each with its reason, against a ledger on main", () => {
    const brief = coverageBrief();

    assert.match(
      brief,
      /With no ledger given, write a row for every story and part, with `issue` set to the spec issue's URL\./,
    );
    assert.match(
      brief,
      /it is the one on `main`: apply to it, and return, only the rows to add, change or remove, each with its reason, and for a class flip say why the class changed\. Keep every other row, and the order, as they are, and with no row to change write nothing\./,
    );
  });

  test("the coverage brief asks for the deterministic tests that would fail if a story's behaviour were removed, named in its row", () => {
    const brief = coverageBrief();

    assert.match(
      brief,
      /For each `test` or `enforcer` story or part, find the deterministic tests that would fail if its behaviour were removed/,
    );
    assert.match(
      brief,
      /Write the ledger to its path, in the shape of `schemas\/ledger\.schema\.json`, ordered by story, then part, each row holding what \*A row\* in the ledger's rules says, its fair mutations included\./,
    );
  });

  test("the review report, the first findings sub-issue and the closure PR keep each changed row's reason", () => {
    assert.match(
      section("## 6. Aggregate"),
      /which rows changed, each with its reason/,
    );
    assert.match(
      section("### Findings"),
      /## Story ledger\n\n<"First version of the ledger\." or each changed row, with its reason>/,
    );
    assert.match(
      section("#### Open the PR"),
      /- \*\*Commits the ledger\*\* as `docs\/specs\/<slug>\.ledger\.json`: <"its first version", each changed row with its reason, or "unchanged">/,
    );
  });

  test("eval-only rows are listed in the coverage report, and only one with neither an eval case nor a waiver is raised as a finding, whatever its spec", () => {
    assert.match(
      coverageBrief(),
      /the `eval-only` rows, listed by story with their eval cases and waivers: one with neither a case nor a waiver is a finding, whatever its spec, quoting the story, with what an eval case would have to show, and any other is listed, not raised\. A `done` row is never a finding\./,
    );
    assert.doesNotMatch(coverageBrief(), /Eval layer|#346/);
    assert.match(
      section("## 6. Aggregate"),
      /the coverage report's eval-only rows listed, and counted as findings only where the brief raised them/,
    );
  });

  test("done rows are listed by story, never raised, in the coverage report and in what the operator is shown", () => {
    assert.match(
      coverageBrief(),
      /\(b\) the `eval-only` rows, [^()]* A `done` row is never a finding\. List the `done` rows here too, by story\./,
    );
    assert.match(
      section("## 6. Aggregate"),
      /^Present the two reports .* List its `done` rows there too, by story, never as findings\./m,
    );
  });

  test("the skill writes a waiver on an eval-only row only from a waived sub-issue, with the operator's reason, and hands the ledger on", () => {
    const sift = section("## 5. Sift");

    assert.match(
      sift,
      /^Only a waived sub-issue gives an `eval-only` row a waiver\. When a waived finding is such a row with no case, set the row's `waiver`: its `reason` is the operator's, from the sub-issue, and its `issue` is the sub-issue's URL\. When the sub-issue gives no reason, ask the operator for it, and never supply one yourself\./m,
    );
    assert.match(
      sift,
      /^When this step changes the ledger, there is a ledger to hand on, even if step 4 left none\.$/m,
    );
    assert.match(
      coverageBrief(),
      /Never write or change a waiver, only drop one as the ledger's rules say\./,
    );
    assert.match(
      ledgersRules(),
      /Write one only from such a sub-issue\. Drop it when the row gains a case or changes class\./,
    );
  });

  test("the skill raises and removes a waiver whose link isn't a sub-issue closed as not planned that raised its row", () => {
    assert.match(
      section("## 5. Sift"),
      /^Check each `waiver` in the ledger first\. It holds only when its `issue` links a sub-issue in the waived set that raised that row's gap\. One that doesn't hold is a coverage finding:/m,
    );
    assert.match(
      section("## 5. Sift"),
      /Remove it from its row, whatever the finding matches below, so that no closure lands a gap the operator no longer accepts,/,
    );
    assert.match(
      section("## 6. Aggregate"),
      /Add each waiver step 5 found not to hold to the coverage findings\./,
    );
  });

  test("the skill runs the specs check on the ledger before handing it on", () => {
    const ledger = section("## 4. Ledger");

    assert.ok(ledger, "the skill has no Ledger step");
    assert.match(
      ledger,
      /^Run `npm run specs -- check`\. It must report no finding for `docs\/specs\/<slug>\.ledger\.json`\. Never hand on a ledger the check rejects\.$/m,
    );
  });

  test("the coverage reviewer runs specs check and specs pinned on the ledger and settles what they report, before the skill sorts the run as findings or clean", () => {
    assert.match(
      coverageBrief(),
      /Then run `npm run specs -- check` and `npm run specs -- pinned <the ledger's path>`, even when you changed no row, and settle what they report by \*Settling the check and the proof\* in the ledger's rules\./,
    );
    assert.match(
      section("## 5. Sift"),
      /^Set each finding, from both reports, and from the baseline, /m,
    );
    assert.match(section("### Findings"), /^When step 5 left any new finding/m);
  });

  test("the coverage reviewer returns the JSON its last specs pinned run printed, with its findings and rows", () => {
    assert.match(
      coverageBrief(),
      /End with the JSON your last `specs pinned` run printed, whole, in a fenced block\./,
    );
  });

  test("the coverage reviewer changes no file but the ledger, leaves it in place, and makes no clone or copy of the repo", () => {
    assert.match(
      coverageBrief(),
      /The ledger is the only file you change: leave it in place, uncommitted\. Make no clone or copy of the repo: `specs pinned` works in a throwaway clone of its own, which holds the checkout's uncommitted files\./,
    );
  });

  test("the coverage reviewer checks that every story of the spec has a row and no row names a story it lacks", () => {
    assert.match(
      coverageBrief(),
      /check yourself that every story in the spec has a row, or a row per part, and that no row names a story the spec lacks: `specs check` can't see the stories of a spec that hasn't landed\./,
    );
  });

  test("the coverage reviewer stops and reports what specs pinned printed when it exits 2", () => {
    assert.match(
      coverageBrief(),
      /When `specs pinned` exits 2, it proved nothing: stop, and report that and what it printed\./,
    );
  });

  test("the prompts give the coverage reviewer the ledger's path, and tell the conformance reviewer the ledger may change while it reads", () => {
    const review = section("## 3. Review");

    assert.match(
      review,
      /^- for the coverage reviewer only, the ledger's path, `docs\/specs\/<slug>\.ledger\.json`, and the ledger on `main` from step 2, verbatim, or that there is none;$/m,
    );
    assert.match(
      review,
      /^- for the conformance reviewer only, that the spec's ledger, `docs\/specs\/<slug>\.ledger\.json`, may appear or change in the working tree while it reads, and is not its concern;$/m,
    );
    assert.match(brief("Conformance brief"), / Change nothing\. /);
  });

  test("the main session checks no reviewer's finding again and judges no row", () => {
    assert.match(
      section("## 4. Ledger"),
      /^Take both reports as they stand\. Check no finding against the code, the docs or a PR, and judge no row: the reviewers' high-signal bar and the operator's waiver are the protection against a wrong finding\.$/m,
    );
  });

  test("the main session reads the returned proof, and runs specs pinned only after a waiver changes a row", () => {
    const ledger = section("## 4. Ledger");

    assert.match(
      ledger,
      /^Then read the `specs pinned` JSON in the coverage report\. Each finding in it must be among the coverage findings; one that a named test catches nothing counts as among them when that is the test to fix in a coverage finding\. Don't run `specs pinned` yourself: the reviewer's run is the proof, until a waiver drops a mutation in step 5\.$/m,
    );
    assert.doesNotMatch(ledger, /npm run specs -- pinned/);
    assert.match(
      section("## 5. Sift"),
      /then prove the ledger again, since the row changed after the reviewer's proof: run `npm run specs -- check`, which must report no finding for it, and `npm run specs -- pinned docs\/specs\/<slug>\.ledger\.json`, which must report only open and new findings, counted as in step 4\./,
    );
  });

  test("the main session sends a coverage report it can't use back to the same reviewer once, then restores the ledger and stops", () => {
    const ledger = section("## 4. Ledger");

    assert.match(
      ledger,
      /^The coverage report \*\*can't be used\*\* when any of these holds:\n\n- the check rejects the ledger, or there is none at its path;\n- the report holds no `specs pinned` JSON;\n- a finding in that JSON isn't among the coverage findings\.$/m,
    );
    assert.match(
      ledger,
      /^Send it back to the same reviewer, with the SendMessage tool, saying what is wrong, and take its second report through this step again\. Send it back only once: when the second report can't be used either, restore the ledger, tell the operator why, and stop\. Never repair the ledger yourself\.$/m,
    );
  });

  test("the main session restores the ledger and stops at once when the reviewer's specs pinned exited 2", () => {
    assert.match(
      section("## 4. Ledger"),
      /^When the coverage reviewer reports that `specs pinned` exited 2, nothing was proven: restore the ledger, tell the operator what it printed, and stop, without sending the report back\.$/m,
    );
  });

  test("a stop before the ledger is committed or handed on restores it first", () => {
    assert.match(
      section("## 4. Ledger"),
      /Whenever this run stops before then, or stops in step 7 without committing it or handing it on, restore the ledger first,/,
    );
  });

  test("the rules for settling proof findings are stated once, in the ledger's rules, and the coverage brief and review-ledger point to them", () => {
    const reviewLedger = readFileSync(
      join(repoRoot, ".claude/skills/review-ledger/SKILL.md"),
      "utf8",
    );
    const settling = markdownSection(
      ledgersRules(),
      "## Settling the check and the proof",
    );

    for (const kind of [
      "mutation-uncaught",
      "test-catches-nothing",
      "test-fails",
      "test-not-run",
    ]) {
      assert.ok(settling.includes(`\`${kind}\``), kind);
      assert.ok(!skill().includes(kind), `spec-review restates ${kind}`);
      assert.ok(!reviewLedger.includes(kind), `review-ledger restates ${kind}`);
    }
    for (const pointer of [coverageBrief(), reviewLedger])
      assert.match(pointer, /\*Settling the check and the proof\*/);
  });

  test("the skill and the specs rules say a mutation removes what deletion describes and no more, and one that doesn't is corrected", () => {
    assert.match(
      coverageBrief(),
      /Read each new or changed mutation against its row, and correct one that isn't fair by the ledger's rules, whether or not the tests catch it\./,
    );
    assert.match(
      ledgerRule(),
      /A \*\*fair\*\* mutation removes what `deletion` describes and no more\. Correct one that isn't, even when the tests catch it/,
    );
  });

  test("the skill and the specs rules make a fair mutation the named tests miss a coverage finding", () => {
    assert.match(
      coverageBrief(),
      /Report too \(c\) each fair mutation that no named test catches, quoting the story, with the mutation and the test to fix: these are findings as well, and the mutation stays in its row\./,
    );
    assert.match(
      ledgerRule(),
      /A fair mutation that the named tests miss is a coverage finding: fix the test, not the mutation\./,
    );
  });

  test("the skill drops a mutation from the ledger once its finding is waived, and only then", () => {
    assert.match(
      section("## 5. Sift"),
      /^Only a waiver drops a fair mutation from its row\./m,
    );
    assert.match(
      section("## 5. Sift"),
      /When a waived finding is a fair mutation the named tests miss, drop that mutation from its row, and each test that then catches nothing\./,
    );
  });

  test("a findings run puts the full ledger in the first sub-issue's body, as a fenced JSON block, with a criterion to commit it", () => {
    const findings = section("### Findings");

    assert.match(
      findings,
      /the first `ready-for-agent` sub-issue's body carries the full ledger, as a fenced JSON block/,
    );
    assert.match(findings, /^```json\n<the full ledger from step 4>\n```$/m);
    assert.match(
      findings,
      /- \[ \] `docs\/specs\/<slug>\.ledger\.json` is committed/,
    );
  });

  test("a findings run never puts the ledger in the baseline sub-issue", () => {
    const findings = section("### Findings");

    assert.match(
      findings,
      /^- The ledger goes in the first `ready-for-agent` sub-issue, never the baseline one, which has no PR to commit it\./m,
    );
    assert.doesNotMatch(findings, /\bfirst sub-issue\b/);
  });

  test("a findings run with only baseline findings new opens one more ready-for-agent sub-issue only to commit the ledger, and none with no ledger to hand on", () => {
    const findings = section("### Findings");

    assert.match(
      findings,
      /When only baseline findings are new and step 4 left a ledger to hand on, open one more sub-issue, labelled `ready-for-agent`, only to commit the ledger\./,
    );
    assert.match(findings, /It lists no findings/);
    assert.match(
      findings,
      /With no ledger to hand on, open no such sub-issue\./,
    );
  });

  test("a findings run whose ledger names eval cases adds a criterion to tag them with it, and closure leaves their tags", () => {
    assert.match(
      section("### Findings"),
      /^- \[ \] Each eval case the ledger names carries `spec:<slug>` and the `story:<n><part>` tag of each row naming it, beside any other spec's tags, and `npm test` passes$/m,
    );
    assert.match(
      section("### Clean"),
      /Leave the tags on the eval cases it named: a superseded row still accounts for them\./,
    );
  });

  test("a ledger too long for an issue body goes in the first sub-issue's comments, in parts", () => {
    const findings = section("### Findings");

    assert.match(
      findings,
      /When that body would pass 60,000, put the ledger in comments on that sub-issue instead/,
    );
    assert.match(
      findings,
      /Check that the posted parts, joined, equal the file before you restore it\./,
    );
  });

  test("a clean run commits the ledger in the closure PR", () => {
    assert.match(section("### Clean"), /lands the spec, commits its ledger/i);
    assert.match(
      section("#### Push"),
      /Commit the spec file, the spec's ledger and the accepted ADRs/,
    );
  });

  test("the closure lands the spec under docs/specs/ with its front matter", () => {
    const land = section("#### Land the spec");

    assert.match(
      land,
      /^```markdown\n---\ntype: spec\nstatus: built\ndate: <today, [^\n]*>\nissue: "<url>"\nrequirements:\n {2}- \.\.\/requirements\/<NNNN-slug>\.md\ntags: \[spec, [^\n]*\]\n---\n/m,
    );
    assert.match(
      land,
      /`requirements:` lists each requirement the issue names/,
    );
    assert.match(
      land,
      /`gh issue view N --json body [^`\n]* >> docs\/specs\/<slug>\.md`/,
    );
  });

  test("closure's file check allows the spec's ledger and the ledgers whose rows it marked superseded", () => {
    assert.match(
      section("#### Check"),
      /must list only the new spec file, the spec's ledger, the accepted ADRs and the ledgers whose rows you marked superseded\./,
    );
  });

  test("closure's scope is stated once, in the skill's closure step, and the specs rules only point to it and its CI check", () => {
    assert.match(
      section("### Clean"),
      /touches nothing else: no landed spec, no requirement, nothing in the research wiki, and in another spec's ledger only the rows its `Supersedes` section names, each by gaining `supersededBy` and dropping its tests, `mutation`, `evalCase` and `waiver`\. CI enforces this on a `close-spec-` branch with `npm run specs -- closure --base origin\/main`\./,
    );
    const loop = markdownSection(
      readFileSync(join(repoRoot, "docs/specs/AGENTS.md"), "utf8"),
      "## Spec review and closure",
    );
    assert.match(
      loop,
      /^- What a closure PR may change is stated once, in the skill's \[closure step\]\(\.\.\/\.\.\/\.claude\/skills\/spec-review\/SKILL\.md#clean\)\. CI enforces it on a `close-spec-` branch with `npm run specs -- closure --base origin\/main`\.$/m,
    );
    assert.doesNotMatch(loop, /docs\/architecture\/decisions/);
  });

  test("findings are grouped one sub-issue per spec subsection and axis, split when too big for one agent session", () => {
    const findings = section("### Findings");

    assert.match(findings, /one sub-issue per spec subsection and axis/i);
    assert.match(
      findings,
      /Conformance and coverage findings never share a sub-issue, even within one subsection/,
    );
    assert.match(
      findings,
      /When a group is too big for one agent session to finish, split it into sub-issues that each fit one/,
    );
    assert.match(findings, /each with its axis and the spec line/i);
    assert.match(
      findings,
      /^- \*\*<conformance \| coverage>\*\*: .* Spec: "<the spec line it traces to>"\./m,
    );
  });

  test("the sift still matches waived and open sub-issues finding by finding", () => {
    assert.match(section("## 5. Sift"), /finding by finding/i);
  });
});

describe("the spec-review skill's reviewers, sift and outcomes", () => {
  const rules = () =>
    readFileSync(join(repoRoot, "docs/specs/AGENTS.md"), "utf8");

  test("the skill names no rules file", () => {
    assert.doesNotMatch(skill(), /AGENTS\.md|CLAUDE\.md|the rules\b/);
  });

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
    assert.match(aggregate, /Never name one worst finding across the axes\./);
  });

  test("the findings outcome opens each sub-issue labelled ready-for-agent under the spec, then stops", () => {
    const findings = section("### Findings");

    assert.match(findings, /gh issue create --label ready-for-agent /);
    assert.match(
      findings,
      /gh api --method POST repos\/\{owner\}\/\{repo\}\/issues\/N\/sub_issues/,
    );
    assert.match(findings, /and any closure PR you closed, and stop\./);
  });

  test("the skill skips findings whose sub-issue was closed as not planned", () => {
    assert.match(
      section("## 2. Gather the spec"),
      /- \*\*Waived\*\*: closed with `state_reason` `not_planned`\./,
    );
    assert.match(
      section("## 5. Sift"),
      /- \*\*Waived\*\*: a waived sub-issue already raised the same gap .*\. Skip it,/,
    );

    assert.match(
      markdownSection(rules(), "## Spec review and closure"),
      /^- The operator waives a finding by closing its sub-issue as "not planned" with a reason, and later reviews skip it\.$/m,
    );
  });

  test("the skill never raises a survivor that mutate lists as a finding", () => {
    assert.match(
      section("## 3. Review"),
      /^- that a survivor `npm run mutate` lists is never a finding, on either axis: /m,
    );
  });

  test("the skill ends each run in exactly one outcome, findings or a closure PR", () => {
    const outcome = section("## 7. Outcome");
    assert.match(outcome, /^Take exactly one\./m);
    assert.match(outcome, /^### Findings$/m);
    assert.match(outcome, /^### Clean$/m);
    assert.match(
      section("### Clean"),
      /When step 5 left no new finding, open the closure PR/,
    );
  });

  test("the skill raises a baseline finding for every case evals stale lists, whichever spec made it stale", () => {
    assert.match(
      section("## 2. Gather the spec"),
      /^- \*\*Its baseline\*\*: `npm run evals -- stale`, .* Each entry in the `stale` array it prints, a `case` with its current `hash`, is a baseline finding, whichever spec made the case stale, and a case with no result yet is one too\./m,
    );
    assert.match(
      section("## 5. Sift"),
      /^Set each finding, from both reports, and from the baseline, /m,
    );
  });

  test("the skill stops, saying why, when evals stale exits 2, and never takes that as no stale cases", () => {
    assert.match(
      section("## 2. Gather the spec"),
      /When it exits 2, tell the operator why, from what it printed, and stop: never take that as no stale cases\./,
    );
  });

  test("the skill's operator summary and baseline report give the stale cases, each with its current hash", () => {
    assert.match(
      section("## 2. Gather the spec"),
      /^A sub-issue may carry several findings.* and how many eval cases are stale\.$/m,
    );
    assert.match(
      section("## 6. Aggregate"),
      /Under a `## Baseline` heading, list each stale eval case with its current hash\./,
    );
    assert.doesNotMatch(skill(), /eval cases? (?:with|ha(?:s|ve)) no result/);
  });

  test("the skill puts the baseline findings in one ready-for-human sub-issue, each naming its case and hash, met once evals stale lists none of them", () => {
    const findings = section("### Findings");
    assert.match(
      findings,
      /^- Baseline findings go in one sub-issue of their own, labelled `ready-for-human`.*with `baseline` as its axis, the eval ledger in place of the spec subsection, and no `Spec:` line\./m,
    );
    assert.match(
      findings,
      /List each case as a finding that names the case and its current hash, in full\b/,
    );
    assert.match(
      findings,
      /give the sub-issue one criterion: `npm run evals -- stale` lists none of those cases on `main`, after a recording run the operator starts with `npm run evals -- run --stale`\./,
    );
  });

  test("the skill says recording its baseline findings is the operator's run to start, not that only the operator starts a recording run", () => {
    assert.match(
      section("### Findings"),
      /labelled `ready-for-human` in place of `ready-for-agent`, since recording them is the operator's run to start\./,
    );
    assert.doesNotMatch(
      readFileSync(
        join(repoRoot, ".claude/skills/spec-review/SKILL.md"),
        "utf8",
      ),
      /only the operator starts/i,
    );
  });

  test("the skill skips a waived baseline finding only while its case still has the hash the finding names", () => {
    assert.match(
      section("## 5. Sift"),
      /A waived baseline finding is skipped only while its case still has the hash the finding names: once the case changes again, it is a new finding\./,
    );
  });

  test("the skill matches an open baseline finding by its case, whatever the hash", () => {
    assert.match(
      section("## 5. Sift"),
      /An open one is matched by its case alone, whatever its hash, since the recording run it asks for covers the change too\./,
    );
  });

  test("the skill says the review runs again once its findings are fixed or waived", () => {
    assert.match(
      section("### Findings"),
      /The operator runs the review again once they are fixed or waived\./,
    );
  });
});

describe("the spec-review skill's closure ADRs, issue closing and rejection", () => {
  const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

  test("the closure accepts each proposed ADR naming the spec and points its spec at the landed spec", () => {
    const pick = section("#### Pick the ADRs");
    assert.match(
      pick,
      /List the ADRs in `docs\/architecture\/decisions\/` whose front-matter `spec` is exactly `<url>`, quoted or not/,
    );
    assert.match(
      pick,
      /- \*\*Accept\*\* each one at `status: proposed` that isn't rejected\./,
    );

    const accept = section("#### Accept the ADRs");
    assert.match(
      accept,
      /In each ADR to accept, change exactly two front-matter lines, in the same edit:/,
    );
    assert.match(accept, /^- `status: proposed` becomes `status: accepted`;$/m);
    assert.match(
      accept,
      /^- the `spec` line, quoted or not, becomes `spec: \.\.\/\.\.\/specs\/<slug>\.md`\.$/m,
    );
  });

  test("the closure PR body carries Closes #N for the spec issue", () => {
    const openPr = section("#### Open the PR");
    assert.match(openPr, /^```markdown\nCloses #N\n/m);
    assert.match(openPr, /gh pr create [^\n]*--body "<body>"/);
  });

  test("the skill and the rules leave an ADR rejected in a closure PR review comment out of the next closure run", () => {
    assert.match(
      section("#### Read rejections"),
      /the operator rejected it in a comment on any closure PR from the list: a PR comment, a review, or an inline review comment\./,
    );
    assert.match(
      section("#### Pick the ADRs"),
      /- \*\*Leave out\*\* every other one, each with its reason: rejected, with the comment/,
    );
    assert.match(
      section("#### Open the PR"),
      /To reject an ADR, leave a review comment saying so, then run spec review again\./,
    );

    assert.match(
      markdownSection(
        read("docs/specs/AGENTS.md"),
        "## Spec review and closure",
      ),
      /To reject an ADR, the operator leaves a review comment on the closure PR, and the next run redoes closure without accepting it/,
    );
    assert.match(
      markdownSection(
        read("docs/architecture/AGENTS.md"),
        "### ADRs and specs",
      ),
      /an ADR rejected in review of the closure PR is left out of the next closure run\./,
    );
  });
});

describe("the spec-review skill's closed spec", () => {
  test("a closed spec calls review-ledger with its landed spec and base, in place of the rest of the skill", () => {
    assert.match(
      section("## 2. Gather the spec"),
      /When the issue is closed, the spec has had its closure: fetch nothing more, and go to \*A closed spec\* below, which takes the place of the rest of this skill\./,
    );
    assert.match(
      section("### A closed spec"),
      /Call the `review-ledger` skill with the Skill tool, giving it the landed spec's path and that base, and follow it to its end\./,
    );
  });
});

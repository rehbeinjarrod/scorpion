import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section as markdownSection } from "./helpers/markdown.ts";
import { skillFiles } from "./helpers/skill-files.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const skill = () =>
  readFileSync(join(repoRoot, ".claude/skills/pr/SKILL.md"), "utf8");
const section = (heading: string) => markdownSection(skill(), heading);
const ticketRule = (label: string) =>
  bullet(skill(), "## 1. Find the ticket", label);
const workRule = (label: string) =>
  bullet(skill(), "## 2. Check the work", label);

describe("starting the pr skill", () => {
  test("only the operator can start it", () => {
    const frontMatter = skill().split("---\n")[1] ?? "";

    assert.match(frontMatter, /^name: pr$/m);
    assert.match(frontMatter, /^disable-model-invocation: true$/m);
  });

  test("starting it approves the commit, push, PR and Auto-fix", () => {
    assert.match(
      skill(),
      /Starting this skill is the operator's approval to commit, push, open the PR and turn Auto-fix on, for this ticket: do each without asking again\./,
    );
  });

  test("every check that can stop it on the ticket or the work comes before the first change", () => {
    const text = skill();
    const ticket = text.indexOf("\n## 1. Find the ticket\n");
    const work = text.indexOf("\n## 2. Check the work\n");
    const firstChange = text.indexOf("\n## 3. Get onto the ticket branch\n");

    assert.ok(ticket !== -1 && ticket < work && work < firstChange);
    assert.match(
      text.slice(0, ticket),
      /Steps 1 and 2 only check: a stop in either leaves every file, commit and branch as it was/,
    );
    assert.match(
      text.slice(0, ticket),
      /To \*\*stop\*\* is to tell the operator why and end there\./,
    );
    for (const command of [
      /git add/,
      /git commit/,
      /git switch/,
      /git push/,
      /git branch -f/,
      /gh pr (create|edit)/,
    ]) {
      assert.doesNotMatch(text.slice(0, firstChange), command);
    }
  });
});

describe("the pr skill's ticket checks", () => {
  test("it takes the ticket from the thread, including a number passed to it", () => {
    const ticket = section("## 1. Find the ticket");

    assert.match(
      ticket,
      /The ticket is the issue this thread built, normally the number the implement was started with\./,
    );
    assert.match(
      ticket,
      /A number passed to this skill names the ticket outright/,
    );
  });

  test("it stops when the thread names no ticket", () => {
    assert.match(ticketRule("No ticket"), /names none, so stop\./);
  });

  test("it stops and asks which when several tickets could fit", () => {
    assert.match(
      ticketRule("Several that could fit"),
      /: stop and ask the operator which one/,
    );
  });

  test("it stops when the ticket is closed", () => {
    assert.match(
      section("## 1. Find the ticket"),
      /gh api repos\/\{owner\}\/\{repo\}\/issues\/N --jq '\{[^']*\bstate\b[,}]/,
    );
    assert.match(ticketRule("Closed"), /`state` is `closed`, so stop\./);
  });

  test("it stops when GitHub's issue dependencies report an open blocker", () => {
    assert.match(
      section("## 1. Find the ticket"),
      /gh api repos\/\{owner\}\/\{repo\}\/issues\/N .*issue_dependencies_summary\.blocked_by/,
    );
    assert.match(
      ticketRule("Blocked"),
      /`blocked_by` is above 0, .*, so stop and name them/,
    );
  });

  test("it stops on a PR's or a spec's number, since neither is a ticket", () => {
    assert.match(
      ticketRule("Not a ticket"),
      /`is_pr` is true, or the issue is a spec, .*, so stop\./,
    );
  });

  test("it reads the ticket with its comments", () => {
    assert.match(
      section("## 1. Find the ticket"),
      /gh issue view N --json title,body,comments/,
    );
  });
});

describe("the pr skill's work checks", () => {
  test("it stops when there are no uncommitted edits and no commits ahead of origin/main", () => {
    const work = section("## 2. Check the work");

    assert.match(work, /git fetch origin/);
    assert.match(work, /git status --porcelain/);
    assert.match(work, /git log origin\/main\.\.HEAD/);
    assert.match(
      workRule("No work"),
      /no uncommitted edits and no commits ahead of `origin\/main`, so stop\./,
    );
  });

  test("it stops and lists edits that clearly don't belong to the ticket", () => {
    assert.match(
      workRule("Unrelated edits"),
      /some edits, uncommitted or in those commits, clearly don't belong to the ticket, so stop and list them/,
    );
  });

  test("it stops when the branch's open PR closes another ticket", () => {
    assert.match(
      workRule("Another ticket's PR"),
      /closes a different issue, so stop/,
    );
  });
});

describe("the pr skill's ticket branch", () => {
  const branch = () => section("## 3. Get onto the ticket branch");

  test("work on main, both unpushed commits and uncommitted edits, moves to a new branch", () => {
    assert.match(branch(), /On `main`.*`git switch -c <branch>`/);
    assert.match(
      branch(),
      /carries both the unpushed commits and the uncommitted edits/,
    );
  });

  test("a new branch gets a short, descriptive kebab-case name with no ticket number", () => {
    assert.match(
      branch(),
      /short, descriptive kebab-case name with no ticket number/,
    );
  });

  test("uncommitted edits are committed on the ticket branch", () => {
    assert.match(
      branch(),
      /Commit every uncommitted edit, untracked files included, on the ticket branch/,
    );
  });

  test("local main goes back to origin/main only once its commits are on the ticket branch", () => {
    const text = branch();

    assert.match(
      text,
      /Whichever branch the work started on, put local `main` back to `origin\/main`/,
    );
    assert.match(
      text,
      /git merge-base --is-ancestor main HEAD && git branch -f main origin\/main/,
    );
    assert.ok(
      text.indexOf("git switch -c") < text.indexOf("git branch -f main"),
      "main moves before its commits are on the ticket branch",
    );
  });
});

describe("raising the PR with the pr skill", () => {
  const push = () => section("## 4. Push");
  const pr = () => section("## 5. Open the PR");
  const autoFix = () => section("## 6. Turn Auto-fix on");

  test("it pushes through the pre-push hook, never with --no-verify", () => {
    assert.match(push(), /git push -u origin HEAD/);
    assert.match(push(), /never with `--no-verify`/i);
    assert.doesNotMatch(skill(), /git push[^`\n]*--no-verify/);
  });

  test("the PR body carries Closes #N", () => {
    assert.match(pr(), /gh pr create --base main/);
    assert.match(pr(), /^Closes #N/m);
  });

  test("the PR body lists the remaining survivors and their reasons, or says mutate was needed but not run", () => {
    const open = section("## 5. Open the PR");

    assert.match(open, /^## Survivors$/m);
    assert.match(
      open,
      /`## Survivors` is for work that changed `src\/` outside `src\/schemas\/`; leave it out otherwise\./,
    );
    assert.match(
      open,
      /list each survivor that remains, with its file, line, original and replacement, and the reason the thread gives for it/,
    );
    assert.match(
      open,
      /\*\*It never ran\*\*, or code in scope changed after it for another reason: say that `mutate` was needed but not run\./,
    );
  });

  test("the survivors come from the implement's one mutate run, which answering them doesn't make stale", () => {
    const open = section("## 5. Open the PR");

    assert.match(
      open,
      /Fill it from what the thread says about the implement's one `mutate` run/,
    );
    assert.match(open, /say which were killed or simplified away/);
    assert.match(
      open,
      /Code changed only to answer survivors doesn't make the run stale\./,
    );
  });

  test("the PR body lists each stale eval case the diff changed with its causes, from evals stale --base, on a new PR or a reused one", () => {
    const open = pr();

    assert.match(open, /^## Stale evals$/m);
    assert.match(
      open,
      /When it needs any section below, `## Ledgers`, `## Survivors` or `## Stale evals`, add or update it, and remove one it no longer needs\./,
    );
    assert.match(
      open,
      /Fill `## Stale evals` from `npm run evals -- stale --base origin\/main`, run on the ticket branch after step 4's push: list the `case` path of each entry in its `changed` array, with every one of its `causes`/,
    );
    assert.match(
      open,
      /Name none of the cases in its `other` array anywhere in the body: the command can't tie them to this diff\./,
    );
  });

  test("the PR body says its stale eval cases wait for the operator's next batch from main, never to run them from the PR", () => {
    const open = pr();

    assert.match(
      open,
      /say that they wait for the operator's next batch from `main`/,
    );
    assert.doesNotMatch(open, /from the PR/);
  });

  test("the PR body leaves the stale evals section out when the diff changed no stale case, and says why when they couldn't be listed", () => {
    const open = pr();

    assert.match(
      open,
      /When `changed` is empty and the thread gives no such case, leave the section out, whatever `other` holds\./,
    );
    assert.match(
      open,
      /When the command exits 2, say in the section that the stale cases couldn't be listed, and why\./,
    );
  });

  test("the PR body gives, from the thread, each eval case that failed twice with both results, and why a new or edited one hasn't run, even when no case is stale", () => {
    const open = pr();

    assert.match(
      open,
      /^Then add to the section what the thread says of the build's own eval run, even when `changed` is empty:$/m,
    );
    assert.match(
      open,
      /^- \*\*A case that failed twice and wasn't fixed\*\*: its path, with both results\.$/m,
    );
    assert.match(
      open,
      /^- \*\*A new or edited case that hasn't run\*\*: its path, and why, on its own line above when it is listed there\. Don't make a reason up: when the thread gives none, say so\.$/m,
    );
    assert.match(
      open,
      /^## Stale evals\n\n<.*Then, from the thread, each case that failed twice and wasn't fixed, with both results, and why any new or edited case hasn't run\.>$/m,
    );
  });

  test("the PR body says cases wait for the next batch only when it lists a stale one", () => {
    assert.match(
      pr(),
      /When `changed` is empty, say nothing of the next batch\./,
    );
  });

  test("the PR body has a Ledgers section only when specs pinned --base touched a row", () => {
    const open = pr();

    assert.match(open, /^## Ledgers$/m);
    assert.match(
      open,
      /`## Ledgers` is for work after which `npm run specs -- pinned --base origin\/main` listed a row under `settled` or `judge`; leave it out otherwise\./,
    );
    assert.match(
      open,
      /When the thread has no run of the command, or only one that exited 2, leave the section out and say so in step 7's report\./,
    );
    assert.match(
      section("## 7. Report"),
      /whether `specs pinned --base` never ran or exited 2/,
    );
  });

  test("the PR body says how many touched rows were settled and judged, from the command's JSON", () => {
    assert.match(
      pr(),
      /Fill it from the JSON of the implement's run, the one before the `review-ledger` agent started, and that agent's report: say how many rows the proof settled, the length of `settled`, and how many the agent judged, the length of `judge`\./,
    );
  });

  test("the PR body gives each row change with its reason, from the review-ledger agent's report, and names no ledger where nothing changed", () => {
    const open = pr();

    assert.match(
      open,
      /^- \*\*Every row was settled or judged, and none changed\*\*: the whole section is "The proof settled <count> touched rows and <count> were judged\. No row changed\." Name no ledger, story or row in it, even in brackets after a count\.$/m,
    );
    assert.match(
      open,
      /^- \*\*Every row was settled or judged, and some changed\*\*: give each row change with its reason, class changes included, under its ledger, and name no other ledger\.$/m,
    );
    assert.match(
      open,
      /^- \*\*Rows were left to judge and the thread has no report from that agent\*\*: say how many were left and that none was judged\. Don't make a report up, or say that no row changed\.$/m,
    );
    assert.match(
      open,
      /^## Ledgers\n\n<How many touched rows the proof settled and how many were judged, or were left with none judged\. Once every row is settled or judged, then either that no row changed, and nothing more, or each row change with its reason, under its ledger\.>$/m,
    );
  });

  test("it lists stale eval cases but never runs them", () => {
    assert.match(pr(), /List them only: running them is the operator's\./);
    assert.match(
      skill(),
      /Never run an eval case here either: the PR reports what the build said of them\./,
    );
    assert.doesNotMatch(skill(), /evals -- run|evals run/);
  });

  test("it never runs mutate itself", () => {
    assert.match(skill(), /Never run `mutate` here/);
    assert.doesNotMatch(skill(), /npm run mutate/);
  });

  test("an open PR for the branch is reused, and carries Closes #N too", () => {
    assert.match(
      section("## 2. Check the work"),
      /gh pr list --head <branch> --state open/,
    );
    assert.match(
      pr(),
      /found an open PR for the branch, reuse it: when its body lacks `Closes #N`, add that line/,
    );
    assert.match(pr(), /^Otherwise open one/m);
  });

  test("it binds the session to the PR when it isn't, then turns Auto-fix on", () => {
    const steps = ["get_status", "bind_pr", "set_monitor"].map((tool) =>
      autoFix().indexOf(`mcp__ccd_pr__${tool}`),
    );

    assert.ok(steps.every((at) => at !== -1));
    assert.deepEqual(
      steps,
      steps.toSorted((a, b) => a - b),
    );
    assert.match(autoFix(), /When it isn't, bind it: `mcp__ccd_pr__bind_pr`/);
    assert.match(
      autoFix(),
      /Turn Auto-fix on: `mcp__ccd_pr__set_monitor` .*`auto_fix: true`/,
    );
  });

  test("where Auto-fix isn't available the PR stays open and the report says plainly that it's off", () => {
    assert.match(
      autoFix(),
      /isn't available, because the session has no such tools, as in a plain terminal, or because a call is refused, leave the PR open and say plainly that Auto-fix is off/,
    );
    assert.match(section("## 7. Report"), /whether Auto-fix is on or off/);
  });

  test("it never polls CI, merges or turns on auto-merge", () => {
    assert.match(
      section("## 7. Report"),
      /Never poll CI, merge the PR or turn on auto-merge/,
    );
    assert.doesNotMatch(
      skill(),
      /gh pr (checks|merge)|gh run watch|set_auto_merge/,
    );
  });
});

test("no file in the skill's folder names a rules file", () => {
  const files = skillFiles("pr");

  assert.ok(files.length > 0);
  for (const { path, text } of files)
    assert.doesNotMatch(text, /AGENTS\.md|CLAUDE\.md/, path);
});

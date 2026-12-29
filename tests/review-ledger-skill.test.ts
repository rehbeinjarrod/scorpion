import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { section as markdownSection } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const skill = () =>
  readFileSync(join(repoRoot, ".claude/skills/review-ledger/SKILL.md"), "utf8");
const ledgersRules = () =>
  readFileSync(
    join(repoRoot, ".claude/skills/review-ledger/references/ledger.md"),
    "utf8",
  );
const settling = () =>
  markdownSection(ledgersRules(), "## Settling the check and the proof");
const intro = () => skill().split("\n## 1. Read\n")[0] ?? "";
const section = (heading: string) => markdownSection(skill(), heading);

describe("the review-ledger skill", () => {
  test("it takes a landed spec and a base ref", () => {
    assert.match(
      intro(),
      /^- \*\*The landed spec\*\*: its path, `docs\/specs\/<slug>\.md`\. Its ledger sits beside it, as `docs\/specs\/<slug>\.ledger\.json`\.$/m,
    );
    assert.match(
      intro(),
      /^- \*\*The base\*\*: a git ref, such as `origin\/main`\.$/m,
    );
  });

  test("it takes a list of rows from several ledgers in place of the landed spec", () => {
    assert.match(
      intro(),
      /^- \*\*The rows to judge\*\*, in place of the landed spec: rows touched since the base, each by its ledger's path, its story and, when split, its part, as `npm run specs -- pinned --base` lists them under `judge`\. They may come from several ledgers\.$/m,
    );
  });

  test("given a landed spec every row is in scope, and given rows only those are judged or changed", () => {
    assert.match(
      intro(),
      /^The rows \*\*in scope\*\* are, given a landed spec, every row of its ledger, and given rows, those alone\. Judge and change only rows in scope\.$/m,
    );
    assert.match(
      section("## 2. Judge each row"),
      /^Done when every row in scope that isn't superseded .*is unchanged or has its row change\.$/m,
    );
  });

  test("given rows, it reads the landed spec beside each ledger they name", () => {
    assert.match(
      section("## 1. Read"),
      /^Given rows, read these for each ledger they name, whose landed spec sits beside it\.$/m,
    );
  });

  test("given rows, it has classify-stories class only their stories", () => {
    assert.match(
      section("## 2. Judge each row"),
      /call the `classify-stories` skill with the Skill tool, giving it the landed spec and the diff.*\. Given rows, call it once per landed spec, naming the stories of its rows in scope as the stories to class/,
    );
  });

  test("it always calls classify-stories for rows that aren't superseded, even when the diff only touches tests", () => {
    assert.match(
      section("## 2. Judge each row"),
      /Always make this call when any row in scope isn't superseded, even when the diff only touches tests or seems to leave every class alone: /,
    );
  });

  test("judging isn't done until each row that isn't superseded has its class and clause from a classify-stories entry", () => {
    assert.match(
      section("## 2. Judge each row"),
      /^Done when every row in scope that isn't superseded has its class and clause from a `classify-stories` entry, and is unchanged or has its row change\.$/m,
    );
  });

  test("it reads the spec, its ledger at the base and the diff", () => {
    const read = section("## 1. Read");

    assert.match(read, /^- \*\*The spec\*\*: the landed spec in full/m);
    assert.match(
      read,
      /^- \*\*The ledger at the base\*\*: `git show <base>:docs\/specs\/<slug>\.ledger\.json`/m,
    );
    assert.match(
      read,
      /^- \*\*The diff\*\*: from the merge base to `HEAD`.*`git diff \$\(git merge-base <base> HEAD\) HEAD`/m,
    );
  });

  test("it returns row changes, each with its reason and any class change", () => {
    assert.match(
      section("## 2. Judge each row"),
      /Each change is a \*\*row change\*\*: .* and its \*\*reason\*\*, quoting the part of the diff that caused it\. A class change also gives the class before and after, and the clause that now decides\./,
    );
    assert.match(
      section("## 5. Hand back"),
      /^- each row change, with its reason, and for a class change the class before and after and its clause; or that no row changed;$/m,
    );
  });

  test("it changes a judged row's class when a lower layer of the pyramid can now hold its story", () => {
    assert.match(
      section("## 2. Judge each row"),
      /A judged row changes class when a lower layer of the pyramid can now hold its story, .*: the first clause that matches now decides/,
    );
  });

  test("it runs specs check, then specs pinned on a landed spec's ledger or with --base given rows", () => {
    assert.match(
      section("## 3. Apply and check"),
      /^- \*\*Otherwise\*\*: run the check, then the proof for what you were given\. .*\n\n {2}```bash\n {2}npm run specs -- check\n {2}npm run specs -- pinned docs\/specs\/<slug>\.ledger\.json # given a landed spec\n {2}npm run specs -- pinned --base <base> # given rows\n {2}```$/m,
    );
  });

  test("beside rows, it optionally takes the JSON of a specs pinned --base run on the commit it reviews", () => {
    assert.match(
      intro(),
      /^- \*\*The proof result\*\*, optional and only beside rows: the JSON that `npm run specs -- pinned --base <base>` printed on the commit you are reviewing, with nothing changed since\. It is an object of `findings`, `settled` and `judge`, whatever the prompt calls it, and may be how you were given the rows, which are then those under `judge`\. Treat it as not given only when you can tell that it was printed on another commit, against another base or before a later change\.$/m,
    );
  });

  test("given rows, it looks for the proof result in everything it was sent before judging, the latest first, not only in its arguments", () => {
    const read = section("## 1. Read");

    assert.match(
      read,
      /^Given rows, also settle now whether you were given a proof result: look for its JSON in everything you were sent, the latest message first, not only in this skill's arguments\. What step 3 runs depends on it\.$/m,
    );
    assert.match(
      read,
      /^Done when you have read all four and, given rows, settled whether you were given a proof result\.$/m,
    );
  });

  test("it always runs specs check, and skips the proof only given rows and a proof result, with no row change written", () => {
    const apply = section("## 3. Apply and check");

    assert.match(
      apply,
      /^- \*\*Given rows and a proof result, with no row change written\*\*: run `npm run specs -- check` alone, and no proof\. The proof result stands for what `specs pinned` reports\.$/m,
    );
    assert.match(
      apply,
      /^- \*\*Otherwise\*\*: run the check, then the proof for what you were given\. Once you write a row change, even one that settles a finding below, this is your case\.$/m,
    );
    assert.match(
      section("## 5. Hand back"),
      /^- what `specs check` and `specs pinned` reported last, saying so when that is the proof result you were given and you ran no proof;$/m,
    );
  });

  test("given rows, it settles only their findings, and reports any other", () => {
    assert.match(
      section("## 3. Apply and check"),
      /^Given a landed spec, settle each finding they report for its ledger\. Given rows, settle each finding for a row in scope, and leave any other for step 5's report\. \*Settling the check and the proof\* in \[the ledger's rules\]\(references\/ledger\.md\) says how\. Keep each row it leaves \*\*unpinned\*\* for step 4\.$/m,
    );
    assert.match(
      section("## 5. Hand back"),
      /^- given rows, each finding left because it isn't for a row in scope;$/m,
    );
  });

  test("given rows, it opens issues only for the unpinned ones among them", () => {
    assert.match(
      section("## 4. Open the unpinned rows"),
      /^Open one only for a row in scope\./m,
    );
  });

  test("it finds a test or enforcer row left with no tests by reading the ledger, since specs pinned skips it", () => {
    assert.match(
      settling(),
      /A `test` or `enforcer` row left with no tests has `mutation` null, and is unpinned too: `specs pinned` skips it, so find it by reading the ledger\./,
    );
  });

  test("the ledger's rules settle a check finding, an uncaught mutation, a test that catches nothing and one that fails or doesn't run", () => {
    const rules = settling();

    assert.match(
      rules,
      /^- \*\*A check finding\*\*, .*: fix that row's facts from the code, never its class\.$/m,
    );
    assert.match(
      rules,
      /^- \*\*A mutation no named test catches\*\* \(`mutation-uncaught`\): when it isn't fair, correct it\. When it is fair, the row is \*\*unpinned\*\*: keep the mutation and the tests it should fail\.$/m,
    );
    assert.match(
      rules,
      /^- \*\*A named test that catches nothing\*\* \(`test-catches-nothing`\): add the fair mutation it catches, or drop the test from the row\. Leave it when it is the test to fix in an unpinned row\.$/m,
    );
    assert.match(
      rules,
      /^- \*\*A named test that fails or doesn't run\*\* \(`test-fails`, `test-not-run`\): name one that pins the story, or drop it\.$/m,
    );
    assert.match(
      rules,
      /^Run both commands again after each change, until all they report is unpinned rows and findings for rows you may not change\.$/m,
    );
  });

  test("it puts each ledger back and stops when specs pinned exits 2", () => {
    assert.match(
      section("## 3. Apply and check"),
      /^When `specs pinned` exits 2 it proved nothing: put each ledger back as step 1 read it, say what it printed, and stop\.$/m,
    );
  });

  test("it opens each unpinned row as a ready-for-agent issue that links the spec", () => {
    const open = section("## 4. Open the unpinned rows");

    assert.match(open, /^Open each unpinned row as its own issue/m);
    assert.match(open, /^gh issue create --label ready-for-agent /m);
    assert.match(
      open,
      /Story <n><part> of \[<spec title>\]\(<the spec issue's URL from the ledger's `issue`>\)/,
    );
  });

  test("it skips a row with supersededBy", () => {
    assert.match(
      section("## 2. Judge each row"),
      /^Skip a row with `supersededBy`: a later spec owns its story, so it is never re-pinned\.$/m,
    );
  });
});

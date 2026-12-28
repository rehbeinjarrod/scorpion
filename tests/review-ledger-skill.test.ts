import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { section as markdownSection } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const skill = () =>
  readFileSync(join(repoRoot, ".claude/skills/review-ledger/SKILL.md"), "utf8");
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
      /```bash\nnpm run specs -- check\nnpm run specs -- pinned docs\/specs\/<slug>\.ledger\.json # given a landed spec\nnpm run specs -- pinned --base <base> # given rows\n```/,
    );
  });

  test("beside rows, it optionally takes the JSON of a specs pinned --base run on the commit it reviews", () => {
    assert.match(
      intro(),
      /^- \*\*The proof result\*\*, optional and only beside rows: the JSON that `npm run specs -- pinned --base <base>` printed on the commit you are reviewing, with nothing changed since\. Treat any other as not given\.$/m,
    );
  });

  test("it always runs specs check, and skips the proof only given rows and a proof result, with no row change written", () => {
    const apply = section("## 3. Apply and check");

    assert.match(
      apply,
      /^Run the check, then, unless you skip it, the proof for what you were given:$/m,
    );
    assert.match(
      apply,
      /^Skip the proof, and run the check alone, only when all three hold: you were given rows, you were given a proof result, and you have written no row change\. The proof result then stands for what `specs pinned` reports\. Once you write a row change, even one that settles a finding below, run both\.$/m,
    );
    assert.match(
      section("## 5. Hand back"),
      /^- what `specs check` and `specs pinned` reported last, saying so when that is the proof result you were given and you ran no proof;$/m,
    );
  });

  test("given rows, it settles only their findings, and reports any other", () => {
    assert.match(
      section("## 3. Apply and check"),
      /^Given a landed spec, settle each finding they report for its ledger\. Given rows, settle each finding for a row in scope, and leave any other for step 5's report:$/m,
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
      section("## 3. Apply and check"),
      /A `test` or `enforcer` row left with no tests has `mutation` null, and is unpinned too: `specs pinned` skips it, so find it by reading the ledger\./,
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

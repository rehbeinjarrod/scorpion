import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { section as markdownSection } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const skill = () =>
  readFileSync(join(repoRoot, ".claude/skills/review-ledger/SKILL.md"), "utf8");
const section = (heading: string) => markdownSection(skill(), heading);

describe("the review-ledger skill", () => {
  test("it takes a landed spec and a base ref", () => {
    const [intro = ""] = skill().split("\n## 1. Read\n");

    assert.match(
      intro,
      /^- \*\*The landed spec\*\*: its path, `docs\/specs\/<slug>\.md`\. Its ledger sits beside it, as `docs\/specs\/<slug>\.ledger\.json`\.$/m,
    );
    assert.match(
      intro,
      /^- \*\*The base\*\*: a git ref, such as `origin\/main`\.$/m,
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

  test("it changes a row's class when the diff lets a lower layer of the pyramid hold it", () => {
    assert.match(
      section("## 2. Judge each row"),
      /When the diff lets a lower layer of the pyramid hold it, .* the first clause that matches now decides, and the row changes class with it/,
    );
  });

  test("it runs specs check and specs pinned on the ledger it changed", () => {
    assert.match(
      section("## 3. Apply and check"),
      /```bash\nnpm run specs -- check\nnpm run specs -- pinned docs\/specs\/<slug>\.ledger\.json\n```/,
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

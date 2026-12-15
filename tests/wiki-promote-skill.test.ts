import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

describe("the wiki-promote skill's destinations and the rules' Promote section", () => {
  const skill = () => read(".claude/skills/wiki-promote/SKILL.md");
  const rules = () => read("docs/research/AGENTS.md");
  const promote = () => section(rules(), "### Promote");
  const choose = "## 3. Choose where it goes";
  const draft = "## 4. Draft the committed doc";
  const headings = () =>
    [...skill().matchAll(/^## \d\. (.+)$/gm)].map(([, title]) => title);

  test("choosing where a finding goes comes before drafting the committed doc", () => {
    const steps = headings();
    const positions = [
      "Pin down the finding",
      "Choose where it goes",
      "Draft the committed doc",
      "Record it on the page",
    ].map((s) => steps.indexOf(s));

    assert.ok(
      positions.every((i) => i !== -1),
      `the promote skill is missing a step: ${steps.join(", ")}`,
    );
    assert.deepEqual(
      [...positions].sort((a, b) => a - b),
      positions,
      `the promote skill's steps are out of order: ${steps.join(", ")}`,
    );
  });

  test("the operator chooses between a requirement and a new ADR", () => {
    const text = section(skill(), choose);

    assert.match(text, /Ask the operator: a requirement, or a new ADR\?/);
    assert.match(
      bullet(skill(), choose, "Requirement"),
      /the finding says what the product must do or must not do\. It can go in a new requirement or extend one already in `docs\/requirements\/`; list the existing ones and ask\./,
    );
    assert.match(
      bullet(skill(), choose, "ADR"),
      /the finding settles a decision about how the product or repo is built\./,
    );
    assert.match(
      text,
      /Done when the operator has chosen the kind and, for a requirement, new or which existing one\./,
    );
  });

  test("a promote drafts a new requirement, an existing requirement or a new ADR in its committed place", () => {
    const text = section(skill(), draft);

    assert.match(text, /Write the doc in the conversation first, and show it:/);
    assert.match(
      bullet(skill(), draft, "New requirement"),
      /start from `docs\/templates\/docs\/requirement\.md`, at `docs\/requirements\/NNNN-<slug>\.md` with the next unused four-digit number in that folder, and `id: REQ-NNNN` matching it\./,
    );
    assert.match(
      bullet(skill(), draft, "Existing requirement"),
      /`draft`: change only what the finding adds, and leave its `status` for the operator\./,
    );
    assert.match(
      bullet(skill(), draft, "New ADR"),
      /start from `docs\/templates\/docs\/adr\.md`, at `docs\/architecture\/decisions\/NNNN-kebab-title\.md` with the next unused number/,
    );
    assert.match(
      text,
      /Write the file only when the operator agrees to the draft\./,
    );
  });

  test("a new requirement defers to the requirements rules and fills every placeholder of the template", () => {
    const text = bullet(skill(), draft, "New requirement");

    assert.match(
      text,
      /Read `docs\/requirements\/AGENTS\.md`: it is the authority for the record's name, front matter and body\./,
    );
    assert.match(
      text,
      /Fill every placeholder: the number, the operator as `originator`, today in `date`, and the title\./,
    );
    assert.match(
      text,
      /The body has the rules' four sections, Need, Rationale, Acceptance criteria and Sources, with the restated finding and its primary source under Sources\./,
    );
    const template = read("docs/templates/docs/requirement.md");
    for (const placeholder of ["number", "originator", "date", "title"])
      assert.ok(
        template.includes(`{{${placeholder}}}`),
        `the requirement template has no {{${placeholder}}}`,
      );
  });

  test("a promoted requirement's draft lists every default it applied, unchosen, for the operator to confirm", () => {
    const text = section(skill(), "### Defaults");

    assert.match(
      text,
      /Never set a classification silently\. Under the draft of a new requirement, list each value you assumed, one line each: the field, the value, a one-line reason, and the words "a default you haven't chosen"\./,
    );
    for (const field of [
      /^- `level: solution`: it says what the product must do$/m,
      /^- `category: functional`: it describes behaviour, not a quality or a limit$/m,
      /^- `priority: must`: nothing in the finding argues for lower$/m,
      /^- `originator`: the operator, who started the promote$/m,
      /^- `status: draft`: only the operator approves$/m,
      /`quality`: only when `category` is `non-functional`/,
    ])
      assert.match(text, field);
    assert.match(
      text,
      /Give the reason beside each default below, or your own when the finding calls for another value\./,
    );
    assert.match(
      text,
      /When the finding clearly calls for another value, propose it in the same list, marked as proposed/,
    );
    assert.match(
      text,
      /The operator confirms or changes each value before the file is written; agreeing to the draft confirms the whole list\./,
    );
  });

  test("a promote restates a finding in its own words, quotes any wording it copies from the primary source, and never copies the wiki page", () => {
    const text = section(skill(), draft);

    assert.match(
      text,
      /Restate the finding in the doc's own words, paraphrased and synthesised rather than copied, with its primary-source link beside it/,
    );
    assert.match(
      text,
      /Wording taken word for word from an external source goes in quotation marks, with its primary-source link beside it\. Never copy the primary source's wording without quotation marks, and never copy or quote the wiki page's: it isn't committed\. This holds in every section, Sources included\./,
    );
  });

  test("a promote supersedes an approved requirement instead of editing it, and stops on a final one", () => {
    const text = bullet(skill(), draft, "Existing requirement");

    assert.match(
      text,
      /`approved`: never edit its body\. Offer to supersede it instead: draft a new requirement carrying the finding, as for a new one, defaults listed\. In the old record change only `status`, to `superseded`, and add `superseded-by` linking the new one\./,
    );
    assert.match(
      text,
      /`superseded` or `retired`: stop and say so\. Offer the requirement that superseded it, or a new requirement\./,
    );
  });

  test("the promote skill never approves a record", () => {
    assert.doesNotMatch(skill(), /status: approved/);
    assert.match(
      section(skill(), draft),
      /Never change a record's `status` to `approved`: only the operator approves\./,
    );
  });

  test("the promote skill's examples name a numbered requirement", () => {
    const files = [
      ...skill().matchAll(/requirements\/(?!AGENTS\.md)([^`)\s]+\.md)/g),
    ].map(([, file]) => file);

    assert.ok(files.length > 0, "the promote skill names no requirement file");
    for (const file of files)
      assert.match(file ?? "", /^(?:NNNN-<slug>|\d{4}-[a-z0-9-]+)\.md$/);
  });

  test("the wiki rules say a promote restates a finding as a requirement or a new ADR", () => {
    assert.match(
      promote(),
      /Restates a finding as a committed requirement in `docs\/requirements\/` or a new ADR\./,
    );
  });

  test("a promoted ADR must pass the three ADR tests, and any fail means no ADR", () => {
    const text = bullet(skill(), choose, "ADR");

    assert.match(
      text,
      /Read `docs\/architecture\/AGENTS\.md`, list the ADRs in `docs\/architecture\/decisions\/`, then give the decision a pass or fail on each of the three tests, with a one-line reason each\./,
    );
    assert.match(
      text,
      /Any fail means no ADR: say so, and offer a requirement instead, or what the architecture rules give a failed decision/,
    );
    assert.match(
      text,
      /That isn't a promote; it gets no `promoted-to` and no log entry\./,
    );
    assert.match(
      read("docs/architecture/AGENTS.md"),
      /A decision earns an ADR only when it passes all three tests:/,
    );
  });

  test("a promote never edits an existing ADR, and leaves superseding one to the operator", () => {
    assert.match(
      bullet(skill(), choose, "ADR"),
      /A promote never edits an existing ADR: once accepted, an ADR only changes status, so a decision that replaces one is a new ADR\. Name the ADR it would supersede and leave that status change to the operator\./,
    );
  });

  test("a promoted ADR starts as proposed", () => {
    assert.match(
      bullet(skill(), draft, "New ADR"),
      /`status: proposed` and today in `date`\. Keep only the sections with something non-obvious to say, and list a rejected option only with its reason\./,
    );
    assert.match(read("docs/templates/docs/adr.md"), /^status: proposed$/m);
  });

  test("the wiki rules say a promoted ADR passes the three ADR tests and starts as proposed", () => {
    assert.match(
      promote(),
      /An ADR must pass the three tests in \[docs\/architecture\/AGENTS\.md\]\(\.\.\/architecture\/AGENTS\.md\) and starts as `proposed`\./,
    );
  });
});

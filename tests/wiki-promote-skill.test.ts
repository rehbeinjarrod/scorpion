import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

// Spec #1, stories 47a and 49a: what the promote skill and the wiki rules say
// about where a finding goes and how a promoted ADR is drafted, pinned in
// place. An agent following them (47b, 49c) needs an eval.
describe("the wiki-promote skill's destinations and the rules' Promote section", () => {
  const skill = () => read(".claude/skills/wiki-promote/SKILL.md");
  const rules = () => read("docs/research/AGENTS.md");
  const promote = () => section(rules(), "### Promote");
  const choose = "## 3. Choose where it goes";
  const draft = "## 4. Draft the committed doc";
  // The titles of the skill's numbered steps, in order.
  const headings = () =>
    [...skill().matchAll(/^## \d\. (.+)$/gm)].map(([, title]) => title);

  // Story 47a: the destination is chosen before the doc is drafted.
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

  // Story 47a: the operator picks a requirement or a new ADR, with a
  // recommendation for each kind.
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

  // Story 47a: each destination is drafted in its own place and form, shown
  // first, and written only on the operator's agreement.
  test("a promote drafts a new requirement, an existing requirement or a new ADR in its committed place", () => {
    const text = section(skill(), draft);

    assert.match(text, /Write the doc in the conversation first, and show it:/);
    assert.match(
      bullet(skill(), draft, "New requirement"),
      /start from `docs\/templates\/docs\/requirement\.md`, at `docs\/requirements\/<kebab-title>\.md`, with `status: draft`, today in `date`, and tags\./,
    );
    assert.match(
      bullet(skill(), draft, "Existing requirement"),
      /change only what the finding adds, and leave its `status` for the operator\./,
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

  // Story 47a: the rules are the authority the skill defers to.
  test("the wiki rules say a promote restates a finding as a requirement or a new ADR", () => {
    assert.match(
      promote(),
      /Restates a finding as a committed requirement in `docs\/requirements\/` or a new ADR\./,
    );
  });

  // Story 49a: a promoted ADR is held to the three ADR tests, and a fail
  // means no ADR.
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

  // Beyond story 49a: promotion never rewrites an accepted ADR.
  test("a promote never edits an existing ADR, and leaves superseding one to the operator", () => {
    assert.match(
      bullet(skill(), choose, "ADR"),
      /A promote never edits an existing ADR: once accepted, an ADR only changes status, so a decision that replaces one is a new ADR\. Name the ADR it would supersede and leave that status change to the operator\./,
    );
  });

  // Story 49a: a promoted ADR starts as proposed, like any other.
  test("a promoted ADR starts as proposed", () => {
    assert.match(
      bullet(skill(), draft, "New ADR"),
      /`status: proposed` and today in `date`\. Keep only the sections with something non-obvious to say, and list a rejected option only with its reason\./,
    );
    assert.match(read("docs/templates/docs/adr.md"), /^status: proposed$/m);
  });

  // Story 49a: the rules hold a promoted ADR to the same discipline.
  test("the wiki rules say a promoted ADR passes the three ADR tests and starts as proposed", () => {
    assert.match(
      promote(),
      /An ADR must pass the three tests in \[docs\/architecture\/AGENTS\.md\]\(\.\.\/architecture\/AGENTS\.md\) and starts as `proposed`\./,
    );
  });
});

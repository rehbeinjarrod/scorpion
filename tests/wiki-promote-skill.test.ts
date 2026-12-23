import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { readFrontMatter } from "../src/markdown/front-matter.ts";
import { bullet, section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

describe("the wiki-promote skill's destinations and the rules' Promote section", () => {
  const skill = () => read(".claude/skills/wiki-promote/SKILL.md");
  const adrCore = () => read(".claude/skills/write-adr/SKILL.md");
  const requirementCore = () =>
    read(".claude/skills/write-requirement/SKILL.md");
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
      /write it as the `write-requirement` skill says, under the next unused number\./,
    );
    assert.match(
      section(requirementCore(), "## A requirement"),
      /Start from the requirement template, `docs\/templates\/docs\/requirement\.md`\. Name the file `docs\/requirements\/NNNN-<slug>\.md`, taking the next unused four-digit number in that folder/,
    );
    assert.match(
      bullet(skill(), draft, "Existing requirement"),
      /`draft`: change only what the finding adds, and leave its `status` for the operator\./,
    );
    assert.match(
      bullet(skill(), draft, "New ADR"),
      /write it as the `write-adr` skill says, with today in `date`\./,
    );
    assert.match(
      section(adrCore(), "## Writing one"),
      /Start from the ADR template, `docs\/templates\/docs\/adr\.md`[\s\S]*Name the file `docs\/architecture\/decisions\/NNNN-kebab-title\.md`, taking the next unused four-digit number\./,
    );
    assert.match(
      text,
      /Write the file only when the operator agrees to the draft\./,
    );
  });

  test("a new requirement calls the requirement core and fills every placeholder of the template", () => {
    const text = bullet(skill(), draft, "New requirement");

    assert.match(
      section(skill(), draft),
      /^For a requirement, new or existing, call the `write-requirement` skill with the Skill tool first: it holds the record's name, front matter, body and lifecycle\./m,
    );
    assert.match(
      text,
      /Fill every placeholder of its template: the number, `operator` as `originator`, today in `date`, and the title\./,
    );
    assert.match(
      text,
      /Under Sources, restate the finding in the same words the draft uses in its Need\./,
    );
    assert.match(
      section(requirementCore(), "## A requirement"),
      /\*\*Need\*\*[\s\S]*\*\*Rationale\*\*[\s\S]*\*\*Acceptance criteria\*\*[\s\S]*\*\*Sources\*\*/,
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
      /^- `originator: operator`: the operator started the promote\. Never take it from git config, the environment or any account$/m,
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

  test("a promoted doc links nothing in the wiki, and cites the primary source rather than the report", () => {
    assert.match(
      section(skill(), draft),
      /^- Link nothing in `docs\/research\/`: no page, source, index or log, and not the rules file either\. Don't name wiki paths in prose\. Cite the primary source the finding rests on, never the report that carried it\.$/m,
    );
  });

  test("the wiki rules say committed docs outside the wiki never link into it", () => {
    assert.match(
      section(rules(), "## Links and anchors"),
      /^Committed docs outside the wiki \([^)]*\) never link into it, apart from to this file, because the wiki's contents don't exist in clones\.$/m,
    );
  });

  test("a promote shows a draft only after a clean copies run, and claims no clean draft without one", () => {
    const text = section(skill(), draft);

    assert.match(
      text,
      /Before showing any draft, requirement or ADR, give it on stdin to `npm run wiki -- copies <page>`, which compares it with every clipping in the page's `raw`\. Quote or reword every run it lists, and run it again, until it exits 0\./,
    );
    assert.match(
      text,
      /Never say the draft shares no run with a source unless the last `copies` run on it exited 0\./,
    );
    assert.match(
      section(skill(), "## 8. Check"),
      /no `committed-link` or `committed-copy` finding names the committed doc\./,
    );
  });

  test("the message asking the operator to agree holds the whole file, its full path and an ADR's three verdicts", () => {
    assert.match(
      section(skill(), draft),
      /^The message that asks the operator to agree holds all of these itself; text in a tool call or an earlier message doesn't count as shown:\n\n- the whole file, front matter included, never a summary;\n- the full path it would be written to;\n- for an ADR, a pass or fail on each of the three tests, with a reason each\.$/m,
    );
  });

  test("a promote reads each primary source from its captured copy, and an unreachable URL never holds it", () => {
    const text = section(skill(), "## 2. Pin down the finding");

    assert.match(
      text,
      /Read the page and every source in its `raw`\. Each clipping there is the captured copy of a primary source, and the text every step reads for it\. Cite the URLs in its `sources` without fetching them, so an unreachable one never holds a promote\./,
    );
  });

  test("a promote that stops on an unsettled finding says what has to happen first and looks no further ahead", () => {
    const text = section(skill(), "## 2. Pin down the finding");
    const stops = text.match(/Stop and say what has to happen first/g) ?? [];

    assert.equal(stops.length, 1, "step 2 should state its stop exactly once");
    assert.match(
      text,
      /^A stop ends the promote: say nothing was written, and end there\. Don't call the finding ready or restate it with its primary source, and look no further ahead: not where it would go, a number, the state of `docs\/requirements\/` or `docs\/architecture\/decisions\/`, a draft, a classification or archiving a project\. The only ways past a stop are the ones above, and running promote again once the blocker is settled\.$/m,
    );
    assert.ok(
      text.indexOf("A stop ends the promote") >
        text.indexOf("Offer research that finds a primary source."),
      "the stop rule comes before the reasons to stop it covers",
    );
    for (const offer of [
      /offer to move it back out with `npm run wiki -- move <page> <folder>`, then promote/,
      /promote the newer finding the line restates instead/,
      /Offer research that finds a primary source\./,
    ])
      assert.match(text, offer);
    assert.match(
      text,
      /^When nothing stops it, done when you can state the finding in one sentence and name the URL behind it\.$/m,
    );
  });

  test("a promote supersedes an approved requirement instead of editing it, and stops on a final one", () => {
    const text = bullet(skill(), draft, "Existing requirement");

    assert.match(
      text,
      /`approved`: never edit its body\. Offer to supersede it instead: draft a new requirement carrying the finding, as for a new one, defaults listed\. The old record is superseded as the `write-requirement` skill says, once the operator agrees\./,
    );
    assert.match(
      text,
      /`superseded` or `retired`: stop and say so\. Offer the requirement that superseded it, or a new requirement\./,
    );
  });

  test("the promote skill never approves a record", () => {
    assert.doesNotMatch(skill(), /status: approved/);
    assert.match(
      section(requirementCore(), "## Lifecycle"),
      /^- Only the operator approves\. .* An agent never approves a record: asked to, it says it isn't the operator and leaves the record as it is\.$/m,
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
      /^The `wiki-promote` skill restates a settled finding as a committed requirement in `docs\/requirements\/` or a new ADR\.$/m,
    );
  });

  test("a promoted ADR must pass the three ADR tests, and any fail means no ADR", () => {
    const text = bullet(skill(), choose, "ADR");

    assert.match(
      text,
      /Call the `write-adr` skill with the Skill tool, list the ADRs in `docs\/architecture\/decisions\/`, then give the decision a pass or fail on each of its three tests, with a one-line reason each\./,
    );
    assert.match(
      text,
      /Any fail means no ADR: say so, and offer a requirement instead, or the home that skill gives a failed decision\./,
    );
    assert.match(
      text,
      /That isn't a promote; it gets no `promoted-to` and no log entry\./,
    );
    const tests = section(adrCore(), "## The three tests");
    assert.match(
      tests,
      /A decision earns an ADR only when it passes all three tests:/,
    );
    for (const name of ["Hard to reverse", "Surprising", "Real trade-off"])
      assert.match(tests, new RegExp(`^\\d\\. \\*\\*${name}\\*\\*: `, "m"));
    assert.match(
      tests,
      /A decision that fails a test is recorded as one line in the rules file nearest the files it governs, or left to the environment when a config file already shows it\./,
    );
  });

  test("a promote never edits an existing ADR, and leaves superseding one to the operator", () => {
    assert.match(
      bullet(skill(), choose, "ADR"),
      /A promote never edits an existing ADR: a decision that replaces one is a new ADR\. Name the ADR it would supersede and leave that status change to the operator\./,
    );
  });

  test("a promoted ADR starts as proposed", () => {
    const writing = section(adrCore(), "## Writing one");
    assert.match(writing, /^- A new ADR starts as `status: proposed`\.$/m);
    assert.match(
      writing,
      /keep only the sections with something non-obvious to say[\s\S]*^- List a rejected option only with its reason for rejection\.$/m,
    );
    assert.match(read("docs/templates/docs/adr.md"), /^status: proposed$/m);
  });

  test("the promote skill and the cores it calls name no rules file", () => {
    for (const name of ["wiki-promote", "write-adr", "write-requirement"])
      assert.doesNotMatch(
        read(`.claude/skills/${name}/SKILL.md`),
        /AGENTS\.md|CLAUDE\.md/,
        `${name} names a rules file`,
      );
  });

  test("the ADR and requirement rules files send every session to the cores", () => {
    assert.match(
      read("docs/architecture/AGENTS.md"),
      /^Call the `write-adr` skill before you judge whether a decision earns an ADR, and before you write or supersede one\./m,
    );
    assert.match(
      read("docs/requirements/AGENTS.md"),
      /^Call the `write-requirement` skill before you write or change a requirement or a business rule, approving, superseding and retiring included\./m,
    );
  });

  const isACore = (name: string) => {
    const result = readFrontMatter(read(`.claude/skills/${name}/SKILL.md`));
    assert.ok(result.ok, result.ok ? "" : result.message);
    const data = result.data as Record<string, unknown>;
    assert.equal(data.name, name);
    assert.equal(data["user-invocable"], false);
    assert.notEqual(data["disable-model-invocation"], true);
  };

  test("write-adr is a core: model-invocable and hidden from the operator's menu", () =>
    isACore("write-adr"));

  test("write-requirement is a core: model-invocable and hidden from the operator's menu", () =>
    isACore("write-requirement"));
});

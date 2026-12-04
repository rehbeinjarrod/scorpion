import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

// Spec #1, stories 8a, 9a, 11a, 12a, 13a, 15a, 17a, 18a, 19a, 21a and 22a:
// what the ingest skill and the wiki rules say about ingesting, pinned in
// place. An agent following them (the b rows) needs an eval.
describe("the wiki-ingest skill and the rules' Ingest section", () => {
  const skill = () => read(".claude/skills/wiki-ingest/SKILL.md");
  const rules = () => read("docs/research/AGENTS.md");
  const ingest = () => section(rules(), "### Ingest");
  const drafts = () => section(rules(), "## Drafts and disputes");
  const filing = () => section(rules(), "## Filing and moves (PARA)");
  // The bold labels of a numbered list of filing questions, in the order
  // they're asked.
  const questions = (text: string) =>
    [...text.matchAll(/^\d\. \*\*(\w+)\*\*: /gm)].map(([, label]) => label);
  // A step's bullet in the skill.
  const step = (heading: string, label: string) =>
    bullet(skill(), heading, label);

  // Story 8a.
  test("ingest starts on a named source, or lists the queue when given none", () => {
    const none = step("## 2. Pick the source", "No source given");
    const named = step("## 2. Pick the source", "A source given");

    assert.match(skill(), /^argument-hint: "\[source\] \[watch\]"$/m);
    assert.ok(none, "the ingest skill has no branch for a missing source");
    assert.match(
      none,
      /list the queue, the links under "Sources awaiting ingest" in `docs\/research\/index\.md`/,
    );
    assert.match(none, /then stop\. Ingest starts again when one is named\./);
    assert.ok(named, "the ingest skill has no branch for a named source");
    assert.match(named, /find it in `docs\/research\/raw\/`/);
    assert.match(
      named,
      /Ingest only a source that counts as captured and not yet ingested/,
    );
  });

  // Story 9a.
  test("a watched ingest discusses the takeaways with the operator before writing", () => {
    const sort = section(skill(), "## 3. Read and sort");

    assert.match(
      sort,
      /Watched, discuss the takeaways with the operator now: the sort, the findings you would keep or skip, the pages you would write and change, and where each new page would be filed\. Write nothing until they agree\./,
    );
    assert.match(
      sort,
      /An answer from anyone else, such as an orchestrating agent, isn't the operator's/,
    );
    assert.match(sort, /Unwatched, carry on without asking\./);
  });

  // Story 9a: the rules are the authority the skill defers to.
  test("the wiki rules say a watched ingest discusses the takeaways before writing", () => {
    assert.match(
      ingest(),
      /When the ingest is watched, discuss the takeaways with the operator, and write nothing until they agree\./,
    );
  });

  // Story 11a.
  test("an unwatched ingest marks every page it writes or changes as a draft", () => {
    const pick = section(skill(), "## 2. Pick the source");
    const watched = step("## 2. Pick the source", "Watched");
    const unwatched = step("## 2. Pick the source", "Unwatched");

    assert.match(pick, /Who typed the command doesn't decide it/);
    assert.match(
      watched,
      /the operator asked to watch it, with the `watch` argument or in their own words to you\. Pages it writes or changes get `status: current`\./,
    );
    assert.match(
      unwatched,
      /anything else, such as a research report landing from a background agent, an orchestrating agent running the command, or a scheduled or headless run\. Every page it writes or changes gets `status: draft`\./,
    );
    assert.match(pick, /When unsure, it is unwatched\./);
    assert.match(
      section(skill(), "## 4. Write pages"),
      /Unwatched, `draft` wins even over `disputed`/,
    );
  });

  // Story 11a: the rules are the authority the skill defers to.
  test("the wiki rules say an unwatched ingest, however started, writes drafts", () => {
    assert.match(
      ingest(),
      /Every other ingest, however it was started and by whom, is unwatched: it writes drafts/,
    );
    assert.match(
      ingest(),
      /An agent never asks to watch on its own behalf, and a scheduled or headless ingest is never watched\./,
    );
    assert.match(
      drafts(),
      /an unwatched ingest sets `status: draft` on every page it writes or changes\. A watched ingest writes `current`\./,
    );
  });

  // Story 12a.
  test("ingest sorts each source as new, an update, disputed or no new material", () => {
    const sort = section(skill(), "## 3. Read and sort");

    assert.match(sort, /Sort the source as the first of these that applies:/);
    // The first that applies wins, so the order is part of the rule.
    const labels = [...sort.matchAll(/^- \*\*([^*]+)\*\*: /gm)].map(
      ([, label]) => label,
    );
    assert.deepEqual(labels, ["no new material", "disputed", "update", "new"]);
    assert.match(
      ingest(),
      /Sort the source as \*\*new\*\*, an \*\*update\*\*, \*\*disputed\*\* or \*\*no new material\*\*\. A source with no new material is logged with its path under Skipped\./,
    );
  });

  // Story 13a.
  test("the wiki rules file a new page in PARA order: project, then area, then resource", () => {
    assert.deepEqual(questions(filing()), ["Project", "Area", "Resource"]);
    assert.match(
      filing(),
      /1\. \*\*Project\*\*: does it serve a live build goal\?/,
    );
    assert.match(
      filing(),
      /4\. Otherwise don't keep it: list the material under Skipped\./,
    );
    assert.match(ingest(), /File and write pages in PARA order\./);
  });

  // Story 13a: the skill's copy of the order.
  test("the ingest skill files a new page in PARA order: project, then area, then resource", () => {
    const write = section(skill(), "## 4. Write pages");

    assert.deepEqual(questions(write), ["Project", "Area", "Resource"]);
    assert.match(write, /File each new page by the rules' filing order/);
  });

  // Story 15a.
  test("ingest updates every related page with links in both directions", () => {
    const link = section(skill(), "## 5. Link and mark");

    assert.match(
      link,
      /\*\*Links in both directions\.\*\* Each page this ingest writes links, under Related, every page the source confirms, contradicts or extends, and each of those links back, apart from archived pages\./,
    );
    assert.match(link, /Done when every related page links back/);
    assert.match(
      ingest(),
      /Update every related page the source confirms, contradicts or extends, with links in both directions\./,
    );
  });

  // Story 17a.
  test("a contradicted finding gets a dated Disputed line naming the newer source", () => {
    assert.match(
      drafts(),
      /keep the finding, add a dated line beneath it naming the newer source, and set the page to `disputed`/,
    );
    assert.match(
      drafts(),
      /> Disputed YYYY-MM-DD: \[newer source\]\(https:\/\/…\) says …/,
    );
    assert.match(
      section(skill(), "## 5. Link and mark"),
      /neither plainly wins: `> Disputed YYYY-MM-DD: \[newer source\]\(https:\/\/…\) says …`/,
    );
    assert.match(ingest(), /never overwrite a finding silently/);
  });

  // Story 18a.
  test("a finding a newer source plainly replaces gets a Superseded by line", () => {
    assert.match(
      drafts(),
      /when a newer source plainly replaces a finding, keep it and add a dated line beneath it/,
    );
    assert.match(
      drafts(),
      /> Superseded by \[newer source\]\(https:\/\/…\) on YYYY-MM-DD: …/,
    );
    assert.match(
      section(skill(), "## 5. Link and mark"),
      /the newer source plainly replaces it, .*: `> Superseded by \[newer source\]\(https:\/\/…\) on YYYY-MM-DD: …`/,
    );
  });

  // Story 19a.
  test("ingest leaves archived pages unchanged apart from a See newer line", () => {
    assert.match(
      section(skill(), "## 5. Link and mark"),
      /\*\*Archived pages\*\* the source overtakes stay as they are apart from one line beneath their title, linking the live page that now carries their subject: `See newer: \[Title\]\(\.\.\/folder\/page\.md\)`\. Their front matter, status and findings stay untouched\./,
    );
    assert.match(
      filing(),
      /Archived pages are point-in-time records\. Nothing changes them except a "See newer" line linking the page that replaces them/,
    );
    assert.match(
      ingest(),
      /Leave archived pages alone apart from a "See newer" line\./,
    );
  });

  // Story 21a.
  test("ingest lints the pages it touched before finishing", () => {
    const check = section(skill(), "## 7. Check");

    assert.ok(check, "the ingest skill has no Check step");
    assert.match(check, /Run `npm run wiki -- lint`\./);
    assert.match(
      check,
      /Fix every finding that names a file this ingest wrote or changed, the index and log included, and run it again\./,
    );
    assert.match(check, /Done when lint reports nothing on those files\./);
    assert.match(
      ingest(),
      /Run `npm run wiki -- lint` and fix what it finds on the pages this ingest touched\./,
    );
    assert.match(ingest(), /lint is clean for the touched pages/);
  });

  // Story 22a.
  test("ingests run one at a time, and background research agents only capture", () => {
    assert.match(
      ingest(),
      /Run one ingest at a time, because the index and log are shared\./,
    );
    assert.match(
      section(rules(), "### Capture"),
      /A research agent running in the background only captures; the session that started it ingests each report as it lands\./,
    );
    assert.match(
      skill(),
      /Run one ingest at a time: the index and log are shared\./,
    );
  });
});

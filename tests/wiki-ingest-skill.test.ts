import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");

describe("the wiki-ingest skill, its cores and the rules' Ingest section", () => {
  const skill = () => read(".claude/skills/wiki-ingest/SKILL.md");
  const rules = () => read("docs/research/AGENTS.md");
  const ingest = () => section(rules(), "### Ingest");
  const drafts = () => section(rules(), "## Drafts and disputes");
  const filing = () => section(rules(), "## Filing and moves (PARA)");
  const markers = (heading: string) =>
    section(read(".claude/skills/wiki-markers/SKILL.md"), heading);
  const filingCore = () => read(".claude/skills/wiki-filing/SKILL.md");
  const questions = (text: string) =>
    [...text.matchAll(/^\d\. \*\*(\w+)\*\*: /gm)].map(([, label]) => label);
  const step = (heading: string, label: string) =>
    bullet(skill(), heading, label);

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

  test("a watched ingest discusses the takeaways with the operator before writing", () => {
    const sort = section(skill(), "## 3. Read and sort");

    assert.match(
      sort,
      /Watched, discuss the takeaways with the operator now: the sort, the findings you would keep or skip, the pages you would write and change, and where each new page would be filed\. Write nothing until they agree\./,
    );
    assert.match(sort, /Unwatched, carry on without asking\./);
  });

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

  test("an unwatched ingest, however started, writes drafts", () => {
    assert.match(
      section(skill(), "## 2. Pick the source"),
      /An agent never asks to watch on its own behalf, and a scheduled or headless ingest is never watched, whatever its arguments say\./,
    );
    assert.match(
      drafts(),
      /an unwatched ingest sets `status: draft` on every page it writes or changes\. A watched ingest writes `current`\./,
    );
  });

  test("ingest sorts each source as new, an update, disputed or no new material", () => {
    const sort = section(skill(), "## 3. Read and sort");

    assert.match(sort, /Sort the source as the first of these that applies:/);
    const labels = [...sort.matchAll(/^- \*\*([^*]+)\*\*: /gm)].map(
      ([, label]) => label,
    );
    assert.deepEqual(labels, ["no new material", "disputed", "update", "new"]);
    assert.match(
      sort,
      /- \*\*no new material\*\*: every finding is already on a page\. Skip to step 6 and log the source's path under Skipped\./,
    );
  });

  test("the wiki rules file a new page in PARA order: project, then area, then resource", () => {
    assert.deepEqual(questions(filing()), ["Project", "Area", "Resource"]);
    assert.match(
      filing(),
      /1\. \*\*Project\*\*: does it serve a live build objective\?/,
    );
    assert.match(
      filing(),
      /4\. Otherwise don't keep it: list the material under Skipped\./,
    );
  });

  test("the filing core files a new page in PARA order: project, then area, then resource", () => {
    const order = section(filingCore(), "## Filing order");

    assert.deepEqual(questions(order), ["Project", "Area", "Resource"]);
    assert.match(
      order,
      /1\. \*\*Project\*\*: does it serve a live build objective\?/,
    );
    assert.match(
      order,
      /4\. Otherwise don't keep it, and say why, in the calling skill's record of what it left out\./,
    );
  });

  test("the filing core writes a project's objective as one fixed link that never tracks progress", () => {
    const objective = section(filingCore(), "## Objective");

    assert.match(
      objective,
      /one fixed link to the build outcome it serves, and nothing else:/,
    );
    assert.match(objective, /a spec's GitHub issue URL/);
    assert.match(
      objective,
      /a relative path from the page to a requirement, an ADR or a landed spec/,
    );
    assert.match(objective, /It never tracks progress towards the outcome/);
  });

  test("ingest calls the filing core to place each new page, and files no unwatched project without an objective", () => {
    const sort = section(skill(), "## 3. Read and sort");

    assert.match(
      sort,
      /Call the `wiki-filing` skill with the Skill tool to settle the folder of each new page you will write\./,
    );
    assert.match(
      sort,
      /Unwatched, file a new page in `projects\/` only when its objective already exists in the repo or on another project page\./,
    );
    assert.doesNotMatch(
      skill(),
      /the rules' filing order|the rules' "Objectives"/,
    );
  });

  test("the ingest skill names no rules file", () => {
    assert.doesNotMatch(skill(), /AGENTS\.md|CLAUDE\.md/);
  });

  test("ingest updates every related page with links in both directions", () => {
    const link = section(skill(), "## 5. Link and mark");

    assert.match(
      link,
      /\*\*Links in both directions\.\*\* Each page this ingest writes links, under Related, every page the source confirms, contradicts or extends, and each of those links back, apart from archived pages\./,
    );
    assert.match(link, /Done when every related page links back/);
  });

  test("a contradicted finding gets a dated Disputed line naming the newer source", () => {
    assert.match(
      markers("## Disputed finding"),
      /keep the finding, add a dated line beneath it naming the newer source, and set the page to `disputed`/,
    );
    assert.match(
      markers("## Disputed finding"),
      /> Disputed YYYY-MM-DD: \[newer source\]\(https:\/\/…\) says …/,
    );
    assert.match(
      section(skill(), "## 5. Link and mark"),
      /Disputed when neither plainly wins\./,
    );
    assert.match(
      section(skill(), "## 5. Link and mark"),
      /Never overwrite a finding silently\./,
    );
  });

  test("ingest calls the markers core to mark each contradicted finding, and writes no marker line itself", () => {
    const link = section(skill(), "## 5. Link and mark");

    assert.match(
      link,
      /For each finding the source contradicts, call the `wiki-markers` skill with the Skill tool and mark the finding as it says:/,
    );
    assert.doesNotMatch(skill(), /> Disputed YYYY-MM-DD|> Superseded by \[/);
  });

  test("a finding a newer source plainly replaces gets a Superseded by line", () => {
    assert.match(
      markers("## Superseded finding"),
      /when a newer source plainly replaces a finding, keep it and add a dated line beneath it/i,
    );
    assert.match(
      markers("## Superseded finding"),
      /> Superseded by \[newer source\]\(https:\/\/…\) on YYYY-MM-DD: …/,
    );
    assert.match(
      section(skill(), "## 5. Link and mark"),
      /Superseded when the newer source plainly replaces it, because it says the old finding is out of date or is a later version from the same author;/,
    );
  });

  test("ingest leaves archived pages unchanged apart from a See newer line", () => {
    assert.match(
      section(skill(), "## 5. Link and mark"),
      /\*\*Archived pages\*\* the source overtakes stay as they are apart from one line beneath their title, linking the live page that now carries their subject: `See newer: \[Title\]\(\.\.\/folder\/page\.md\)`\. Their front matter, status and findings stay untouched\./,
    );
    assert.match(
      filing(),
      /Archived pages are point-in-time records\. Nothing changes them except a "See newer" line linking the page that replaces them/,
    );
  });

  test("ingest lints the pages it touched before finishing", () => {
    const check = section(skill(), "## 7. Check");

    assert.ok(check, "the ingest skill has no Check step");
    assert.match(check, /Run `npm run wiki -- lint`\./);
    assert.match(
      check,
      /Fix every finding that names a file this ingest wrote or changed, the index and log included, and run it again\./,
    );
    assert.match(check, /Done when lint reports nothing on those files\./);
  });

  test("ingest gives each new page one of the six kinds it writes", () => {
    const write = section(skill(), "## 4. Write pages");
    const kinds = [...write.matchAll(/^- `([a-z-]+)`: /gm)].map(
      ([, kind]) => kind,
    );

    assert.deepEqual(kinds, [
      "source-summary",
      "concept",
      "entity",
      "comparison",
      "overview",
      "synthesis",
    ]);
    assert.match(
      write,
      /- `synthesis`: a conclusion drawn across several sources\./,
    );
  });

  test("ingest lists each source in raw as a plain path and links it from the Sources section", () => {
    assert.match(
      section(skill(), "## 4. Write pages"),
      /`raw` lists this source as a plain path relative to the page \(`\.\.\/raw\/…`\), not a link, alongside the sources already there, and the Sources section links each source in `raw`, so they are clickable\./,
    );
  });

  test("the rules' Ingest section names the skill and keeps none of its steps", () => {
    assert.match(
      ingest(),
      /The `wiki-ingest` skill compiles one captured source into pages\./,
    );
    assert.doesNotMatch(
      ingest(),
      /File and write pages|links in both directions|Mark contradictions|append an `ingest` log entry|Done when/,
    );
    assert.doesNotMatch(
      rules(),
      /Ingest takes a source's line out of the queue|Page kinds:|Keep `raw` as plain paths/,
    );
  });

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

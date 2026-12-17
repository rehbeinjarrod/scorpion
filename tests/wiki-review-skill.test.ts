import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, test } from "node:test";
import { fileURLToPath } from "node:url";
import { bullet, section } from "./helpers/markdown.ts";

const repoRoot = fileURLToPath(new URL("../", import.meta.url));
const read = (path: string) => readFileSync(join(repoRoot, path), "utf8");
const skill = () => read(".claude/skills/wiki-review/SKILL.md");

describe("the wiki-review skill's moves and writes", () => {
  test("approving a proposal authorises only its dry run, and the review ends its turn after showing it", () => {
    const moves = section(skill(), "## 5. Moves");

    assert.match(
      moves,
      /Approving a proposal, even in words such as "archive it", never counts as agreeing to its dry run\./,
    );
    assert.match(
      moves,
      /Show the dry run, saying what the move would change: the page's new path, and each file and link it rewrites\. Ask the operator to agree, and end your turn\./,
    );
    assert.match(
      moves,
      /Run it again with `--apply` only when the operator agrees in a later message, after seeing that dry run\./,
    );
  });

  test("every change to a page, the index or the log uses Edit or Write, in every step", () => {
    const intro = section(skill(), "# Review").split("\n## ")[0] ?? "";

    assert.match(
      intro,
      /Besides the Edit and Write tools, only `wiki move`, and a rejection deleting a page its ingest made, change pages, the index and the log\./,
    );
    assert.match(
      section(skill(), "## 6. Log"),
      /Append a `review` log entry to `docs\/research\/log\.md` with the Edit tool/,
    );
  });
});

describe("the wiki-review skill's rejection", () => {
  const reject = () => bullet(skill(), "## 3. Drafts", "Reject");

  test("rejecting a draft undoes its ingest from the log entry, on every page the entry lists", () => {
    const text = reject();

    assert.match(
      text,
      /rejecting a draft undoes its ingest on every page that ingest's log entry lists, not just this one\./,
    );
    assert.match(text, /Undo each chosen ingest, working from its log entry:/);
    assert.match(
      text,
      /Read the source the entry names, and every page it lists\./,
    );
    assert.match(
      text,
      /When it lists none, nothing can be undone from the log; ask the operator to accept the page or say what to take out\./,
    );
  });

  test("a rejection removes the pages the ingest created and takes out what it added to the rest", () => {
    const text = reject();

    assert.match(
      text,
      /A page listed `\(new\)`: first take its index line and every link to it out of other pages/,
    );
    assert.match(
      text,
      /Then delete the page, last, so no edit along the way leaves a broken link\./,
    );
    assert.match(
      text,
      /A page listed `\(updated\)`: take out everything the ingest added and nothing else\./,
    );
    assert.match(
      text,
      /the findings that came from this source, the Disputed and Superseded lines it added, the Related links it added, the source in `raw`/,
    );
    assert.match(
      text,
      /When the page was a draft before this ingest, from an ingest that still stands, it stays a draft; otherwise set it to `current`, or to `disputed` when a Disputed line remains\./,
    );
  });

  test("the review's log entry names a rejected source under Skipped", () => {
    const log = section(skill(), "## 6. Log");

    assert.match(
      reject(),
      /The source stays out of "Sources awaiting ingest": step 6 names it under Skipped\./,
    );
    assert.match(
      log,
      /\*\*Skipped\*\* names, with a link, each source whose ingest a rejection undid, with the reason `rejected in review`/,
    );
    assert.match(
      log,
      /A source named here counts as ingested, so it never returns to the queue/,
    );
    assert.match(
      log,
      /List each page a rejection removed in code, not as a link, because lint checks the log's links, followed by `\(removed\)`\./,
    );
  });

  test("only an unwatched ingest is undone", () => {
    assert.match(reject(), /A watched ingest is never undone\./);
  });
});

describe("the wiki-review skill's own rules and the cores it calls", () => {
  test("the review skill names no rules file", () => {
    assert.doesNotMatch(skill(), /AGENTS\.md|CLAUDE\.md|the rules'/);
  });

  test("review settles a dispute for the newer source with a Superseded line written by the markers core", () => {
    const disputes = section(skill(), "## 4. Disputed pages");

    assert.match(
      disputes,
      /\*\*The newer source wins\*\*: call the `wiki-markers` skill with the Skill tool, and rewrite the Disputed line as the Superseded line it gives, dated today, with the same link, restating the newer finding after the colon\./,
    );
    assert.doesNotMatch(disputes, /> Superseded by /);
  });

  test("review takes a project's objective form from the filing core when it moves a page into projects", () => {
    assert.match(
      section(skill(), "## 5. Moves"),
      /add an `objective` by hand to a page moved into `projects`, as the `wiki-filing` skill writes one: call it with the Skill tool first\./,
    );
  });
});

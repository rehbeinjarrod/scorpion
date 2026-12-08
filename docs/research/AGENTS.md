# Research wiki

This folder is the **Research wiki**: a local-only knowledge base that researchers maintain from sources the operator curates. It follows Karpathy's LLM Wiki pattern ([LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)), and its pages are filed by actionability with PARA ([PARA](https://fortelabs.com/blog/para/)).

This file is the wiki's one authoritative set of rules. Git tracks it and the Obsidian dashboard, `dashboard.base`, and nothing else here ([ADR 0002](../architecture/decisions/0002-local-only-research-wiki.md)). Every wiki skill reads this file first. In a clone, worktree or cloud session those two files may be all the folder holds: then there is no wiki here, so stop and say so.

Terms follow the glossary in [CONTEXT.md](../../CONTEXT.md). "Project" means the PARA category only; call scorpion "the product" or "the repo".

## Who works the wiki

A **researcher** is the operator or an agent acting for them. Any researcher may start capture, ingest, query and lint. Only the operator starts review and promote. Agents are trusted to follow these rules: no hook, script or lint rule checks who is present.

These steps are the **operator's** alone: watching an ingest, accepting or rejecting drafts, settling disputes, approving moves, agreeing to file an answer page, agreeing to fix a lint finding by hand, and promoting. Only the operator answers a question about one. An agent asked one, such as an orchestrator a skill's question reaches, says it isn't the operator and doesn't answer, and the step goes on as if the operator had not agreed: the item stays open and nothing more is written for it. Where a step already knows an agent directs it, as in an agent-started lint, it doesn't ask.

The wiki doesn't track the build. No build step starts a wiki operation: writing, implementing, reviewing or closing a spec never captures, ingests, queries, lints, moves or promotes anything here, and never updates a page to match the build's progress. The issue tracker tracks work in flight. Archiving a project whose goal is met or dropped stays with the operator's weekly [review](#review).

## Layers

| Layer | Where | Holds |
|---|---|---|
| Sources | `raw/` | Reports and clippings, kept exactly as they arrived. Attachments go in `raw/assets/`. |
| Pages | `projects/`, `areas/`, `resources/`, `archives/` | The pages the agent maintains, filed by PARA. The folder a page sits in is its filing; no property repeats it. |
| Index | `index.md` | The catalog, read first by every query. |
| Log | `log.md` | Append-only history, one entry per operation. |

## Sources

A source is a **report** (written by a research agent, started from [the research report template](../templates/docs/research-report.md)) or a **clipping** (captured from the web, usually with Obsidian Web Clipper and [its research clipping template](../templates/docs/research-clipping-clipper.json)). Name it `raw/YYYY-MM-DD-kebab-title.md`, dated the day it was captured.

Its front matter follows the source schema ([src/schemas/wiki-source.ts](../../src/schemas/wiki-source.ts), generated to [schemas/wiki-source.schema.json](../../schemas/wiki-source.schema.json)):

| Property | Holds |
|---|---|
| `type` | `report` or `clipping` |
| `captured` | The date it was captured |
| `agent` | Reports only: the research agent that wrote it |
| `url` | Clippings only: where it was captured from |
| `author`, `published` | Who wrote it and when it was published, where known |
| `tags` | Free-form tags |

Never change a source once it is captured. New sources can always be created. Until a source counts as captured (below), capture may complete it: fit its front matter to the schema and its name to the pattern, leaving its body as it arrived. Attachments never change.

A source **counts as captured** when it has valid source front matter, a line in the index under "Sources awaiting ingest" (until it is ingested), and a `source` log entry naming it. A file in `raw/` that is not captured is a job for capture.

A source **counts as ingested** when some page lists it in `raw`, or a log entry's Skipped bullet names the whole source. Until then it sits in the index under "Sources awaiting ingest".

## Pages

Start every page from [the wiki page template](../templates/docs/wiki-page.md). Its front matter follows the page schema ([src/schemas/wiki-page.ts](../../src/schemas/wiki-page.ts), generated to [schemas/wiki-page.schema.json](../../schemas/wiki-page.schema.json)):

| Property | Holds |
|---|---|
| `type` | Always `wiki` |
| `kind` | What sort of page it is (below) |
| `status` | `draft`, `current`, `disputed` or `superseded` (see "Drafts and disputes" below) |
| `date`, `updated` | When the page was first written and when it last changed |
| `sources` | The primary-source URLs behind its findings |
| `raw` | Relative paths to the sources it was compiled from, such as `../raw/2026-12-04-para.md`. At least one, unless `kind` is `answer`. |
| `goal` | Projects only, and required there: the build outcome it serves, as one fixed link (see "Goals" below) |
| `promoted-to` | The committed docs its findings became |
| `archived` | Archives only, and required there: the date it moved to the archive |
| `tags` | Free-form tags |

Page kinds:

- `source-summary`: what one source says.
- `concept`: one idea, across every source that bears on it.
- `entity`: one named thing, such as a tool, standard, product or organisation.
- `comparison`: options set side by side.
- `overview`: a map of a subject that links the pages on it.
- `synthesis`: a conclusion drawn across several sources.
- `answer`: a query answer filed back into the wiki (see [Query](#query)).

Every finding keeps its primary-source link. Keep `raw` as plain paths, and link the same sources from the page's Sources section so they are clickable.

### Goals

A project's `goal` is one fixed link to the build outcome it serves, and nothing else:

- a spec's GitHub issue URL, such as `https://github.com/rehbeinjarrod/scorpion/issues/1`; or
- a relative path from the page to a requirement, an ADR or a landed spec, such as `../../requirements/capture-requirements.md`, `../../architecture/decisions/0003-zod-as-the-schema-source.md` or `../../specs/research-wiki.md`.

It names the outcome and never tracks progress towards it, so it doesn't change as the build moves on. Lint reports a goal that isn't such a link, prose such as "…still to build" included.

## Filing and moves (PARA)

File a new page by asking, in order ([BASB](https://fortelabs.com/blog/basboverview/)):

1. **Project**: does it serve a live build goal? Then file it in `projects/` and link the goal in `goal` (see "Goals").
2. **Area**: does it belong to a standing domain of research with no end date? Then `areas/`.
3. **Resource**: is it reference research worth keeping? Then `resources/`.
4. Otherwise don't keep it: list the material under Skipped.

Archives hold whatever is no longer active, moved there whole. Nothing is deleted, and a page can always come back out ([PARA](https://fortelabs.com/blog/para/)). Move a page when:

| From | To | When |
|---|---|---|
| Project | Archive | Its goal is met, its findings are promoted, or the goal is dropped. |
| Area | Archive | No ingest and no filed query has touched it for 90 days. The review proposes the move; the operator decides. |
| Resource | Archive | The operator has lost interest in it. |
| Resource | Project | A build goal starts depending on it. Move it, or link it from a new project page. |
| Archive | Any | It is active again. |

Archived pages are point-in-time records. Nothing changes them except a "See newer" line linking the page that replaces them, and a move repointing a link to the page that moved.

Every move uses the wiki command's move, which shows a dry run until it is given `--apply`:

```sh
npm run wiki -- move areas/llm-wiki.md archives          # prints every change as JSON
npm run wiki -- move areas/llm-wiki.md archives --apply  # makes them
```

The page goes to the top of the target folder under the same name. A move rewrites the page's outbound links, dropping the folder from a link into its new folder, so `../areas/x.md` becomes `x.md` in `areas/` (and the `raw` and `promoted-to` paths its new folder would break) and every inbound link from pages, the index and the log, moves its index line to the new folder's section, sets `archived` when the page goes into the archive and clears it when the page comes out, and appends a `move` log entry. Within each file it rewrites only those link URLs and properties in place, leaving every other byte as it was, apart from the index line it moves and the log entry it appends. A move into `projects` still needs a `goal` added by hand, as one fixed link (see "Goals"). If any file can't be written, nothing changes. Where the command can't be used, make every one of those changes by hand.

## Links and anchors

Link with Markdown links and relative paths ([ADR 0001](../architecture/decisions/0001-markdown-links-with-relative-paths.md)). Every link must work on GitHub, in Obsidian and for agents, so lint holds links to the stricter of the two anchor rules:

- **GitHub** gives each heading a slug: lowercased, punctuation other than `-` and `_` removed, spaces turned into `-`, and a repeated slug suffixed `-1`, `-2` and so on ([github-slugger](https://github.com/Flet/github-slugger)). An `#anchor` must equal one of the target file's slugs.
- **Obsidian** has no slugs. It decodes the link with `decodeURI`, then compares the fragment with each heading after both go through its `stripHeading` and are lowercased: the ASCII characters ``!"#$%&()*+,.:;<=>?@^`{|}~/[]\`` and line breaks become spaces, runs of whitespace collapse to one, and the ends are trimmed. The first heading in the file that matches wins, and there is no `-1` suffix for duplicates ([`stripHeading` in obsidian.d.ts](https://github.com/obsidianmd/obsidian-api/blob/master/obsidian.d.ts); confirmed against the matching code shipped in Obsidian 1.15.1 desktop). Obsidian does not accept GitHub slugs ([feature request](https://forum.obsidian.md/t/support-gfm-style-kebab-case-heading-slug-anchor-targets/30350)).

So a GitHub slug works in Obsidian only when it reaches the same heading there, which in practice means the heading is a single word, or words joined by `-` or `_`, and is the first heading with that text. To link a longer heading, link its file and name the heading in words. This was confirmed for Obsidian 1.15.1 on desktop only; mobile and later versions are unverified, so re-check `stripHeading` after Obsidian upgrades.

Lint checks the links in pages, the index and the log. It skips links inside sources, because sources never change.

Committed docs outside the wiki (the Markdown files git tracks or would track) never link into it, apart from to this file, because the wiki's contents don't exist in clones.

## Index

`index.md` has one section per PARA folder, then "Sources awaiting ingest". One line per page: its link, a one-sentence summary and its kind. One line per source awaiting ingest: its link. Ingest takes a source's line out of the queue.

## Log

Every entry opens with a heading in exactly this form, so that `grep "^## \[" docs/research/log.md | tail -5` lists the last five:

```markdown
## [YYYY-MM-DD] <operation> | <Title>
```

The operations are `source`, `ingest`, `query`, `lint`, `review`, `move` and `promote`. The body holds whichever of these bullets apply, each a list of relative links unless it says otherwise:

- **Source**: the source the operation read.
- **Pages**: the pages it created or changed, each followed by `(new)` or `(updated)`, or a page a rejected draft removed, named in code and followed by `(removed)`.
- **Skipped**: material left out, with a reason. Name the source's path when the whole source was skipped.
- **Open**: `lint` entries only: every finding still open, one sub-bullet each, naming a missing file in code rather than linking it. Never list one under Skipped, which would mark a source it names as ingested.

An `ingest` entry opens its body with a line giving the source's sort (new, update, disputed or no new material) and whether the ingest was watched, as "Watched by the operator." or "Unwatched, so its pages are drafts.": the review reads it to find the ingests a rejection undoes. Earlier entries may say "Started by the human." or "Started by the model, so its pages are drafts." instead, and the review reads those the same way. A `source` entry for a URL waiting to be clipped is titled after the URL and opens its body with the line "Not captured: waiting for the operator to clip it with Web Clipper." (see [Capture](#capture)). A `lint` entry opens its body with a line counting what it fixed and what is still open. A `review` entry opens its body with a line counting the drafts accepted and rejected, the disputes settled and the moves made, lists every page it changed under **Pages**, and names under **Skipped** each source a rejection or a settled dispute left on no page, the first with the reason "rejected in review" and the second with a reason that doesn't say "rejected". A `move` entry opens its body with a line naming the old and new paths, then lists the moved page and every page whose links it rewrote under **Pages**. A `promote` entry opens its body with a line linking the committed doc and saying whether it is a new requirement, an updated requirement or a new ADR, then lists the page that records it under **Pages**.

Never edit or remove an earlier entry, with two exceptions: a move repoints an entry's links to the page that moved, so the log keeps reaching it, and rejecting a draft replaces each link to a page it removes with that page's path in code, so the entry still names it.

## Operations

### Capture

Registers a source: it gets source front matter, a line under "Sources awaiting ingest" in the index, and a `source` log entry. Capture never changes a source once it counts as captured, and before that changes only its front matter and file name.

Research output is a report: capture it, then ingest it. A research agent running in the background only captures; the session that started it ingests each report as it lands.

A clipping holds a page's own text, never a summary of it. When the only fetch available returns a summary or an extract, the operator clips the page with Web Clipper and capture completes that file. When nobody can clip it now, as when an agent researcher captures alone, capture writes nothing to `raw/` and appends a `source` log entry titled after the URL, whose body is the one line "Not captured: waiting for the operator to clip it with Web Clipper.". The session-start summary lists the URL until a clipping with that `url` counts as captured.

### Ingest

Compiles one captured source into pages. Run one ingest at a time, because the index and log are shared.

1. Read the source. When the ingest is watched, discuss the takeaways with the operator, and write nothing until they agree.
2. Sort the source as **new**, an **update**, **disputed** or **no new material**. A source with no new material is logged with its path under Skipped.
3. File and write pages in PARA order. Each finding keeps its primary-source link, and each page lists the source in `raw`.
4. Update every related page the source confirms, contradicts or extends, with links in both directions. Mark contradictions as below; never overwrite a finding silently. Leave archived pages alone apart from a "See newer" line.
5. Update the index and append an `ingest` log entry.
6. Run `npm run wiki -- lint` and fix what it finds on the pages this ingest touched.

Done when every finding in the source is on a page or listed under Skipped, and lint is clean for the touched pages.

An ingest is a **watched ingest** only when the operator asks to watch it: with a `watch` argument (`/wiki-ingest raw/x.md watch`), or in their own words to the agent that runs it. An agent never asks to watch on its own behalf, and a scheduled or headless ingest is never watched. A watched ingest writes `current` pages. Every other ingest, however it was started and by whom, is unwatched: it writes drafts, never waits for anyone, and the review can undo it (see "Drafts and disputes").

### Query

1. Read `index.md`.
2. Search the wiki with its path named explicitly, as in `grep -rn term docs/research`. Repo-wide `grep` skips ignored folders; Claude Code's Grep tool honours the root `.ignore` re-include.
3. Read the pages, then answer with links to every page used.

When an answer combines or compares two or more pages, offer to file it as an `answer` page in the PARA folder of the work it serves. File it only if the operator agrees; otherwise the answer stays in the conversation.

Log a query only when it files a page, or when the index and the search both came up empty. The second kind records a gap worth researching.

A question is worth researching only when reading published sources can answer it. One that takes running something to answer, such as a spike, a benchmark, a test or an eval run, is build work for the issue tracker: never list or rank it as research.

### Lint

Started by any researcher. Two passes, then a `lint` log entry listing what was fixed and what remains. An agent-started lint runs both passes, fixes only what `--fix` fixes, and lists every other finding, judgement findings included, as open:

1. `npm run wiki -- lint` is the deterministic pass. It checks front matter, the relative links and anchors in pages, the index and the log (see "Links and anchors"), committed docs that link into the wiki, folder rules (a project's `goal`, which must be one fixed link, and an archived page's `archived`), orphans (pages nothing links to that the index doesn't list), pages missing from the index, index lines that point to missing pages, uncaptured and uningested sources, log headings, and grounding: every number, date and quotation in a page's prose must appear word for word in the prose of a source its `raw` lists, not just in its front matter or URLs. Answer pages are exempt. Code, the text of links to local files, and the date that opens a Disputed or Superseded line (see "Drafts and disputes") are skipped, curly and straight quotes count as the same, and so does any run of whitespace, but nothing else is loosened: write `2 June 2017` on the page if the source does, not `2017-06-02`. It prints JSON findings and exits non-zero when there are any. Given a file, `npm run wiki -- lint <file>` reports only that file's findings.

   `npm run wiki -- lint --fix` first applies the safe fixes: it adds a missing page's index line under its folder's section, and repoints a broken link in a page or the index when exactly one file in the wiki has its name. It never edits the log or sources. It prints what it fixed and what remains; fix the rest by hand, as the operator agrees.
2. Judgement checks: contradictions between pages, findings that newer sources have overtaken, claims the cited sources don't make, concepts with no page, and gaps or questions worth researching next. These change pages only as the operator agrees: an overtaken or contradicted finding gets the markers in "Drafts and disputes", an unsupported claim is reworded to what its sources say, and a missing page or a gap stays open until a source fills it.

### Hooks

The repo's Claude Code settings run `node scripts/wiki.ts hook <mode>` for three conveniences. Each does nothing when there is no wiki here, and every rule they enforce is also in this file or in lint.

- `guard`, before an Edit or Write: refuses to change a file in `raw/` that already exists, unless lint reports it as not yet captured, so capture can complete it. Attachments in `raw/assets/` always stay as they are. New sources can still be written. It also refuses to change an archived page that already exists in more than its "See newer" lines; `move` rewrites an archived page's links itself.
- `lint`, after an Edit or Write under the wiki: returns the lint findings in the page, index or log just changed. Fix them before moving on.
- `summary`, when a session starts, resumes or compacts: sources awaiting ingest and capture, URLs waiting to be clipped, the draft and disputed page counts, and the latest five log entries. With no wiki here, it says so.

Each hook is scoped with an `if` rule such as `Edit(docs/research/**)`. These rules do match git-ignored paths: checked in a live session on 2026-12-04. An `Edit(...)` rule doesn't match the Write tool, though, so each hook has one handler for Edit and one for Write.

### Review

Weekly, started only by the operator. `npm run wiki -- review` gathers what it settles, as JSON, and changes nothing. It leaves archived pages out and lists the draft pages, each with the unwatched ingests since the last `review` entry that lists the page; the disputed pages; every project's `goal`; and each area's last ingest or filed query, from the entries that list it under Pages (or its `date` when none does), leaving out an unwatched ingest whose source a later `review` entry's Skipped bullet names on a line saying "rejected", stale from 90 days.

- Settle each draft with the operator, one at a time: accept it, or reject it (see "Drafts and disputes").
- Settle each disputed page's Disputed lines with the operator, one at a time. Archived pages stay as they are.
- Check that every project still serves a live goal; propose archiving the rest.
- Propose archiving every area untouched for 90 days.
- Apply only the moves the operator approves, each with the wiki command's move, and append a `review` log entry last.

### Promote

Started only by the operator. Restates a finding as a committed requirement in `docs/requirements/` or a new ADR. An ADR must pass the three tests in [docs/architecture/AGENTS.md](../architecture/AGENTS.md) and starts as `proposed`.

- Promote only a settled finding: not one on a draft or archived page, nor one under a Disputed or Superseded line.
- Restate the finding with its primary source. The committed doc never links back into the wiki, so it stands alone in clones; lint reports a committed doc that does.
- Record the committed doc in the page's `promoted-to`, and offer to archive a project whose goal is now met.
- Append a `promote` log entry.

## Obsidian

The wiki is viewed in the `docs` vault ([how to set it up](../guides/how-to/set-up-obsidian-for-research.md)).

- **Web Clipper**: the research clipping template saves a clip to `raw/` as `YYYY-MM-DD-kebab-title.md`, dated the day it was clipped, with clipping front matter. A clip is still uncaptured until capture registers it. Web Clipper's output varies with the page and with its own settings, so capture fits what lands, and lint reports a property the schema refuses until capture does. Two kinds seen so far: a value Web Clipper couldn't find is written empty, such as `author:`, and capture removes it; and Web Clipper keeps one type per property name across all its templates, so `author` can arrive as a list, as its own default template types it, and capture joins it into one string.
- **Dashboard**: `dashboard.base` is a Bases view of every page (`type: wiki`), grouped by PARA folder, with a view of the draft pages and one of the disputed pages. It reads only the pages' properties and changes nothing.

## Drafts and disputes

- **Draft**: an unwatched ingest sets `status: draft` on every page it writes or changes. A watched ingest writes `current`. The operator accepts a draft by setting it to `current`, or to `disputed` when its body carries a Disputed line, in review or in Obsidian's properties panel; either counts. Rejecting a draft undoes the ingest on the pages its log entry lists, and logs the source as skipped: a page the ingest created is removed, with its index line and the links to it, and a page it changed loses what it added (its findings, Disputed and Superseded lines, links, and the source in `raw`) and gets back its earlier status. A watched ingest is never undone this way.
- **Disputed**: when a newer source contradicts a finding and neither plainly wins, keep the finding, add a dated line beneath it naming the newer source, and set the page to `disputed`:

  ```markdown
  > Disputed YYYY-MM-DD: [newer source](https://…) says …
  ```

  The review settles it with the operator: when the newer source wins, the line becomes a Superseded line; when the older finding stands, the line goes, and so does the newer source from `raw` unless the page still uses it. The page returns to `current` once no Disputed line remains.

- **Superseded finding**: when a newer source plainly replaces a finding, keep it and add a dated line beneath it:

  ```markdown
  > Superseded by [newer source](https://…) on YYYY-MM-DD: …
  ```

- **Superseded page**: when another page replaces a whole page, set it to `superseded` and link the page that replaces it.

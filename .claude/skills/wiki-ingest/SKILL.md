---
name: wiki-ingest
description: Research wiki ingest, compiling one captured source into pages, or listing the sources awaiting ingest.
argument-hint: "[source] [watch]"
---

# Ingest

Compile one captured source into pages. Every finding in the source ends up on a page, with its primary source, or under Skipped with a reason. Run one ingest at a time: the index and log are shared.

Change pages, the index and the log only with the Edit and Write tools, never with a shell redirect or heredoc, so the repo's lint hook checks each change. This holds in every step, the log entry included.

## 1. Find the wiki

List `docs/research/`. When it is missing, or holds nothing but its committed files `AGENTS.md` and `dashboard.base`, there is no wiki here (a clone, worktree or cloud session): say so, write nothing, and stop. Point the operator to the checkout that has the wiki. Never offer to start a wiki here, or to keep the material anywhere else: the wiki is local only, so one started here would be split off from the operator's.

Read `docs/research/AGENTS.md` in full. It is the authority for every step below; where this skill and the rules disagree, the rules win.

## 2. Pick the source

The arguments are `$ARGUMENTS`: the source, and `watch` when the operator asks to watch this ingest.

- **No source given**: list the queue, the links under "Sources awaiting ingest" in `docs/research/index.md`, each with the date in its file name, then stop. Ingest starts again when one is named.
- **A source given**: find it in `docs/research/raw/`. Run `npm run wiki -- lint`. Ingest only a source that counts as captured and not yet ingested: when lint names it `uncaptured-source`, capture comes first; when no `uningested-source` finding names it, it is already ingested, so say which page lists it or which log entry skipped it and stop.

Then settle whether this ingest is watched, because it decides the pages' status. Who typed the command doesn't decide it: an agent can type `/wiki-ingest` too.

- **Watched**: the operator asked to watch it, with the `watch` argument or in their own words to you. Pages it writes or changes get `status: current`.
- **Unwatched**: anything else, such as a research report landing from a background agent, an orchestrating agent running the command, or a scheduled or headless run. Every page it writes or changes gets `status: draft`.

An agent never asks to watch on its own behalf, and a scheduled or headless ingest is never watched, whatever its arguments say. When unsure, it is unwatched.

## 3. Read and sort

Read the source in full. Read the index, then search the wiki with its path named explicitly (`grep -rn term docs/research`) for each subject the source covers, and read every page that bears on it.

Sort the source as the first of these that applies:

- **no new material**: every finding is already on a page. Skip to step 6 and log the source's path under Skipped.
- **disputed**: contradicts a finding on a page;
- **update**: confirms or extends pages;
- **new**: covers only subjects no page covers yet.

Watched, discuss the takeaways with the operator now: the sort, the findings you would keep or skip, the pages you would write and change, and where each new page would be filed. Write nothing until they agree. An answer from anyone else, such as an orchestrating agent, isn't the operator's: say so and wait. Unwatched, carry on without asking.

Done when every finding in the source is placed on a page you will write or change, or listed for Skipped with a reason.

## 4. Write pages

Write and change pages, the index and the log with the Edit and Write tools only, never a shell redirect or heredoc such as `cat >` or `>>`, so the repo's lint hook checks each change as it lands.

Write a `source-summary` page for the source, plus a page of its own for each concept, entity or comparison the source adds to (extend an existing page rather than writing a second on one subject). The source-summary goes in the folder of the page it adds most to. Start each new page from `docs/templates/docs/wiki-page.md`, named in kebab-case after its title, with today in `date`.

File each new page by the rules' filing order, asking in turn:

1. **Project**: does it serve a live build objective? File it in `projects/` with that objective in `objective`, as one fixed link: the spec's GitHub issue URL, or a relative path to a requirement, an ADR or a landed spec (the rules' "Objectives"). Never progress prose. Unwatched, file a page here only when an objective already exists in the repo or on another project page.
2. **Area**: a standing domain of research with no end date? `areas/`.
3. **Resource**: reference research worth keeping? `resources/`.
4. Otherwise it is skipped, with a reason.

On every page this ingest writes or changes, apart from archived pages:

- Each finding links its **primary source**, the URL the finding comes from (for a report, the URL the report cites, not the report): `… ([source](https://…))`.
- `sources` lists those URLs, `raw` lists this source by its path relative to the page (`../raw/…`) alongside the sources already there, and the Sources section links each source in `raw`.
- Every number, date and quotation anywhere in the page's prose, the lead and Related included, appears word for word in a source the page lists in `raw`, because lint checks each one. Name a figure from a source the page doesn't cite in words instead.
- `updated` is today, and `status` is `current` or `draft` as step 2 settled, or `disputed` where step 5 marks a contradiction. Unwatched, `draft` wins even over `disputed`; the Disputed line in the body tells the review to accept the page as `disputed`, not `current`. A page that was already a `draft` stays one, so an earlier unwatched ingest still gets its review.

Done when every finding from step 3 is on a page with its primary source.

## 5. Link and mark

**Links in both directions.** Each page this ingest writes links, under Related, every page the source confirms, contradicts or extends, and each of those links back, apart from archived pages. Links are relative to the page holding them.

**Contradictions.** Keep the contradicted finding exactly as it is and add a line beneath it, dated today, whose link names the newer primary source:

- the newer source plainly replaces it, because it says the old finding is out of date or is a later version from the same author: `> Superseded by [newer source](https://…) on YYYY-MM-DD: …`;
- neither plainly wins: `> Disputed YYYY-MM-DD: [newer source](https://…) says …`, and the page's status becomes `disputed` (`draft` when unwatched).

Add this source to the page's `raw` and the newer URL to its `sources`, so lint can check the line.

**Archived pages** the source overtakes stay as they are apart from one line beneath their title, linking the live page that now carries their subject: `See newer: [Title](../folder/page.md)`. Their front matter, status and findings stay untouched.

Done when every related page links back, every overtaken archived page links its newer page, and every contradiction carries its marker.

## 6. Index and log

In `docs/research/index.md`, take the source's line out of "Sources awaiting ingest", and add each new page's line under its folder's section in the form `- [Title](folder/page.md): One-sentence summary. (kind)`. Refresh the summary of any changed page whose lead changed.

Append an `ingest` log entry to `docs/research/log.md`, last, opening its body with the sort and whether it was watched, as `Watched by the operator.` or `Unwatched, so its pages are drafts.`:

```markdown
## [YYYY-MM-DD] ingest | Source title

Sorted as update. Unwatched, so its pages are drafts.

- **Source**: [Source title](raw/YYYY-MM-DD-kebab-title.md)
- **Pages**: [Page](areas/page.md) (new), [Other page](resources/other.md) (updated)
- **Skipped**: the vendor pricing table, out of scope for any objective
```

List every page this ingest wrote or changed under Pages, archived pages given a "See newer" line included, because rejecting a draft undoes the ingest from this list. Leave out Skipped when nothing was skipped; a source with no new material has only Source and Skipped, naming its path.

## 7. Check

Run `npm run wiki -- lint`. Fix every finding that names a file this ingest wrote or changed, the index and log included, and run it again. Findings that were there before the ingest are not this ingest's to fix.

Done when lint reports nothing on those files. Report the sort, the pages written and changed with their status, and what was skipped. Unwatched, say the pages are drafts awaiting the operator's review.

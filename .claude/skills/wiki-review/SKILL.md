---
name: wiki-review
description: Research wiki review, the weekly pass that settles drafts and disputed pages and archives the projects and areas that are no longer active.
disable-model-invocation: true
---

# Review

The weekly review: settle every draft and disputed page with the operator, one at a time, then check that the PARA folders still reflect what is active and make the moves the operator approves. Only the operator starts a review and answers its questions. An agent that starts one, or receives one of its questions, such as an orchestrator, says it isn't the operator and stops: every draft, dispute and move stays open, and the review writes nothing, not even a log entry. A review the operator runs ends with a `review` log entry.

Change pages, the index and the log only with the Edit and Write tools, never with a shell redirect or heredoc, so the repo's lint hook checks each change. This holds in every step, the log entry included. Only `wiki move`, and a rejection deleting a page its ingest made, change them otherwise.

## 1. Find the wiki

List `docs/research/`. When it is missing, or holds nothing but its committed files `AGENTS.md` and `dashboard.base`, there is no wiki here (a clone, worktree or cloud session): say so, write nothing, and stop. Point the operator to the checkout that has the wiki. Never offer to start a wiki here, or to keep the material anywhere else: the wiki is local only, so one started here would be split off from the operator's.

Read `docs/research/AGENTS.md` in full. It is the authority for every step below; where this skill and the rules disagree, the rules win.

## 2. Gather

Run `npm run wiki -- review`. It changes nothing and leaves archived pages out, because they are point-in-time records. It prints JSON:

- `drafts`: each draft page, whether its body carries a Disputed line (`disputedLine`), and `undoableIngests`, the unwatched ingest log entries since the last review entry that lists the page. It reads an entry as unwatched from its opening line, in the current wording (`Unwatched, so its pages are drafts.`) or the older one (`Started by the model, so its pages are drafts.`). Those are the ingests a rejection undoes.
- `disputed`: each page whose status is `disputed`.
- `projects`: each project and its `objective`, one fixed link: a spec's GitHub issue URL, or a relative path to a requirement, an ADR or a landed spec (the rules' "Objectives").
- `areas`: each area and its `touch`: `{ "by": "entry", "heading", "date" }` for the last ingest or filed query that lists it under Pages; or, when no entry does, `{ "by": "page-date", "date" }` from its own `date`; or `{ "by": "nothing" }` when it has neither. Then `days` since, and `stale` from 90 days. An ingest a review rejected doesn't count, once that review's entry names its source as rejected under Skipped. An area touched by nothing is `stale`, with `days` null.

A page the operator already set to `current` or `disputed` in Obsidian's properties panel is accepted: it isn't a draft any more, so it isn't listed, and the review never questions it.

Run `npm run wiki -- lint` too, and note its findings, so step 7 can tell the review's own findings from those already there.

Tell the operator how many drafts, disputed pages, projects and stale areas there are.

## 3. Drafts

Group the drafts by the ingest that made them, oldest first; a draft with several `undoableIngests` goes with its oldest. Within a group, take the drafts one at a time, in the order the review listed them. For each, show the page, what each of its `undoableIngests` changed on it (read the entry's Source and the page), and ask: accept or reject?

- **Accept**: set `status` to `current`, or to `disputed` when `disputedLine` is true, and `updated` to today. Change nothing else.
- **Reject**: rejecting a draft undoes its ingest on every page that ingest's log entry lists, not just this one. Before acting, name those other pages and say each is reverted with it, an already accepted one included. When `undoableIngests` lists more than one entry, the earlier ones may have been accepted in Obsidian since: ask which to undo. When it lists none, nothing can be undone from the log; ask the operator to accept the page or say what to take out.

  Undo each chosen ingest by the rules' "Drafts and disputes", working from its log entry:

  - Read the source the entry names, and every page it lists.
  - A page listed `(new)`: first take its index line and every link to it out of other pages, and in earlier log entries replace each link to it with its path in code, such as `` `areas/page.md` ``, changing nothing else there. Then delete the page, last, so no edit along the way leaves a broken link. When a later ingest that isn't being undone also lists the page, keep it and treat it as `(updated)`.
  - A page listed `(updated)`: take out everything the ingest added and nothing else. That means the findings that came from this source, the Disputed and Superseded lines it added, the Related links it added, the source in `raw`, the URLs in `sources` that only its findings used, and a "See newer" line it gave an archived page. Restore the lead and any finding it reworded to how the source's other pages and the log show it was. When the page was a draft before this ingest, from an ingest that still stands, it stays a draft; otherwise set it to `current`, or to `disputed` when a Disputed line remains. Set `updated` to today.
  - When the wiki folder is a git repo of its own, its history shows each page before the ingest; use it to check the restore. It is one only when `git -C docs/research rev-parse --show-toplevel` prints the wiki folder itself: inside the product's repo the command prints the repo's root, and the wiki has no history there.
  - Refresh the index summary of any page whose lead changed. The source stays out of "Sources awaiting ingest": step 6 names it under Skipped.

  A page the rejection reverts is settled; don't ask about it again.

Done when no page is `draft`.

## 4. Disputed pages

Run `npm run wiki -- review` again: accepting drafts can add disputed pages. Take each disputed page one at a time. Show each Disputed line with the finding above it, and the sources on both sides, and ask how it settles:

- **The newer source wins**: rewrite the Disputed line as a Superseded line dated today, with the same link, restating the newer finding after the colon:

  ```markdown
  > Disputed 2026-12-01: [Gamma docs](https://example.com/gamma2) says the parser is lenient.
  > Superseded by [Gamma docs](https://example.com/gamma2) on 2026-12-04: the parser is lenient.
  ```
- **The older finding stands**: remove the Disputed line. Take the newer source out of `raw`, and its URL out of `sources`, unless something else on the page still uses them. When no page lists that source in `raw` any more, step 6 names it under Skipped, so it still counts as ingested.
- **Still open**: leave it as it is.

When no Disputed line remains on the page, set `status` to `current`. Set `updated` to today on every page you changed, and refresh its index summary when that mentions the dispute or the page's lead changed.

Done when every Disputed line is settled or left open.

## 5. Moves

**Projects.** For each project, check that its objective is still live, and say what you found:

- A requirement or ADR: read its `status`. Superseded, deprecated or rejected means the objective was dropped. Accepted or done, with the project's findings recorded in its `promoted-to`, means the objective is met.
- A landed spec: its spec has closed, so the objective is met.
- An issue: run `gh api repos/<owner>/<repo>/issues/<number> --jq '{state, state_reason}'`, with the repository the objective names, or `{owner}/{repo}` for this repo's own. Closed as `completed` means met; closed as `not_planned` means dropped.
- No `objective`, one that isn't such a link, or one you can't resolve: ask the operator whether the objective is live.

Propose archiving each project whose objective is met or dropped.

**Areas.** Propose archiving each area that `areas` marks `stale`, naming the `heading` of its `touch` entry (or, when `touch` is by `page-date` or `nothing`, "no ingest or query since it was written") and its `days`. The operator decides; an area they keep stays.

Show every proposal, and the reason for it, together. Approving a proposal, even in words such as "archive it", never counts as agreeing to its dry run. For each one the operator approves:

1. Run `npm run wiki -- move <page> archives`. Show the dry run, saying what the move would change: the page's new path, and each file and link it rewrites. Ask the operator to agree, and end your turn.
2. Run it again with `--apply` only when the operator agrees in a later message, after seeing that dry run. When they agree to a dry run already shown, apply it without running the dry run again. It moves the page, rewrites its links, sets `archived`, updates the index and appends a `move` log entry.

Run moves one at a time. Make only the moves the operator approved, and only with `wiki move`, never by hand. When the operator asks to move a page anywhere else, such as back out of the archive, use the same command with that folder, and add an `objective` by hand to a page moved into `projects`, as one fixed link (the rules' "Objectives").

Done when every proposal is applied or declined.

## 6. Log

Append a `review` log entry to `docs/research/log.md` with the Edit tool, last, after any `move` entries, titled `Weekly review`, in the rules' Log form:

```markdown
## [YYYY-MM-DD] review | Weekly review

Accepted 2, rejected 1, disputes settled 1 of 2, moved 2.

- **Pages**: [Page](areas/page.md) (updated), `resources/rejected.md` (removed), [Index](index.md) (updated), [Old project](archives/old-project.md) (updated)
- **Skipped**:
  - [Source title](raw/YYYY-MM-DD-kebab-title.md), rejected in review
  - [Other source](raw/YYYY-MM-DD-other.md), its dispute settled for the older finding
```

- The opening line counts the drafts accepted and rejected, the Disputed lines settled out of those shown, and the moves applied.
- **Pages** lists every page the review changed, at its path now, each `(updated)`: every draft settled, every page a rejection reverted, every disputed page settled, the index when it changed, and every page moved. List each page a rejection removed in code, not as a link, because lint checks the log's links, followed by `(removed)`. Leave it out when nothing changed.
- **Skipped** names, with a link, each source whose ingest a rejection undid, with the reason `rejected in review`, and each source a settled dispute left on no page, with a reason that doesn't use the word "rejected", such as `its dispute settled for the older finding`. With more than one, give each its own sub-bullet. A source named here counts as ingested, so it never returns to the queue; the review command reads the word "rejected" on its line to stop counting the ingest as touching an area. Until this entry is written, lint reports a rejected source as not captured; that is expected. Leave it out when nothing was skipped.

## 7. Check

Run `npm run wiki -- lint`. Fix every finding that names a file the review changed, the index and log included, and run it again. Findings that were there before the review are not the review's to fix.

Done when lint reports nothing new. Report what was accepted, rejected, settled and moved, and what was left open.

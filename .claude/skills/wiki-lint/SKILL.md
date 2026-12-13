---
name: wiki-lint
description: Research wiki lint, health-checking the whole wiki with the deterministic script and then judgement checks, and logging what is still open.
---

# Lint

Health-check the whole wiki in two passes: the script, whose findings are the source of truth for everything mechanical, then judgement checks that no script can make. Any researcher, the operator or an agent, may start a lint. It ends with a `lint` log entry listing everything still open.

Only the operator agrees to a fix by hand. When an agent started this lint, or asks for it on someone's behalf, it is **agent-started**: run both passes, let `--fix` make its safe fixes, ask nothing, change nothing else, and log every other finding, judgement findings included, under Open. An agent that receives one of this skill's questions says it isn't the operator and doesn't answer; treat that finding as not agreed and leave it open.

Change pages, the index and the log only with the Edit and Write tools, never with a shell redirect or heredoc, so the repo's lint hook checks each change. This holds in every step, the log entry included. Only `npm run wiki -- lint --fix` changes them otherwise.

## 1. Find the wiki

List `docs/research/`. When it is missing, or holds nothing but its committed files `AGENTS.md` and `dashboard.base`, there is no wiki here (a clone, worktree or cloud session): say so, write nothing, and stop. Point the operator to the checkout that has the wiki. Never offer to start a wiki here, or to keep the material anywhere else: the wiki is local only, so one started here would be split off from the operator's.

Read `docs/research/AGENTS.md` in full. It is the authority for every step below; where this skill and the rules disagree, the rules win.

## 2. Script pass

Run `npm run wiki -- lint --fix`. It applies the safe fixes (missing index lines, broken links with exactly one match) and prints JSON with `fixed` and `findings`.

The script decides every mechanical finding: front matter, links and anchors, folder rules, orphans, the index, the queue of sources, log headings and grounding. Don't judge these by reading the files, don't drop a finding because a page looks right, and don't add a mechanical finding the script didn't report. Keep both lists as printed, for the log in step 5.

When `findings` is empty, say so and carry on.

Otherwise show the operator the remaining findings, grouped by rule, and say how you would fix each one by hand (agent-started, skip to step 3 and leave them all open):

- A missing `objective`, or a `front-matter` finding on one: one fixed link to the build outcome the project serves, a spec's GitHub issue URL or a relative path to a requirement, an ADR or a landed spec (the rules' "Objectives"). Replace prose with the link it names, such as the issue it mentions; never describe progress. A missing `archived`: the date the page moved to the archive, from its `move` log entry.
- A `grounding` finding: rewrite the figure or quotation to what the cited source says, word for word, or name it in words when no cited source holds it.
- Any finding on a file in `raw/`, `front-matter` included, and every `uncaptured-source` and `uningested-source`: a job for capture or ingest, never a fix by hand. Leave it open and offer to run that skill.
- A `log-heading` finding on an earlier entry: leave it open, because earlier entries never change.

Fix only what the operator agrees to, with the Edit and Write tools only, never a shell redirect or heredoc, so the repo's lint hook checks each change, then run `npm run wiki -- lint` again. Its `findings` are now what remains. Never edit a source or an earlier log entry.

Done when the operator has settled every finding, or, agent-started, `--fix` has run, and the last run's `findings` are the open list.

## 3. Judgement pass

Read `docs/research/index.md`, then every page it lists and every page the script reported as missing from the index. Read the sources a page lists in `raw` wherever a check below needs them. Look for:

- **Contradictions**: two pages state findings that can't both be true, or a page states something the rules contradict. Name both pages and both findings.
- **Unsupported claims**: a finding the sources its page lists don't say. Grounding checks only numbers, dates and quotations, so prose claims get past the script.
- **Superseded claims**: a finding a newer source has overtaken, where the page carries no Superseded or Disputed line beneath it. Compare the dates of the sources a page cites with the dates of the sources other pages cite on the same subject. Name the page, the finding and the newer source.
- **Missing pages**: a concept or entity that findings on two or more pages rest on, with no page of its own. A name mentioned in passing doesn't count. Name it and the pages that rest on it.
- **Gaps**: data a page needs but no source gives, open questions the pages raise, and gaps logged by earlier `query` entries that no page has filled since. Phrase each as a question worth researching next.

Pages that are `draft` count like any other; say a finding involves a draft. Archived pages count only as evidence: they are not expected to keep up.

Done when every page has been read and every judgement finding names the pages it rests on.

## 4. Settle with the operator

Agent-started, skip this step: every judgement finding stays open for step 5.

Show the judgement findings to the operator, one group at a time. For each, say what you would do:

- **Contradiction or superseded claim, both sides backed by sources**: mark the older finding by the rules' "Drafts and disputes", with the Superseded or Disputed line dated today (and a `disputed` status where neither plainly wins), adding the newer source to the page's `raw` and `sources` so lint can check the line, and setting `updated` to today.
- **Unsupported claim, or a contradiction where one side has no source behind it**: reword the finding to what its sources say, or take it out.
- **Missing page or gap**: leave it open for a future research and ingest.

Act only on what the operator agrees to, by the rules, and run `npm run wiki -- lint` again when you changed anything.

A lint never writes a new page from memory. Every new finding comes in through a source, so a missing page or a gap stays open until research fills it; offer to start that research.

Done when every judgement finding is settled or left open.

## 5. Log

Append a `lint` log entry to `docs/research/log.md`, titled `Whole wiki`, in the rules' Log form:

```markdown
## [YYYY-MM-DD] lint | Whole wiki

Fixed 2, open 3.

- **Pages**: [Index](index.md) (updated), [Page](areas/page.md) (updated)
- **Open**:
  - `grounding` in [Page](areas/page.md): "2 June 2017" is in no source it lists
  - Contradiction: [Page](areas/page.md) and [Other](resources/other.md) disagree on the default slug rule
  - Gap: how does Obsidian slug headings with emoji?
```

- The opening line counts findings: those fixed, by the script or by hand, judgement findings settled included, and those still open.
- **Pages** lists every page, the index included, that the safe fixes or your agreed fixes changed. Leave it out when nothing changed.
- **Open** lists every finding still open, one sub-bullet each: the script's by rule and file, then the judgement findings. Name a link that is broken, or a file that is missing, in code rather than as a link, because lint checks the log's links too. Leave it out when nothing is.

Never put an open finding under a **Skipped** bullet: lint reads a source named there as skipped, and the queue would lose it.

## 6. Check

Run `npm run wiki -- lint`. Done when no finding names the log, and every other finding is one the entry's Open list names. Report what was fixed, what is open, and the research the gaps suggest.

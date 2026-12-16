---
type: feature
status: current
date: 2026-12-08
tags: [feature, research]
entry-points:
  - .claude/skills/wiki-capture/SKILL.md
  - .claude/skills/wiki-ingest/SKILL.md
  - .claude/skills/wiki-filing/SKILL.md
  - .claude/settings.json SessionStart node scripts/wiki.ts hook summary
tests:
  - file: tests/wiki-capture-skill.test.ts
    name: "a URL is captured as a clipping of the page's text, fetched unprocessed, with its url"
  - file: tests/wiki-capture-skill.test.ts
    name: "pasted text is written as given, asking where it came from when nobody said"
  - file: tests/wiki-capture-skill.test.ts
    name: "capture appends a source entry linking the source to the log"
  - file: tests/wiki-ingest-skill.test.ts
    name: "ingest starts on a named source, or lists the queue when given none"
  - file: tests/wiki-ingest-skill.test.ts
    name: "an unwatched ingest marks every page it writes or changes as a draft"
  - file: tests/wiki-ingest-skill.test.ts
    name: "ingest updates every related page with links in both directions"
  - file: tests/wiki-ingest-skill.test.ts
    name: "ingest calls the filing core to place each new page, and files no unwatched project without an objective"
  - file: tests/wiki-hook.test.ts
    name: "reports sources awaiting ingest, draft and disputed counts and the last five log headings"
  - file: tests/wiki-obsidian.test.ts
    name: "a clip lands in the sources folder under a dated kebab-case name"
---

# Capture and ingest research

## What you get

Research you can find again. A report, a web page or pasted text becomes a source that never changes, and its findings become pages in the research wiki, each linked to its primary source.

## How to use it

1. Give the agent a report, a URL or some text and ask it to capture it, or run `/wiki-capture`. To clip a page from your browser, [set up Obsidian](../../how-to/set-up-obsidian-for-research.md) first.
2. Run `/wiki-ingest` with the source's name. Add `watch` to agree the takeaways before anything is written. With no source, it lists those awaiting ingest.

Each session opens with a summary of the wiki, from a `SessionStart` hook, so you can see what still needs ingesting. It also names the wiki's skills, to use for any work in it.

Both skills check their work with `npm run wiki -- lint`, which belongs to [Keep the wiki sound](keep-the-wiki-sound.md). Each skill says what it writes. Ingest settles the folder of each new page by calling `wiki-filing`, a core skill hidden from the menu that holds the PARA filing order and the form of a project's `objective`. It marks a finding a newer source contradicts by calling `wiki-markers`, the core that holds the Disputed and Superseded lines.

## What you should see

- **After a capture**: a dated file in `docs/research/raw/`, a line under "Sources awaiting ingest" in the index, and a `source` entry in the log. A page whose full text can't be fetched is logged as waiting for you to clip it.
- **After an ingest**: new or updated pages, with their index lines, and an `ingest` entry in the log. If you watched it, its pages are `current`, or `disputed` where sources contradict each other, and a page that was already a draft stays one. Otherwise they are all `draft`, until you [review them](review-and-refile-the-wiki.md).
- **In a clone or worktree**: a message that there is no research wiki, because its content exists only in the checkout that made it.

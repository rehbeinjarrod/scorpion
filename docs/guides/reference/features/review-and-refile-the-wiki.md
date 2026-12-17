---
type: feature
status: current
date: 2026-12-08
tags: [feature, research]
entry-points:
  - .claude/skills/wiki-review/SKILL.md
  - npm run wiki -- review
  - npm run wiki -- move
tests:
  - file: tests/wiki-review.test.ts
    name: "lists drafts with the unwatched ingests since their last review, in the older wording"
  - file: tests/wiki-review.test.ts
    name: "lists every project with its objective"
  - file: tests/wiki-review.test.ts
    name: "dates each area by its last ingest or filed query, stale from 90 days"
  - file: tests/wiki-move.test.ts
    name: "lists every file and link that would change, and changes nothing"
  - file: tests/wiki-move.test.ts
    name: "moves a page into the archive, rewriting links in place, and lint stays clean"
  - file: tests/wiki-properties.test.ts
    name: "moving a page there and back restores it and the links to it, and it really moves in between"
  - file: tests/wiki-review-skill.test.ts
    name: "rejecting a draft undoes its ingest from the log entry, on every page the entry lists"
  - file: tests/wiki-review-skill.test.ts
    name: "review settles a dispute for the newer source with a Superseded line written by the markers core"
  - file: tests/wiki-skills.test.ts
    name: "wiki-review sets disable-model-invocation: true"
---

# Review and refile the wiki

## What you get

A wiki that shows what you have agreed to and what is still active. Drafts and disputes are settled, and finished projects and quiet areas are archived with their links intact.

## How to use it

Run `/wiki-review` weekly. Only the operator can start it. It takes drafts and disputed pages one at a time, then proposes moves for you to approve.

You can also run its two commands yourself:

- `npm run wiki -- review` lists what a review would settle, and changes nothing.
- `npm run wiki -- move <page> <folder>` shows what moving a page would change. Add `--apply` to move it.

The review also runs `npm run wiki -- lint`, from [Keep the wiki sound](keep-the-wiki-sound.md).

## What you should see

- **From the skill**: a question for each draft, dispute and move, then a `review` entry in the log. Rejecting a draft undoes its ingest on every page that ingest changed.
- **From `review`**: JSON lists of drafts, disputed pages, projects with their objectives, and areas, marked stale after 90 days without an ingest or filed query.
- **From `move`**: JSON naming each file and link that changes. After `--apply`, the page is in its new folder and links to it still work.

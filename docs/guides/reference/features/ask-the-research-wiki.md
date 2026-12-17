---
type: feature
status: current
date: 2026-12-08
tags: [feature, research]
entry-points:
  - .claude/skills/wiki-query/SKILL.md
tests:
  - file: tests/wiki-query-skill.test.ts
    name: "a query reads the index, then searches with the folder named, then reads pages"
  - file: tests/wiki-query-skill.test.ts
    name: "every answer links the pages it used"
  - file: tests/wiki-query-skill.test.ts
    name: "a combining answer is filed as an answer page only with the operator's agreement"
  - file: tests/wiki-query-skill.test.ts
    name: "a query logs only when it files a page or finds nothing"
  - file: tests/wiki-query-skill.test.ts
    name: "query calls the filing core to place an answer page, and states the index and log forms itself"
---

# Ask the research wiki

## What you get

An answer from research you already have, with a link to every page behind it.

## How to use it

Ask the agent a question the wiki might cover, or run `/wiki-query` with the question. When the answer combines several pages, it offers to file the answer as a page of its own. It files one only if you agree.

When a query writes anything, it checks it with `npm run wiki -- lint`, from [Keep the wiki sound](keep-the-wiki-sound.md).

## What you should see

- **An answer**: links to the pages it used, and a note where one is a draft, disputed or superseded.
- **A gap**: when nothing in the wiki bears on the question, the answer says so and the log gets a `query` entry. [Capture and ingest research](capture-and-ingest-research.md) to fill it.

---
type: feature
status: current
date: 2026-12-08
tags: [feature, research]
entry-points:
  - .claude/skills/wiki-promote/SKILL.md
  - .claude/skills/write-adr/SKILL.md
  - .claude/skills/write-requirement/SKILL.md
tests:
  - file: tests/wiki-promote-skill.test.ts
    name: "the operator chooses between a requirement and a new ADR"
  - file: tests/wiki-promote-skill.test.ts
    name: "a promote drafts a new requirement, an existing requirement or a new ADR in its committed place"
  - file: tests/wiki-promote-skill.test.ts
    name: "a promoted requirement's draft lists every default it applied, unchosen, for the operator to confirm"
  - file: tests/wiki-promote-skill.test.ts
    name: "a promote supersedes an approved requirement instead of editing it, and stops on a final one"
  - file: tests/wiki-promote-skill.test.ts
    name: "a promoted ADR must pass the three ADR tests, and any fail means no ADR"
  - file: tests/wiki-promote-skill.test.ts
    name: "write-adr is a core: model-invocable and hidden from the operator's menu"
  - file: tests/wiki-promote-skill.test.ts
    name: "write-requirement is a core: model-invocable and hidden from the operator's menu"
  - file: tests/wiki-promote.test.ts
    name: "a committed doc citing the primary source, a promoted-to page and a promote entry pass"
  - file: tests/wiki-promote.test.ts
    name: "a committed doc that links back into the wiki is reported"
  - file: tests/wiki-skills.test.ts
    name: "wiki-promote sets disable-model-invocation: true"
---

# Promote a finding

## What you get

A research finding the build can use. It is restated, with its primary source, in a requirement or an ADR that makes sense without the wiki.

## How to use it

Run `/wiki-promote` and name the finding or its page. Only the operator can start it. Choose a requirement or a new ADR, then agree to the draft before it is written.

The finding must be settled, so [review the wiki](review-and-refile-the-wiki.md) first if its page is a draft or the finding is disputed. The promote checks its work with `npm run wiki -- lint`, from [Keep the wiki sound](keep-the-wiki-sound.md).

To write an ADR or a requirement, in a promote or not, there is nothing to run. The session calls `write-adr` or `write-requirement`, core skills hidden from the menu. `write-adr` holds the three tests a decision must pass to earn an ADR, and how one is written. `write-requirement` holds a requirement's and a business rule's form, classification and lifecycle.

## What you should see

- **The committed doc**: a numbered requirement record in `docs/requirements/`, new, updated while a draft, or superseding an approved one, or a `proposed` ADR in `docs/architecture/decisions/`. It cites the primary source and never links into the wiki.
- **The defaults**: under a new requirement's draft, each classification the promote assumed, for you to confirm or change before it is written.
- **The wiki page**: the doc's path in its `promoted-to`, and a `promote` entry in the log.
- **A finished project**: an offer to archive it when the promote meets its objective.

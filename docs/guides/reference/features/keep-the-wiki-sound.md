---
type: feature
status: current
date: 2026-12-08
tags: [feature, research]
entry-points:
  - .claude/skills/wiki-lint/SKILL.md
  - .claude/skills/wiki-guard/SKILL.md
  - .claude/skills/wiki-markers/SKILL.md
  - npm run wiki -- lint
  - npm run wiki -- hook
  - .claude/settings.json PreToolUse node scripts/wiki.ts hook guard
  - .claude/settings.json PostToolUse node scripts/wiki.ts hook lint
tests:
  - file: tests/wiki-lint.test.ts
    name: "a wiki whose pages and sources all match their schemas has no findings"
  - file: tests/wiki-lint.test.ts
    name: "reports only the named file's findings, and exits 1 when it has any"
  - file: tests/wiki-links.test.ts
    name: "a link to a missing file is reported with its line, and the exit is non-zero"
  - file: tests/wiki-grounding.test.ts
    name: "reports a number that appears in none of the page's sources"
  - file: tests/wiki-structure.test.ts
    name: "adds missing index lines under the page's folder and repairs links with exactly one match"
  - file: tests/wiki-properties.test.ts
    name: "lint --fix twice gives the same files as once, and the fixable findings are gone"
  - file: tests/wiki-hook.test.ts
    name: "denies an edit to a captured source"
  - file: tests/wiki-hook.test.ts
    name: "denies an Edit to an archived page's findings"
  - file: tests/wiki-hook.test.ts
    name: "returns the edited page's findings to Claude"
  - file: tests/wiki-lint-skill.test.ts
    name: "the judgement pass looks for contradictions, unsupported and superseded claims, missing pages and gaps"
  - file: tests/wiki-lint-skill.test.ts
    name: "judgement findings change pages only as the operator agrees"
  - file: tests/wiki-skills.test.ts
    name: "every wiki skill's first step calls the guard core, which stops when the research wiki folder is missing"
---

# Keep the wiki sound

## What you get

A wiki you can trust: links work, every page is indexed, and each number, date and quotation appears in a source. Captured sources and archived pages stay as they were.

## How to use it

- **Whole wiki, with judgement**: run `/wiki-lint`. It runs the script, then looks for contradictions, unsupported claims and gaps, and asks before fixing any by hand.
- **Script only**: run `npm run wiki -- lint`, with a file to see only its findings. Add `--fix` to add missing index lines and repair links that have one match.
- **Before any wiki skill works**: nothing to run. Every wiki skill first calls `wiki-guard`, a core skill hidden from the menu. It stops when there is no wiki here, leaves the operator's questions to the operator, and has the wiki changed only with Edit and Write, so the hooks see each change.
- **When a newer source bears on a finding**: nothing to run. A wiki skill that marks a finding disputed or superseded, as `/wiki-lint` does once you agree, calls `wiki-markers`, another core skill hidden from the menu, for the line to write beneath it.
- **While an agent edits**: nothing to run. Claude Code hooks call `npm run wiki -- hook`, with `guard` before an edit and `lint` after it. The same command's `summary` mode opens each session, for [Capture and ingest research](capture-and-ingest-research.md).

## What you should see

- **From the script**: JSON `findings`, each with its rule and file, and exit 1 when there are any. With `--fix`, also what it `fixed`.
- **From the skill**: findings to agree to or leave, then a `lint` entry in the log listing what is still open.
- **From the hooks**: an edit to a captured source or an archived page's findings is refused, and findings in an edited page go back to the agent.

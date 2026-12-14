---
type: requirement
id: REQ-0002
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Research is compiled into linked pages that never silently lose a finding

## Need

The operator needs each captured source compiled into linked pages, with every finding carried over or its loss reported.

## Rationale

Research read only as raw sources has to be re-read every time. Compiling it saves that, but only if no finding is dropped on the way without anyone knowing.

## Acceptance criteria

- [ ] Each ingested source has pages that cite it.
- [ ] A finding on a page that its cited source doesn't support is reported.
- [ ] Pages link to each other and to their sources, and a broken link is reported.

## Sources

- [`wiki-ingest` skill](https://github.com/rehbeinjarrod/scorpion/issues/10): compiling a source into pages.
- [Lint: grounding check against sources](https://github.com/rehbeinjarrod/scorpion/issues/6): findings checked against their source.
- [Lint: relative links, anchors that work on GitHub and Obsidian, no links into the wiki](https://github.com/rehbeinjarrod/scorpion/issues/4)
- The LLM wiki pattern keeps raw sources apart from the compiled wiki, and runs ingest, query and lint over it ([Karpathy, LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)).

---
type: requirement
id: REQ-0001
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Every source enters research through a recorded capture

## Need

The operator needs every source the research draws on to enter it through a recorded capture, so that nothing reaches the compiled research that was never registered as a source.

## Rationale

Research is only trustworthy when each claim traces to a source someone captured. A page built from an unregistered source cites nothing that can be checked.

## Acceptance criteria

- [ ] A source that was never captured cannot be ingested, and the attempt says why.
- [ ] Every captured source is recorded with where it came from and when.
- [ ] A write that would put a source in place without capture is refused.

## Sources

- [`wiki-capture` and `wiki-query` skills](https://github.com/rehbeinjarrod/scorpion/issues/9): capture as the only way in.
- [Repo hooks: source guard, page lint, session-start summary](https://github.com/rehbeinjarrod/scorpion/issues/8): the guard on raw sources.
- The LLM wiki pattern keeps raw sources apart from the compiled wiki, and runs ingest, query and lint over it ([Karpathy, LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)).

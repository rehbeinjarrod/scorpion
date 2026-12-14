---
type: requirement
id: REQ-0006
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# The wiki's health is checked mechanically and by judgement

## Need

The operator needs the research wiki's health checked: what a program can judge, by a deterministic check, and the rest by an agent's judgement.

## Rationale

A wiki written by agents drifts: links break, pages contradict each other, sources go unused. Without regular checks the drift is found only when it misleads someone.

## Acceptance criteria

- [ ] A deterministic check reports structural problems, and fixes the safe ones on request.
- [ ] A judgement pass reports contradictions, gaps and stale claims.
- [ ] What a health check leaves open is logged.

## Sources

- [Lint: wiki structure checks and safe fixes](https://github.com/rehbeinjarrod/scorpion/issues/5)
- [Lint: grounding check against sources](https://github.com/rehbeinjarrod/scorpion/issues/6)
- [`wiki-lint` skill](https://github.com/rehbeinjarrod/scorpion/issues/11)
- [Pin the research wiki lint skill's judgement-pass rules with a test](https://github.com/rehbeinjarrod/scorpion/issues/98)
- The LLM wiki pattern keeps raw sources apart from the compiled wiki, and runs ingest, query and lint over it ([Karpathy, LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)).

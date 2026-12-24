---
type: requirement
id: REQ-0011
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Every story's pinning is recorded and proven mechanically

## Need

The operator needs each story of a built spec recorded with what pins it, and that pinning proven by a check rather than asserted.

## Rationale

A story nothing pins can regress without notice. A record that only claims a test pins a story is no better until something proves the test fails when the story breaks.

## Acceptance criteria

- [ ] Each built spec has a record giving every story's class and what pins it.
- [ ] A check proves each pinned story's tests fail when its behaviour is removed.
- [ ] A story pinned by judgement names the eval case that covers it.
- [ ] A story a later spec replaced is recorded with the spec that replaced it, and needs nothing to pin it.
- [ ] When a change touches what pins a built spec's story, that story's pinning is proven again, and judged again where the proof can't settle it, and it stays pinned.

## Sources

- [The test/eval decision rule and the story ledger's form](https://github.com/rehbeinjarrod/scorpion/issues/73)
- [Ledger schema and the specs check command](https://github.com/rehbeinjarrod/scorpion/issues/83)
- [Prove a ledger's rows are pinned with specs pinned](https://github.com/rehbeinjarrod/scorpion/issues/217)
- [What the composable-skill standard adds](https://github.com/rehbeinjarrod/scorpion/issues/469)
- Mutation testing changes the code and runs the tests; a mutant that survives shows code the tests don't cover ([Stryker Mutator](https://stryker-mutator.io/docs/)).

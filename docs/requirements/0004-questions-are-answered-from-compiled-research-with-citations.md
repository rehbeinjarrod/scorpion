---
type: requirement
id: REQ-0004
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Questions are answered from compiled research, with citations

## Need

The operator and agents need questions answered from the compiled research, with a citation for every claim in the answer.

## Rationale

An answer from memory or the open web can't be checked against what the research holds. Citing the pages used lets the reader verify each claim.

## Acceptance criteria

- [ ] An answer names the page behind each of its claims.
- [ ] An answer says when the research holds nothing on the question.
- [ ] An answer drawn from the research changes nothing in it.

## Sources

- [`wiki-capture` and `wiki-query` skills](https://github.com/rehbeinjarrod/scorpion/issues/9)
- [Pin the research wiki's query rules with tests](https://github.com/rehbeinjarrod/scorpion/issues/97)
- The LLM wiki pattern keeps raw sources apart from the compiled wiki, and runs ingest, query and lint over it ([Karpathy, LLM Wiki](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f)).

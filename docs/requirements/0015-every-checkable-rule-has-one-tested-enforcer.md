---
type: requirement
id: REQ-0015
level: solution
category: non-functional
quality: maintainability
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Every checkable rule has one tested enforcer

## Need

The operator needs every rule a program could check held by one enforcer, with a test that proves it fails on a violation.

## Rationale

A rule held only in prose is followed only when someone remembers it. An enforcer with no test can break silently; two enforcers for one rule drift apart.

## Acceptance criteria

- [ ] Each enforced rule is listed with its enforcer and the tests that prove it.
- [ ] Each listed test fails when its rule is broken.
- [ ] A rule a program could check is not left to prose alone.

## Sources

- [Slice 3: which conventions become lint rules](https://github.com/rehbeinjarrod/scorpion/issues/162)
- [List every convention with its enforcer](https://github.com/rehbeinjarrod/scorpion/issues/201)
- [List only enforced rules in the conventions table](https://github.com/rehbeinjarrod/scorpion/issues/293)

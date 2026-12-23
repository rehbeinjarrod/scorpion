---
type: spec
status: built
date: 2026-12-05
issue: "https://github.com/rehbeinjarrod/scorpion/issues/9"
requirements:
  - ../requirements/0001-a-broken-link-is-reported.md
tags: [spec, links]
---

# Link checker reports self-links

## Problem Statement

Only a rule for writing requirements keeps a requirement from linking to itself, so a self-link an agent writes goes unreported.

## Solution

The link checker reports a link from a requirement to itself, and `scripts/check-links.ts` fails on one.

## User Stories

1. As a person reading the trace, I want the link checker to report a link from a requirement to itself, naming the file, so that a trace can't loop back on itself.

## Supersedes

- [Link checker reports broken and suspect links](https://github.com/rehbeinjarrod/scorpion/issues/7) story 4, part a: by story 1
- [Link checker reports broken and suspect links](https://github.com/rehbeinjarrod/scorpion/issues/7) story 4, part b: by story 1

## Out of Scope

- Links that loop through two or more requirements.

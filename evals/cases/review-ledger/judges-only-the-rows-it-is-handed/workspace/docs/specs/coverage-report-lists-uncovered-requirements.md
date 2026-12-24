---
type: spec
status: built
date: 2026-12-05
issue: "https://github.com/rehbeinjarrod/scorpion/issues/9"
requirements:
  - ../requirements/0002-an-uncovered-requirement-is-reported.md
tags: [spec, coverage]
---

# Coverage report lists uncovered requirements

## Problem Statement

A person planning the next spec can't see which requirements no spec traces to.

## Solution

The coverage report lists every requirement no spec traces to, sorted by file name.

## User Stories

1. As a person planning the next spec, I want every requirement no spec traces to listed by its file, so that a gap in coverage is seen.
2. As a person planning the next spec, I want a requirement a spec traces to left out of the report, so that the report holds only gaps.
3. As a person comparing two reports, I want the uncovered requirements sorted by file name, so that the reports line up.

## Out of Scope

- Whether a spec covers the whole of a requirement.

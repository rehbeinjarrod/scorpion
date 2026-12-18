---
type: spec
status: built
date: 2026-11-28
issue: "https://github.com/rehbeinjarrod/scorpion/issues/7"
requirements:
  - ../requirements/0001-a-broken-link-is-reported.md
tags: [spec, links]
---

# Link checker reports broken and suspect links

## Problem Statement

A person checking requirements can't see a trace link that points nowhere, or one whose parent changed after the link was last reviewed.

## Solution

The link checker reports every broken link and every suspect link, and the rules for writing requirements keep a requirement from linking to itself.

## User Stories

1. As a person checking the requirements, I want every link whose target doesn't exist reported, naming the file and the link, so that a trace to nothing is caught.
2. As a person reviewing the requirements, I want a link reported as suspect once its parent's text changes after the link was last reviewed, so that a child written against old text is read again.
3. As a person reviewing the requirements, I want a link whose parent hasn't changed since its last review left out of the report, so that the report holds only what needs reading.
4. As a person reading the trace, I want no requirement to link to itself, so that a trace can't loop back on itself.

## Out of Scope

- Clearing a suspect mark. A later spec adds it.

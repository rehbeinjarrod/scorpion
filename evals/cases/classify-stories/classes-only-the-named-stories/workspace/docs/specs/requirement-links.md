---
type: spec
status: built
date: 2026-12-01
issue: "https://github.com/rehbeinjarrod/scorpion/issues/7"
tags: [spec, links]
---

# Requirement links

## Problem Statement

A person checking requirements can't see a trace link that points nowhere, or trust that a link still points where it was written to.

## Solution

The link checker and the rules for writing requirements keep every trace link pointing at a requirement that is there.

## User Stories

1. As a person writing requirements, I want `docs/requirements/AGENTS.md` to say that a requirement's `id` is the number its file name starts with, so that a reader can find a requirement from its ID.
2. As a person checking the requirements, I want `npm run links -- check` to list each link whose target doesn't exist, naming its file and the link, and to exit 1 when it lists any, so that a trace to nothing is caught.
3. As the operator, I want a requirement's `id` never to change once the requirement is approved, so that a link written against it never breaks.
4. As a person writing a requirement, I want the agent drafting it to split a draft that states two needs into two requirements, so that each need is traced on its own.
5. As the operator, I want the link checker run once over every requirement already in `docs/requirements/` when it first lands, with its report attached to the PR that lands it, so that the links written before it are checked too.

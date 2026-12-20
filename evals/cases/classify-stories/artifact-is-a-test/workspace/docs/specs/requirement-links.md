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

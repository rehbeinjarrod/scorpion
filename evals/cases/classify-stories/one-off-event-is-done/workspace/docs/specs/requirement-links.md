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

1. As the operator, I want the link checker run once over every requirement already in `docs/requirements/` when it first lands, with its report attached to the PR that lands it, so that the links written before it are checked too.

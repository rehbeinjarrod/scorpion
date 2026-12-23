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

The link checker keeps every trace link pointing at a requirement that is there, and `npm run history -- check` refuses any change to an approved requirement's `id`.

## User Stories

1. As the operator, I want a requirement's `id` never to change once the requirement is approved, so that a link written against it never breaks.

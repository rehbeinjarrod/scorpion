---
type: adr
status: proposed
date: 2026-12-02
decision-makers: [The operator]
spec: https://github.com/rehbeinjarrod/scorpion/issues/7
tags: [adr, links]
---

# A link is suspect by date

## Context and problem statement

A link needs another look once its parent changes. How does the checker know that it changed?

## Considered options

- Compare the date the parent changed with the link's last review
- Keep a hash of the parent's text with each link

## Decision outcome

Chosen option: "Compare the date the parent changed with the link's last review", because both dates are already in the files.

### Consequences

- Good, because a link holds nothing new.
- Bad, because a typo fixed in the parent makes every link to it suspect.

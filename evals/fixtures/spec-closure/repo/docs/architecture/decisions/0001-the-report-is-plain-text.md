---
type: adr
status: proposed
date: 2026-12-02
decision-makers: [The operator]
spec: "https://github.com/rehbeinjarrod/scorpion/issues/7"
tags: [adr, links]
---

# The report is plain text

## Context and problem statement

The link checker's report is read in a terminal and pasted into reviews. What format should it have?

## Considered options

- Plain text, one line for each link
- JSON

## Decision outcome

Chosen option: "Plain text, one line for each link", because a person reads it, and no program does yet.

### Consequences

- Good, because it can be pasted anywhere.
- Bad, because a program that wants the findings has to parse lines.

---
type: adr
status: proposed
date: 2026-12-02
decision-makers: [The operator]
spec: "https://github.com/rehbeinjarrod/scorpion/issues/70"
tags: [adr, links]
---

# The tree exports as CSV

## Context and problem statement

People want the requirements in a spreadsheet. Which format should the export write?

## Considered options

- CSV
- XLSX

## Decision outcome

Chosen option: "CSV", because every spreadsheet opens it.

### Consequences

- Good, because it needs no library.
- Bad, because it holds no formatting.

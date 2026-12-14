---
type: business-rule
id: BR-0001
originator: Jarrod Rehbein
status: draft
source: "https://github.com/rehbeinjarrod/scorpion/issues/33"
date: 2026-12-14
tags: [business-rule]
---

# Only the operator approves

## Statement

Only the operator approves: a record, an ADR, a draft wiki page or a merge is settled by the operator's own act, never by an agent's.

## Rationale

Agents write most of the repo. If an agent could approve its own work, nothing would separate what the operator decided from what an agent proposed, and every settled record would need re-reading to know which it was.

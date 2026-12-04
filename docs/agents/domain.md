---
type: agent-guide
status: accepted
date: 2026-12-04
tags: [agents]
---

# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase. This is a single-context repo.

## Before exploring, read these

- **`CONTEXT.md`** at the repo root: the domain glossary.
- **`docs/architecture/decisions/`**: read the ADRs that touch the area you're about to work in.
- **`docs/requirements/`**: the product requirements the code traces to.
- **`docs/specs/`**: landed specs, each the record of one built slice of the requirements. A spec still being built lives in its GitHub issue.

If any of these don't exist, **proceed silently**. Don't flag their absence; don't suggest creating them upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates them lazily when terms or decisions actually get resolved.

## File structure

```
/
├── CONTEXT.md
├── docs/
│   ├── architecture/
│   │   ├── AGENTS.md          ← when a decision earns an ADR, and how to write one
│   │   └── decisions/
│   │       ├── 0001-markdown-links-with-relative-paths.md
│   │       └── 0002-local-only-research-wiki.md
│   ├── requirements/
│   └── specs/
│       └── AGENTS.md          ← how specs land, and the review and closure loop
└── src/
```

## Writing ADRs

ADRs go in `docs/architecture/decisions/`, not `docs/adr/`. Read [docs/architecture/AGENTS.md](../architecture/AGENTS.md) first: a decision earns an ADR only when it passes all three tests there, and new ADRs start from [the ADR template](../templates/docs/adr.md) as `status: proposed`.

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `CONTEXT.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts ADR-0002 (local-only research wiki), but worth reopening because…_

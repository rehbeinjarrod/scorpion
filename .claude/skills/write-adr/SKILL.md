---
name: write-adr
description: ADR writing, the rules a session or skill calls on to judge whether a decision earns an ADR by the three tests, and to write a new ADR, amend a proposed one or supersede one in docs/architecture/decisions/.
user-invocable: false
---

# Write an ADR

Call this skill before you judge whether a decision earns an ADR, and before you write, amend or supersede one. Apply the rules below, then go back to the work that called it.

An ADR is a Chesterton's fence sign: it tells a future reader, human or agent, why a decision they would otherwise "fix" is deliberate.

## The three tests

A decision earns an ADR only when it passes all three tests:

1. **Hard to reverse**: changing it later costs real work, such as rewriting every link, migrating data, or undoing history. A setting you can flip back is not hard to reverse.
2. **Surprising**: a reasonable reader would assume the opposite, or the obvious default, and be tempted to change it.
3. **Real trade-off**: there were genuine alternatives, rejected for reasons worth keeping.

A decision that fails a test is recorded as one line in the rules file nearest the files it governs, or left to the environment when a config file already shows it.

## Writing one

- Start from the ADR template, `docs/templates/docs/adr.md`, and keep only the sections with something non-obvious to say. One paragraph covering context, decision and reason is a complete ADR.
- List a rejected option only with its reason for rejection.
- Name the file `docs/architecture/decisions/NNNN-kebab-title.md`, taking the next unused four-digit number.
- A new ADR starts as `status: proposed`.
- While an ADR is proposed, any agent building its spec may amend it to record what the build sharpens.
- Every ADR belongs to a spec, and names it in its `spec` front-matter field: the spec issue's URL while the spec is in its issue, and the landed spec's relative path from closure on. An ADR that arises outside spec work, such as from a grilling or an architecture review, names the spec that session produces.
- Terms follow the glossary in `CONTEXT.md`.

## Superseding one

Once accepted or rejected, an ADR's number and text are permanent: never rename, delete or edit it, except to change a link's target when the linked file moves. When a new ADR replaces an accepted one, change only the old one's `status` line, to `superseded by ADR-NNNN`. CI enforces this with `npm run history -- check --base origin/main`.

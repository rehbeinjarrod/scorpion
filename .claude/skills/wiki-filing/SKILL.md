---
name: wiki-filing
description: Research wiki filing, the rules a research wiki skill calls on to choose the PARA folder of a new page and to write a project's objective.
user-invocable: false
---

# Filing

A research wiki skill calls this skill before it settles where a new page goes. File by the rules below, then go back to that skill. The folder a page sits in is its filing; no property repeats it.

## Filing order

Ask in turn, and file the page at the first yes ([BASB](https://fortelabs.com/blog/basboverview/)):

1. **Project**: does it serve a live build objective? Then file it in `projects/`, with that objective in `objective`.
2. **Area**: does it belong to a standing domain of research with no end date? Then `areas/`.
3. **Resource**: is it reference research worth keeping? Then `resources/`.
4. Otherwise don't keep it, and say why, in the calling skill's record of what it left out.

## Objective

A project's `objective` is one fixed link to the build outcome it serves, and nothing else:

- a spec's GitHub issue URL, such as `https://github.com/rehbeinjarrod/scorpion/issues/1`; or
- a relative path from the page to a requirement, an ADR or a landed spec, such as `../../requirements/0001-every-source-enters-research-through-a-recorded-capture.md`, `../../architecture/decisions/0003-zod-as-the-schema-source.md` or `../../specs/research-wiki.md`.

It never tracks progress towards the outcome, so it doesn't change as the build moves on.

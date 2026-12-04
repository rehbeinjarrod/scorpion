---
type: adr
status: accepted
date: 2026-12-04
decision-makers: [Jarrod Rehbein]
spec: ../../specs/research-wiki-capture-ingest-lint-and-para-review-for-a-local-llm-wiki-with-typescript-tooling.md
tags: [adr, obsidian, links]
---

# Markdown links with relative paths

## Context and problem statement

Docs are read in Obsidian, on GitHub, and by agents opening files directly. Obsidian creates wikilinks by default, and suggests Markdown links "if interoperability is important to you" ([Internal links](https://obsidian.md/help/Linking+notes+and+files/Internal+links)). GitHub resolves relative Markdown links ([GitHub docs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)). Changing the link style later means rewriting every link.

## Considered options

- Markdown links with relative paths
- Wikilinks

## Decision outcome

Chosen option: Markdown links with relative paths. The vault config sets *Use [[Wikilinks]]* off and *New link format* to *Relative path to file* (`docs/.obsidian/app.json`).

### Consequences

- Good, because every link is a file path that GitHub, agents and Obsidian all resolve.
- Bad, because links are longer than wikilinks.
- Filenames are kebab-case, since Markdown link targets need URL-encoding for spaces (same Obsidian source).

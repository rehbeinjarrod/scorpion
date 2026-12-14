---
type: requirement
id: REQ-0039
level: solution
category: interface
priority: wont
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0001-markdown-links-with-relative-paths.md
tags: [requirement]
---

# Docs link with wikilinks

## Need

Docs and wiki pages link to each other with Obsidian wikilinks.

## Rationale

Wikilinks are shorter and are Obsidian's default, but GitHub and agents don't resolve them. ADR 0001 chose relative Markdown links instead, so this end state is ruled out.

## Acceptance criteria

- [ ] No committed doc or wiki page holds a wikilink.

## Sources

- [ADR 0001](../architecture/decisions/0001-markdown-links-with-relative-paths.md)
- Obsidian suggests Markdown links when interoperability matters, and GitHub resolves relative Markdown links ([Obsidian internal links](https://obsidian.md/help/Linking+notes+and+files/Internal+links), [GitHub READMEs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)).

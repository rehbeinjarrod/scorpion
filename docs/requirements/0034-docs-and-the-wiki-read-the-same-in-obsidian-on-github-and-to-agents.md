---
type: requirement
id: REQ-0034
level: solution
category: interface
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
derives-from:
  - ../architecture/decisions/0001-markdown-links-with-relative-paths.md
tags: [requirement]
---

# Docs and the wiki read the same in Obsidian, on GitHub and to agents

## Need

The operator needs every doc and wiki page to read and link the same in Obsidian, on GitHub and to an agent opening the file.

## Rationale

Docs are read in all three. A link or heading that works in one and breaks in another sends a reader nowhere.

## Acceptance criteria

- [ ] Every link is a relative path that resolves in all three.
- [ ] Every heading anchor resolves in all three.
- [ ] A link that wouldn't resolve fails the checks.

## Sources

- [ADR 0001](../architecture/decisions/0001-markdown-links-with-relative-paths.md)
- [Lint: relative links, anchors that work on GitHub and Obsidian, no links into the wiki](https://github.com/rehbeinjarrod/scorpion/issues/4)
- [Check doc names and wikilinks in docs check](https://github.com/rehbeinjarrod/scorpion/issues/199)
- Obsidian suggests Markdown links when interoperability matters, and GitHub resolves relative Markdown links ([Obsidian internal links](https://obsidian.md/help/Linking+notes+and+files/Internal+links), [GitHub READMEs](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-readmes)).

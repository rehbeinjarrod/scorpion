---
type: requirement
id: REQ-0032
level: solution
category: interface
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# The product ships as a plugin that installs and updates cleanly

## Need

Users need to install the product as a Claude Code plugin with no install step, and to receive each change as an update.

## Rationale

A plugin that needs dependencies installed fails on machines that lack them, and one whose changes don't reach installed users leaves them on old behaviour.

## Acceptance criteria

- [ ] The plugin runs with nothing installed beyond Node.
- [ ] The plugin passes strict validation.
- [ ] Every change to shipped content raises the plugin's version.

## Sources

- [Can claude plugin validate and claude plugin eval run headless in GitHub Actions?](https://github.com/rehbeinjarrod/scorpion/issues/80)
- [Test that plugin bundles run with no dependencies and there's no top-level bin/](https://github.com/rehbeinjarrod/scorpion/issues/46)
- [Strict plugin validation binds in `check`](https://github.com/rehbeinjarrod/scorpion/issues/169)
- [Fail a PR that breaks an ADR's, landed spec's or plugin version's history](https://github.com/rehbeinjarrod/scorpion/issues/218)
- A Claude Code plugin is installed from its folder as is, and installed users keep the cached copy until its version changes ([Plugins reference](https://code.claude.com/docs/en/plugins-reference)).

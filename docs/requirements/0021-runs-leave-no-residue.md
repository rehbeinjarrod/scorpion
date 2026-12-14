---
type: requirement
id: REQ-0021
level: solution
category: non-functional
quality: reliability
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Runs leave no residue

## Need

The operator needs every run of a command or test to leave nothing behind outside what it was asked to change, and what a killed run left to be swept away.

## Rationale

Leftover temporary folders fill the disk and can be mistaken for real work. A run that changes the checkout under the operator can lose work.

## Acceptance criteria

- [ ] A test run leaves no temporary folder behind.
- [ ] A command that leaves temporary folders marks them, and one command removes what killed runs left.
- [ ] A run never changes the checkout it was started in, unless that is its job.

## Sources

- [Tests and a sweep keep the temp folder clean](https://github.com/rehbeinjarrod/scorpion/issues/177)
- [Sweep up the eval workspaces scaffold leaves behind](https://github.com/rehbeinjarrod/scorpion/issues/383)
- [Pin that mutate never changes the checkout during a run](https://github.com/rehbeinjarrod/scorpion/issues/258)

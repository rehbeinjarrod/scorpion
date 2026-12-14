---
type: requirement
id: REQ-0025
level: solution
category: non-functional
quality: flexibility
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Results are reproducible everywhere

## Need

The operator needs every check, test and build to give the same result on any machine and in CI, from the same commit.

## Rationale

A result that depends on the machine can't be trusted or debugged. A check green locally and red in CI, or the reverse, wastes time and teaches people to ignore it.

## Acceptance criteria

- [ ] Every dependency, tool and CI action resolves to the same version on every run.
- [ ] Randomised tests try the same cases on every run.
- [ ] A build from the same commit gives identical output.

## Sources

- [Pin the properties' fixed seed and 20 runs](https://github.com/rehbeinjarrod/scorpion/issues/260)
- [Pin workflow actions to SHAs and state the contribution policy](https://github.com/rehbeinjarrod/scorpion/issues/323)
- [Local eval runs: sandboxed sessions can't find npm, and the runner can't find its token](https://github.com/rehbeinjarrod/scorpion/issues/407)

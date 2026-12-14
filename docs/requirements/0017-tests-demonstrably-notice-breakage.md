---
type: requirement
id: REQ-0017
level: solution
category: non-functional
quality: maintainability
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Tests demonstrably notice breakage

## Need

The operator needs evidence that the tests fail when the code breaks, not only that they pass.

## Rationale

Passing tests prove nothing if they would pass on broken code. Coverage shows what ran; only breaking the code shows what the tests check.

## Acceptance criteria

- [ ] A drop in how much of the code the tests run fails the checks.
- [ ] Code changes that no test notices are listed for each change.
- [ ] A floor on the share of noticed changes holds across the whole code, and is measured regularly.

## Sources

- [What verifying the tests adds](https://github.com/rehbeinjarrod/scorpion/issues/194)
- [A coverage floor holds in `test`](https://github.com/rehbeinjarrod/scorpion/issues/170)
- [List the survivors on a branch with mutate](https://github.com/rehbeinjarrod/scorpion/issues/219)
- [Run the mutations weekly, with a floor](https://github.com/rehbeinjarrod/scorpion/issues/235)
- Mutation testing changes the code and runs the tests; a mutant that survives shows code the tests don't cover ([Stryker Mutator](https://stryker-mutator.io/docs/)).

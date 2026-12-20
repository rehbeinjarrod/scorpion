---
type: requirement
id: REQ-0051
level: solution
category: non-functional
quality: reliability
priority: should
originator: Jarrod Rehbein
status: draft
date: 2026-12-20
derives-from:
  - 0011-every-story-s-pinning-is-recorded-and-proven-mechanically.md
tags: [requirement]
---

# A story is classed the same way on every review

## Need

The operator needs each story of a spec given the same parts and class whenever the spec is reviewed, with that agreement measured rather than assumed.

## Rationale

A story's class decides whether it needs a test, an enforcer or an eval case. When two reviews of one spec class a story differently, the build goes two ways and the record of what pins the story can't be trusted. Reviews have converged in practice, but nothing shows it, so a drift in classing would go unnoticed.

## Acceptance criteria

- [ ] Repeated classings of the same spec are compared story by story, and the share of stories that agree is measured.
- [ ] The measure has a pass mark, stated where the eval command is documented.
- [ ] A measure below its pass mark is reported as a regression.
- [ ] Each story's agreement with its spec's recorded class is reported, without deciding the result.

## Sources

- [What spec-review convergence adds](https://github.com/rehbeinjarrod/scorpion/issues/347)
- [Write the spec-review convergence spec issue](https://github.com/rehbeinjarrod/scorpion/issues/349)
- pass^k, the chance that all k trials of a task succeed, measures consistency, where pass@k measures capability ([Anthropic, Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)).
- 5 agreeing runs of 5 bound a story's true agreement rate only to [0.57, 1.00] at 95% confidence, by the Wilson interval ([NIST/SEMATECH e-Handbook, confidence intervals for a proportion](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm)), so a pass mark is a regression alarm, not a measurement of the rate.

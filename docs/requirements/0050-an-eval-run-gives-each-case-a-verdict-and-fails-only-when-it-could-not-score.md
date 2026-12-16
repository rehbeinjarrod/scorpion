---
type: requirement
id: REQ-0050
level: solution
category: functional
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-16
derives-from:
  - 0023-agent-judgement-is-evaluated-and-a-case-reruns-only-when-its-inputs-change.md
tags: [requirement]
---

# An eval run gives each case a verdict, and fails only when it couldn't score

## Need

The operator needs each eval case's result read as a verdict against a stated pass mark, with a regressed case reported but not failing the run, so that a failed run always means the run itself didn't work.

## Rationale

Agent behaviour varies from run to run, so a case that must pass every run fails often on a healthy skill. Across dozens of cases, a run that fails on any imperfect score is nearly always red, and the operator can't tell a regression from noise, or a broken run from a measured one.

## Acceptance criteria

- [ ] Each eval case's verdict follows a pass mark stated where the eval command is documented.
- [ ] A regressed case is reported by the eval run that found it.
- [ ] A regressed case doesn't fail the eval run.
- [ ] An eval run fails only when it couldn't score: the environment check failed, a case couldn't be scored, or the command refused.

## Sources

- 3 passes of 3 bound a case's true pass rate only to [0.44, 1.00] at 95% confidence, by the Wilson interval ([NIST/SEMATECH e-Handbook, confidence intervals for a proportion](https://www.itl.nist.gov/div898/handbook/prc/section2/prc241.htm)).
- An adaptive rule that adds runs only when the first results are mixed matches a fixed run count's error rates for fewer runs ([Wald, Sequential tests of statistical hypotheses, 1945](https://doi.org/10.1214/aoms/1177731118)).
- Regression evals should pass at a rate near 100%, not exactly 100% ([Anthropic, Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)).

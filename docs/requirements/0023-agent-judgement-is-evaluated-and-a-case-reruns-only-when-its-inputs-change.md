---
type: requirement
id: REQ-0023
level: solution
category: non-functional
quality: maintainability
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-14
tags: [requirement]
---

# Agent judgement is evaluated, and a case reruns only when its inputs change

## Need

The operator needs the product's agent behaviour scored by eval cases, each rerun only when what it depends on has changed.

## Rationale

A test can't pin judgement, so without evals a skill can get worse unnoticed. Evals cost money and time, so rerunning unchanged cases wastes both.

## Acceptance criteria

- [ ] Each story pinned by judgement has an eval case that scores it.
- [ ] Each case's last result is recorded against the inputs it ran on.
- [ ] A case whose inputs changed since its result is listed as stale.
- [ ] A case's recorded inputs are exactly the files that can change its run, and nothing else.

## Sources

- [Where the repo's own skills get evaluated](https://github.com/rehbeinjarrod/scorpion/issues/81)
- [What the eval layer adds](https://github.com/rehbeinjarrod/scorpion/issues/269)
- [Hash each eval case's inputs: evals check and evals stale](https://github.com/rehbeinjarrod/scorpion/issues/351)
- [What the composable-skill standard adds](https://github.com/rehbeinjarrod/scorpion/issues/469)
- Agent behaviour is non-deterministic, so it is measured by graded eval cases rather than pass/fail tests ([Anthropic, Demystifying evals for AI agents](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)).

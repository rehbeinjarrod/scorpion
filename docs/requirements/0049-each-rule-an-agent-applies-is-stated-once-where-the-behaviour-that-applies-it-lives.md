---
type: requirement
id: REQ-0049
level: solution
category: non-functional
quality: maintainability
priority: must
originator: Jarrod Rehbein
status: draft
date: 2026-12-15
tags: [requirement]
---

# Each rule an agent applies is stated once, where the behaviour that applies it lives

## Need

The operator needs each rule an agent applies stated in one place, beside the agent behaviour that applies it, so that changing a rule changes only the behaviour that applies it.

## Rationale

A rule repeated in several behaviours and an always-loaded instructions file drifts between its copies. A rule kept in a file every behaviour reads ties all of them to every edit of that file, so one edit puts every eval case in question.

## Acceptance criteria

- [ ] Each rule an agent applies is stated in one place.
- [ ] A rule only one behaviour applies lives with that behaviour.
- [ ] A rule several behaviours apply lives in one shared behaviour that each of them calls.
- [ ] Always-loaded instructions hold only what binds a session before any behaviour is loaded, and what tools read from them.

## Sources

- [What the composable-skill standard adds](https://github.com/rehbeinjarrod/scorpion/issues/469)
- [Does a model-invoked Skill hop between repo skills fire reliably under claude plugin eval, and can a grader see it?](https://github.com/rehbeinjarrod/scorpion/issues/468)
- Eval runs load no project instructions file: "Personal and project Claude Code configuration files don't load" ([Claude Code, plugin evals](https://code.claude.com/docs/en/plugin-evals)).
- Layered skill libraries keep a shared rule inside the skill that owns it: "Shared reference docs live inside the skill that owns them" ([mattpocock/skills, invocation](https://github.com/mattpocock/skills/blob/main/.agents/invocation.md)).

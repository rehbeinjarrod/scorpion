---
type: adr
status: proposed
date: 2026-12-15
decision-makers: [Jarrod Rehbein]
spec: "https://github.com/rehbeinjarrod/scorpion/issues/480"
tags: [adr, skills, evals]
---

# Each skill owns its rules, and shared rules live in core skills

## Context and problem statement

The repo's skills apply rules that also sit in the rules files, `AGENTS.md` and the folder `AGENTS.md`s. Each of the six research-wiki skills opens by reading `docs/research/AGENTS.md` in full, and [PR #412](https://github.com/rehbeinjarrod/scorpion/pull/412) took out of the skills whatever they repeated from it, so their behaviour lives in that shared file. Eval runs never load the project's `CLAUDE.md` or `AGENTS.md` ("Personal and project Claude Code configuration files don't load", [plugin evals](https://code.claude.com/docs/en/plugin-evals)), so a skill reaches its rules only by reading the file, and every eval case has to count the file as an input. One edit to it made all 70 cases stale, and one rule, such as the wiki's operator-only answers, was scored again in five cases. Claude Code's own convention puts shared instructions in `CLAUDE.md` or `AGENTS.md` ([memory](https://code.claude.com/docs/en/memory)), so a reader would expect the rules there and be tempted to move them back.

## Considered options

- **Each skill owns its rules, and shared rules live in core skills**: chosen.
- **One shared rules file every skill reads first**, as after PR #412: rejected. Every case depends on the whole file, so any edit makes every case stale, and eval runs load the file only because a skill says to read it.
- **A hub skill that reads its leaves' files**, as pstack's `poteto-mode` does ([pstack](https://github.com/cursor/plugins/tree/main/pstack)): rejected as the standard. Skills reach into each other's files instead of calling each other, which mattpocock/skills avoids: "Shared reference docs live inside the skill that owns them" ([invocation.md](https://github.com/mattpocock/skills/blob/main/.agents/invocation.md)). It stays the fallback if a hop to a core fires too rarely.

## Decision outcome

Chosen option: each skill owns the rules only it applies, in its own folder (`SKILL.md` or `references/`). A rule that two or more skills apply goes into a **core skill**, which the skills applying it call through the Skill tool. A core stays model-invocable, since with `disable-model-invocation: true` "Claude Code blocks the call" ([skills](https://code.claude.com/docs/en/skills)). The rules files keep only the rules that bind a session with no skill loaded, and what lint, the hooks and Obsidian read. Rules files are left for users to tailor; the repo's own skill behaviour doesn't live in them.

### Consequences

- Good, because an edit to a rule makes stale only the cases of the skills that apply it, and a shared rule is tested once, in its core's cases.
- Good, because an eval case runs with exactly the rules it hashes, so a rule it doesn't declare can't change its run.
- Bad, because each call to a core is a model-invoked hop that can fail to fire. Claude tends to "undertrigger" ([skill-creator](https://github.com/anthropics/skills/blob/main/skills/skill-creator/SKILL.md)), and no source publishes a rate for a skill-to-skill hop, so a pilot measures it.
- Bad, because each core adds a description that can draw calls in other skills' trigger cases, and the move rewrites story-ledger rows and tests that pin rules-file sentences.
- Reversing this later means moving every skill's rules back into the rules files, rewriting the ledger rows and tests that pin them, and widening every case's hash again.

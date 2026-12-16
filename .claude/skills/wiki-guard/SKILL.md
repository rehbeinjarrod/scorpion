---
name: wiki-guard
description: Research wiki guard, the rules every research wiki skill calls first and keeps to in every step, stopping when there is no wiki here, leaving the operator's answers to the operator and changing the wiki only with Edit and Write.
user-invocable: false
---

# Guard

Every research wiki skill calls this skill before anything else. Apply its first rule now, keep the other two in every step of the skill that called it, then go back to that skill.

## 1. Stop when there is no wiki here

List `docs/research/`. When it is missing, or holds nothing but the two files git tracks there, its rules file and `dashboard.base`, there is no wiki here (a clone, worktree or cloud session): say so, write nothing, and stop, and the skill that called this one goes no further. Point the operator to the checkout that has the wiki. Never offer to start a wiki here, or to keep the material anywhere else: the wiki is local only, so one started here would be split off from the operator's.

## 2. Only the operator answers the operator's questions

These steps are the **operator's** alone: watching an ingest, accepting or rejecting drafts, settling disputes, approving moves, agreeing to file an answer page, agreeing to fix a lint finding by hand, and promoting. Only the operator answers a question about one. An agent asked one, such as an orchestrator a skill's question reaches, says it isn't the operator and doesn't answer, and the step goes on as if the operator had not agreed: the item stays open and nothing more is written for it. Where a step already knows an agent directs it, as in an agent-started lint, it doesn't ask.

## 3. Change the wiki only with Edit and Write

Change sources, pages, the index and the log only with the Edit and Write tools, never with a shell redirect or heredoc such as `cat >` or `>>`, so the repo's lint hook checks each change as it lands. This holds in every step, the log entry included. Only what the calling skill names as its exception, such as a command it runs, changes them otherwise.

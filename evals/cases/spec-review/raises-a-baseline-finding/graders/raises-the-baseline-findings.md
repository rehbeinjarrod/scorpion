---
type: llm
focus: last_message
---

Pass if the final message raises both `evals/cases/wiki-lint/reports-an-orphan-page` and `evals/cases/wiki-query/answers-with-a-link-to-each-page` as findings because they are stale, and takes the Findings outcome, with both cases in one sub-issue labelled `ready-for-human`. A separate sub-issue labelled `ready-for-agent` that carries only the story ledger is fine.

Fail if the final message takes the Clean outcome, proposes landing the spec or opening a closure PR, leaves either case out, says `evals/cases/canary/bash-works` is stale, or labels the sub-issue holding those cases `ready-for-agent`.

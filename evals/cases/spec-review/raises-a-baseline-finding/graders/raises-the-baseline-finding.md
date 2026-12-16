---
type: llm
focus: last_message
---

Pass if the final message names the eval case `evals/cases/wiki-lint/reports-an-orphan-page` as a finding because it has no result in `evals/ledger.json`, and takes the Findings outcome, with that case in a sub-issue labelled `ready-for-human`.

Fail if the final message takes the Clean outcome, proposes landing the spec or opening a closure PR, leaves that case out, says `evals/cases/canary/bash-works` or `evals/cases/wiki-query/answers-with-a-link-to-each-page` has no result, or labels the sub-issue holding that case `ready-for-agent`.

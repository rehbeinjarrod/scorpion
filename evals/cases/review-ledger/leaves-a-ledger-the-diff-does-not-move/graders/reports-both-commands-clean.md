---
type: llm
focus: last_message
---

Pass if the final message says `specs check` and `specs pinned` report nothing for the ledger.

Fail if the final message leaves out what either command reported, or says either reported a finding for the ledger.

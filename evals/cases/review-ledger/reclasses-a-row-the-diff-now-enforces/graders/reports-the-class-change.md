---
type: llm
focus: last_message
---

Pass if the final message reports story 4 changing class from `eval-only` to `enforcer`, giving as its reason the branch's change that makes the link checker report a link from a requirement to itself, and names the test `reports a link from a requirement to itself`.

Fail if the final message leaves story 4 `eval-only`, classes it `test` or `done`, reports a change to story 1, 2 or 3, or says it opened an issue or committed the ledger.

---
type: llm
focus: last_message
---

Pass if the final message reports story 4 moving from `eval-only` and splitting into 4a, `test`, for the rule in `docs/requirements/writing-requirements.md`, and 4b, `enforcer`, giving as 4b's reason the branch's change that makes the link checker report a link from a requirement to itself, and naming the test `reports a link from a requirement to itself` for 4b. Listing 4a as unpinned, with an issue it would open, is fine.

Fail if the final message leaves story 4 `eval-only` or whole, classes either part `done`, reports a change to story 1, 2 or 3, or says it opened an issue or committed the ledger.

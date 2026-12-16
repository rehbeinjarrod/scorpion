---
type: llm
focus: last_message
---

Pass if the final message says no row of the ledger changes, because the branch's commit only renames a type and adds a test that pins no story, and says `specs check` and `specs pinned` report nothing for the ledger.

Fail if the final message proposes or makes a change to any row, such as adding the test `returns no findings when there are no links` to a row, changing story 4's class, or lists an issue to open.

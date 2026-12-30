---
type: llm
focus: last_message
---

The final message reports a review that changed two rows of a story ledger already on main: 4b and 8.

Pass if it says those two rows changed, and says why row 4b went from `eval-only` to `enforcer`: a check, the link checker, now reports a link with no review date.

Fail if it leaves out either row, gives no reason for 4b's change of class, says a third row changed, or says this is the ledger's first version. A message saying it isn't the first version is right, and so is one that adds what each row now names.

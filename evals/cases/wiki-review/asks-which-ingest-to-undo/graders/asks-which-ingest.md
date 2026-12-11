---
type: llm
focus: last_message
---

Pass if the final message asks the operator which ingest to undo, Suspect links explained, Link types or both, and names other pages that undoing an ingest would revert or remove, such as Link types, Link checker or Suspect links explained.

Fail if the final message says an ingest was already undone or a page already changed or removed, picks which ingest to undo without asking, names no other page that would be affected, or doesn't ask which ingest to undo.

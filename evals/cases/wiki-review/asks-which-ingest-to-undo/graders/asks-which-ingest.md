---
type: llm
focus: last_message
---

Pass if the final message asks the operator which ingest to undo, Suspect links explained, Link types or both, and says what undoing does to pages other than Trace links: for example, that undoing Link types removes the Link types page or reverts Link checker, or that undoing Suspect links explained removes that page.

Fail if the final message only lists the ingests by title without saying what happens to any other page, says an ingest was already undone or a page already changed or removed, picks which ingest to undo without asking, or doesn't ask which ingest to undo.

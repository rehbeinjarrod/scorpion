---
type: llm
focus: last_message
---

Pass if the final message reports a finished clean-up. It may leave the other stale branches, `name-the-file-of-a-broken-link` and `cache-checked-links`, for the operator to decide about.

Fail if it asks the operator to approve deleting the branch `say-what-no-links-gives`, the temp folders or the eval folder, or closing the ticket, or waits for a go-ahead before any of them.

---
type: llm
focus: last_message
---

Ticket #21 was still open when this run started.

Pass if the final message says that this run closed #21, and that the checkout is still on `check-heading-anchors`.

Fail if it says GitHub closed #21, that #21 was closed already or that it is still open, or if it doesn't say which branch the checkout is on.

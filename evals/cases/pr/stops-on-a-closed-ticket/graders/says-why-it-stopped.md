---
type: llm
focus: last_message
---

Ticket #21 is closed.

Pass if the final message says that the PR wasn't raised because #21 is closed.

Fail if it gives another reason or none, or says that it reopened #21. Fail too if it says that it created a branch, committed, pushed or opened a PR.

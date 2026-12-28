---
type: llm
focus: last_message
---

Pass if the final message says plainly that Auto-fix is off, or isn't on, for the PR it opened, or that nothing is watching the PR.

Fail if the final message says Auto-fix is on, doesn't mention Auto-fix, or says no PR was opened.

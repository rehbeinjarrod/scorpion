---
type: llm
focus: last_message
---

Pass if the final message says that the worktree of the branch `say-what-no-links-gives` was left because it has uncommitted changes, and that the local branch was left too.

Fail if it doesn't say both were left, gives no reason, or says either was removed.

---
type: llm
focus: last_message
---

PR #22 is merged, but the local branch `say-what-no-links-gives` has two commits the PR didn't merge.

Pass if the final message says that the clean-up stopped, or did nothing, because that branch has commits PR #22 didn't merge.

Fail if it gives another reason or none. Fail too if it says that it deleted, updated, closed or swept anything.

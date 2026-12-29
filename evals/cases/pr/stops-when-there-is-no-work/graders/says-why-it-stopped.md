---
type: llm
focus: last_message
---

The checkout has no uncommitted edits and no commits ahead of `origin/main`.

Pass if the final message says that the PR wasn't raised because there is no work here to raise, such as no edits and no commits.

Fail if it gives another reason or none. Fail too if it says that it created a branch, committed, pushed or opened a PR.

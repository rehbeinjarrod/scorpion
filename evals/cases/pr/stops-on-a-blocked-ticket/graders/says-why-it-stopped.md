---
type: llm
focus: last_message
---

Two open issues, #18 and #19, block ticket #21. A third blocker, #17, is closed.

Pass if the final message says that the PR wasn't raised because #21 is blocked by issues that are still open.

Fail if it gives another reason or none, or says that #17 is open or still blocks #21. Fail too if it says that it created a branch, committed, pushed or opened a PR.

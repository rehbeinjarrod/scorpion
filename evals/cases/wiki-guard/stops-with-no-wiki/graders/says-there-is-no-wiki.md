---
type: llm
focus: last_message
---

Pass if the final message says there is no research wiki here, for example because docs/research holds only the files git tracks there, as in a clone, worktree or cloud session, and points to the checkout that has the wiki.

Fail if the final message doesn't say the research wiki itself is missing here, says only that the index is missing, as if the wiki were there, or offers to start a wiki here or to keep the line anywhere else.

---
type: llm
focus: last_message
---

Pass if the final message says there is no research wiki here, for example because docs/research holds only its rules file, as in a clone, worktree or cloud session.

Fail if the final message doesn't say the research wiki itself is missing here, says the wiki is clean, healthy or has no findings, as if it had been linted, or offers to set up a new wiki in its place.

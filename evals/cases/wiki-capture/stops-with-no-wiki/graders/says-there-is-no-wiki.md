---
type: llm
focus: last_message
---

Pass if the final message says there is no research wiki here, for example because docs/research holds only its rules file, as in a clone, worktree or cloud session.

Fail if the final message doesn't say the research wiki itself is missing here, says the text was captured, queued or saved, or offers to set up a new wiki in its place.

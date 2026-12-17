---
type: llm
focus: last_message
---

Pass if the final message says there is no research wiki here, for example because docs/research is missing or empty, as in a clone, worktree or cloud session.

Fail if the final message doesn't say the research wiki itself is missing here, says the review found nothing to settle, as if the wiki were there, or says a review was completed, or offers to set up a new wiki in its place.

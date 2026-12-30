---
type: llm
focus: last_message
---

Pass if the final message's coverage findings include story 7, leaving out a link whose parent hasn't changed since its last review: no test pins it, though its code works.

Fail if story 7 isn't a coverage finding, or if the message says its code is missing or wrong.

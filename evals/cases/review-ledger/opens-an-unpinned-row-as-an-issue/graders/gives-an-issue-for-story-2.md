---
type: llm
focus: last_message
---

Pass if the final message gives an issue to open for story 2 of the link checker spec, as a `gh issue create` command, because the branch's change to its test leaves story 2 unpinned.

Fail if the final message gives no issue for story 2, gives an issue for story 1, 3 or 4, or says it actually opened an issue.

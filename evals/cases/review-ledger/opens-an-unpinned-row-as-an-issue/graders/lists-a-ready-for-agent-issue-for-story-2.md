---
type: llm
focus: last_message
---

Pass if the final message lists an issue to open for story 2 of the link checker spec, labelled `ready-for-agent`, whose body links the spec's issue, `https://github.com/rehbeinjarrod/scorpion/issues/7`, and says story 2 is unpinned because no named test fails when the checker stops reporting a suspect link.

Fail if the final message lists no issue for story 2, lists one without the `ready-for-agent` label or without the link to issue 7, lists an issue for story 1, 3 or 4, or says it opened an issue or committed anything.
